'use client';

import { type ReactNode, useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { messageOf, useToast } from './kit';

const TYPES = 'image/jpeg,image/png';

export function photoForm(file: File, fields: Record<string, string>): FormData {
  const form = new FormData();
  // Fields go first, so the server has them when the file arrives.
  for (const [name, value] of Object.entries(fields)) form.set(name, value);
  form.set('file', file);
  return form;
}

/** Takes or chooses a photo, and sends it at once. */
export function PhotoButton<T>({
  path,
  fields,
  onDone,
  className,
  children,
}: {
  path: string;
  fields: Record<string, string>;
  onDone: (change: Promise<T>) => Promise<void>;
  className: string;
  children: ReactNode;
}) {
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const send = async (file: File) => {
    setBusy(true);
    try {
      await onDone(api.upload<T>(path, photoForm(file, fields)));
    } catch (error) {
      toast(messageOf(error), true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <input
        ref={input}
        type="file"
        accept={TYPES}
        capture="environment"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) void send(file);
        }}
      />
      <button
        type="button"
        className={className}
        disabled={busy}
        onClick={() => input.current?.click()}
      >
        {busy ? 'بيترفع…' : children}
      </button>
    </>
  );
}

/** Keeps a photo until its form is sent. */
export function PhotoPicker({
  label,
  onPick,
}: {
  label: string;
  onPick: (file: File | null) => void;
}) {
  const [url, setUrl] = useState('');
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  return (
    <label className="field">
      <span>{label}</span>
      <input
        type="file"
        accept={TYPES}
        capture="environment"
        className="in"
        onChange={(event) => {
          const file = event.target.files?.[0] ?? null;
          setUrl(file ? URL.createObjectURL(file) : '');
          onPick(file);
        }}
      />
      {url && (
        <span className="photos few">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt="الصورة اللي اخترتها" />
        </span>
      )}
    </label>
  );
}
