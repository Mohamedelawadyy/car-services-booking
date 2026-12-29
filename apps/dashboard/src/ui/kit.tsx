'use client';

import Link from 'next/link';
import {
  createContext,
  type ComponentProps,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import type { SWRResponse } from 'swr';
import { ApiError } from '@/lib/api';
import { formatMoney, latinDigits } from '@/lib/format';
import { errorText, type Tone } from '@/lib/texts';

export const messageOf = (error: unknown): string => {
  if (error instanceof ApiError) return error.message;
  console.error(error);
  return errorText('unknown');
};

export const Icon = ({ path }: { path: string }) => (
  <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
    <path d={path} />
  </svg>
);

export const Tag = ({ of: [text, tone] }: { of: readonly [string, Tone] }) => (
  <span className={`tag ${tone}`}>{text}</span>
);

export const Money = ({ value }: { value: number }) => (
  <span className="n">{formatMoney(value)}</span>
);

/** Plates, numbers and codes keep their order inside Arabic text. */
export const Code = ({ children }: { children: ReactNode }) => <bdi className="n">{children}</bdi>;

export const Empty = ({ children }: { children: ReactNode }) => <p className="empty">{children}</p>;

export function Page({
  title,
  note,
  actions,
  children,
}: {
  title: string;
  note?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <>
      <title>{title}</title>
      <div className="top">
        <div>
          <h1>{title}</h1>
          {note && <div className="mute">{note}</div>}
        </div>
        {actions}
      </div>
      {children}
    </>
  );
}

/** Waits for the data, and says what went wrong when there is none. */
export function Loaded<T>({
  from,
  children,
}: {
  from: SWRResponse<T, ApiError>;
  children: (data: T) => ReactNode;
}) {
  if (from.data !== undefined) return children(from.data);
  if (from.error) {
    return (
      <div className="card empty">
        <p>{from.error.message}</p>
        <button type="button" className="btn o" onClick={() => void from.mutate()}>
          جرب تاني
        </button>
      </div>
    );
  }
  return <p className="empty">بيحمّل…</p>;
}

export function Dialog({
  title,
  onClose,
  wide,
  children,
}: {
  title: string;
  onClose: () => void;
  wide?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    ref.current?.showModal();
    // The browser would choose the close button, and a barcode reader's Enter would press it.
    ref.current?.querySelector<HTMLElement>('input, select, textarea')?.focus();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      className={wide ? 'wide' : undefined}
      onClose={(event) => event.target === ref.current && onClose()}
    >
      <div className="stack">
        <div className="row sp">
          <h2 id={id}>{title}</h2>
          <button type="button" className="btn o s" onClick={() => ref.current?.close()}>
            إقفال
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

const ToastContext = createContext<(text: string, bad?: boolean) => void>(() => undefined);
export const useToast = () => useContext(ToastContext);

export function ToastArea({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ text: string; bad: boolean } | null>(null);
  const area = useRef<HTMLDivElement>(null);
  const show = useCallback((text: string, bad = false) => setToast({ text, bad }), []);
  useEffect(() => {
    if (!toast) return;
    // A popover shows above an open dialog.
    area.current?.showPopover();
    const timer = setTimeout(() => setToast(null), toast.bad ? 8000 : 4000);
    return () => {
      clearTimeout(timer);
      area.current?.hidePopover();
    };
  }, [toast]);
  return (
    <ToastContext value={show}>
      {children}
      <div ref={area} popover="manual" role="status" className={`toast ${toast?.bad ? 'bad' : ''}`}>
        {toast?.text}
      </div>
    </ToastContext>
  );
}

/** A button that does something on the server, once at a time. */
export function Act({
  run,
  confirm,
  className = 'btn',
  children,
  disabled,
}: {
  run: () => Promise<unknown>;
  /** What to ask first. */
  confirm?: string;
  className?: string;
  children: ReactNode;
  disabled?: boolean;
}) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const go = async () => {
    setAsking(false);
    setBusy(true);
    try {
      await run();
    } catch (error) {
      toast(messageOf(error), true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <button
        type="button"
        className={className}
        disabled={disabled || busy}
        onClick={() => (confirm ? setAsking(true) : void go())}
      >
        {children}
      </button>
      {asking && (
        <Dialog title="متأكد؟" onClose={() => setAsking(false)}>
          <p>{confirm}</p>
          <div className="row">
            <button type="button" className="btn" onClick={() => void go()}>
              {children}
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}

/** Reads the fields of a form by name. */
export class Fields {
  constructor(private readonly data: FormData) {}
  /** As typed, for a password. */
  raw(name: string): string {
    const value = this.data.get(name);
    return typeof value === 'string' ? value : '';
  }
  text(name: string): string {
    return this.raw(name).trim();
  }
  optional(name: string): string | undefined {
    return this.text(name) || undefined;
  }
  number(name: string): number {
    return Number(latinDigits(this.text(name)));
  }
  numberOrNull(name: string): number | null {
    return this.text(name) ? this.number(name) : null;
  }
  checked(name: string): boolean {
    return this.data.has(name);
  }
  all(name: string): string[] {
    return this.data.getAll(name).filter((v) => typeof v === 'string');
  }
}

/** Keeps what was typed and shows the reason when the server refuses it. */
export function Form({
  submit,
  onSubmit,
  children,
  extra,
}: {
  submit: string;
  onSubmit: (fields: Fields) => Promise<unknown>;
  children?: ReactNode;
  extra?: ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <form
      className="stack"
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        setError('');
        try {
          await onSubmit(new Fields(new FormData(event.currentTarget)));
        } catch (failure) {
          setError(messageOf(failure));
        } finally {
          setBusy(false);
        }
      }}
    >
      {children}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="row">
        <button type="submit" className="btn" disabled={busy}>
          {submit}
        </button>
        {extra}
      </div>
    </form>
  );
}

export const Field = ({
  label,
  help,
  ...input
}: { label: string; help?: string } & ComponentProps<'input'>) => (
  <label className="field">
    <span>{label}</span>
    <input {...input} className={`in ${input.className ?? ''}`} />
    {help && <small className="mute">{help}</small>}
  </label>
);

/** Whole numbers, or money with `decimal`. Arabic digits are fine. */
export const NumberField = ({
  decimal,
  ...field
}: { label: string; help?: string; decimal?: boolean } & ComponentProps<'input'>) => (
  <Field
    autoComplete="off"
    {...field}
    inputMode={decimal ? 'decimal' : 'numeric'}
    pattern={decimal ? '[0-9٠-٩]+([.٫][0-9٠-٩]{1,2})?' : '[0-9٠-٩]+'}
    title={decimal ? 'رقم، زي 250 أو 99.5' : 'رقم صحيح'}
  />
);

export const Select = ({
  label,
  options,
  empty,
  ...select
}: {
  label: string;
  options: readonly (readonly [string, string])[];
  /** The first choice, which stands for nothing. */
  empty?: string;
} & ComponentProps<'select'>) => (
  <label className="field">
    <span>{label}</span>
    <select {...select} className="in">
      {empty !== undefined && <option value="">{empty}</option>}
      {options.map(([value, text]) => (
        <option key={value} value={value}>
          {text}
        </option>
      ))}
    </select>
  </label>
);

export const Area = ({ label, ...area }: { label: string } & ComponentProps<'textarea'>) => (
  <label className="field">
    <span>{label}</span>
    <textarea rows={3} {...area} className="in" />
  </label>
);

export const Check = ({ label, ...input }: { label: string } & ComponentProps<'input'>) => (
  <label className="check">
    <input type="checkbox" {...input} />
    {label}
  </label>
);

export function Tabs<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="tabs" role="group" aria-label={label}>
      {options.map(([key, text]) => (
        <button key={key} type="button" aria-pressed={key === value} onClick={() => onChange(key)}>
          {text}
        </button>
      ))}
    </div>
  );
}

/** Pairs of a name and its value. Empty values are left out. */
export const Facts = ({ of }: { of: [string, ReactNode][] }) => (
  <dl className="kv">
    {of
      .filter(
        ([, value]) => value !== null && value !== undefined && value !== false && value !== '',
      )
      .map(([name, value]) => (
        <Fact key={name} name={name} value={value} />
      ))}
  </dl>
);
const Fact = ({ name, value }: { name: string; value: ReactNode }) => (
  <>
    <dt>{name}</dt>
    <dd>{value}</dd>
  </>
);

export const LinkButton = ({ href, children }: { href: string; children: ReactNode }) => (
  <Link href={href} className="btn o">
    {children}
  </Link>
);

/** The text, once typing stops for a moment. */
export function useSettled(value: string, ms = 300): string {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}
