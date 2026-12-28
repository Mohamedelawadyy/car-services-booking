'use client';

import Link from 'next/link';
import { useState } from 'react';
import { api } from '@/lib/api';
import { formatMoment, formatPhone } from '@/lib/format';
import { useSession } from '@/lib/session-context';
import { ticketStatus } from '@/lib/texts';
import type { Person, Ticket, TicketSummary } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import {
  Act,
  Area,
  Check,
  Code,
  Empty,
  Facts,
  Form,
  Loaded,
  messageOf,
  Page,
  Select,
  Tabs,
  Tag,
  useToast,
} from '@/ui/kit';
import { NewTicket } from '@/ui/new-ticket';

type Filter = 'open' | 'mine' | 'resolved';
const PATHS: Record<Filter, string> = {
  open: '/tickets',
  mine: '/tickets?mine=true',
  resolved: '/tickets?status=RESOLVED',
};

export default function Tickets() {
  const { canSomewhere } = useSession();
  const answers = canSomewhere('tickets.reply');
  const [filter, setFilter] = useState<Filter>('open');
  const [chosen, setChosen] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const tickets = useApi<TicketSummary[]>(answers ? PATHS[filter] : null, 30_000);
  return (
    <Page
      title="الشكاوى"
      note={!answers && 'سجل شكوى العميل هنا، وخدمة العملاء بتتابعها'}
      actions={
        canSomewhere('tickets.open') && (
          <button type="button" className="btn" onClick={() => setCreating(true)}>
            شكوى جديدة
          </button>
        )
      }
    >
      {answers && (
        <>
          <Tabs
            label="الشكاوى"
            value={filter}
            onChange={(next) => {
              setFilter(next);
              setChosen(null);
            }}
            options={[
              ['open', 'المفتوحة'],
              ['mine', 'اللي عليا'],
              ['resolved', 'اتحلت'],
            ]}
          />
          <Loaded from={tickets}>
            {(list) => {
              const id = chosen ?? list[0]?.id;
              return (
                <div className="tickets">
                  <section className="card ticket-list" aria-label="القايمة">
                    {list.length ? (
                      list.map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          aria-pressed={t.id === id}
                          onClick={() => setChosen(t.id)}
                        >
                          <span className="row sp">
                            <b>{t.subject}</b>
                            <Tag of={t.late ? ['اتأخرنا', 'bad'] : ticketStatus[t.status]} />
                          </span>
                          <span className="mute small">
                            {t.customer.name}، رقم {t.number}، {formatMoment(t.createdAt)}
                          </span>
                        </button>
                      ))
                    ) : (
                      <Empty>مفيش شكاوى هنا.</Empty>
                    )}
                  </section>
                  {id && <Conversation key={id} id={id} onChanged={() => void tickets.mutate()} />}
                </div>
              );
            }}
          </Loaded>
        </>
      )}
      {creating && (
        <NewTicket
          onClose={() => setCreating(false)}
          onOpened={(id) => {
            setChosen(id);
            void tickets.mutate();
          }}
        />
      )}
    </Page>
  );
}

function Conversation({ id, onChanged }: { id: string; onChanged: () => void }) {
  const ticket = useApi<Ticket>(`/tickets/${id}`, 15_000);
  const [sent, setSent] = useState(0);
  const update = async (change: Promise<Ticket>) => {
    await ticket.mutate(await change, { revalidate: false });
    onChanged();
  };
  return (
    <Loaded from={ticket}>
      {(t) => (
        <>
          <section className="card stack">
            <div className="row sp">
              <h2>{t.subject}</h2>
              <Tag of={ticketStatus[t.status]} />
            </div>
            {t.messages.map((m) => (
              <div key={m.id} className={`msg ${m.internal ? 'note' : m.staff ? 'ours' : ''}`}>
                <div className="mute small">
                  {m.staff ?? t.customer.name}
                  {m.internal && '، ملاحظة داخلية'}، {formatMoment(m.createdAt)}
                </div>
                {m.body}
                {m.photos > 0 && (
                  <div className="photos">
                    {Array.from({ length: m.photos }, (_, index) => {
                      const src = `/api/tickets/${t.id}/messages/${m.id}/photos/${index}`;
                      return (
                        <a key={index} href={src} target="_blank">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={src} alt="صورة من العميل" loading="lazy" />
                        </a>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
            <Form
              key={sent}
              submit="إرسال"
              onSubmit={async (fields) => {
                await update(
                  api.post(`/tickets/${t.id}/messages`, {
                    body: fields.text('body'),
                    internal: fields.checked('internal'),
                  }),
                );
                setSent(sent + 1);
              }}
              extra={<Check name="internal" label="ملاحظة داخلية، العميل مش بيشوفها" />}
            >
              <Area label="الرد" name="body" required />
            </Form>
          </section>
          <Side ticket={t} update={update} onChanged={onChanged} />
        </>
      )}
    </Loaded>
  );
}

function Side({
  ticket,
  update,
  onChanged,
}: {
  ticket: Ticket;
  update: (change: Promise<Ticket>) => Promise<void>;
  onChanged: () => void;
}) {
  const { branches, canSomewhere } = useSession();
  const toast = useToast();
  const people = useApi<Person[]>(`/tickets/${ticket.id}/assignees`);
  const path = `/tickets/${ticket.id}`;
  const { customer, assignee, branch } = ticket;
  return (
    <aside className="card stack">
      <Facts
        of={[
          [
            'العميل',
            canSomewhere('customers.view') ? (
              <Link href={`/customers/${customer.id}`}>{customer.name}</Link>
            ) : (
              customer.name
            ),
          ],
          ['الموبايل', customer.phone && <Code>{formatPhone(customer.phone)}</Code>],
          ['الرقم', ticket.number],
          [
            'الحجز',
            ticket.bookingNumber &&
              (ticket.workOrderId ? (
                <Link href={`/work-orders/${ticket.workOrderId}`}>{ticket.bookingNumber}</Link>
              ) : (
                ticket.bookingNumber
              )),
          ],
          ['التقييم', ticket.stars && `${ticket.stars} من 5`],
          ['الرد قبل', ticket.dueAt && formatMoment(ticket.dueAt)],
        ]}
      />
      <Select
        label="المسؤول"
        value={assignee?.id ?? ''}
        options={[
          ...(assignee ? [] : [['', 'لسه مفيش'] as const]),
          ...(people.data ?? (assignee ? [assignee] : [])).map((p) => [p.id, p.name] as const),
        ]}
        onChange={(event) => {
          update(api.put(`${path}/assignee`, { staffId: event.target.value })).catch(
            (error: unknown) => toast(messageOf(error), true),
          );
        }}
      />
      {branches.length > 1 && (
        <Select
          label="الفرع"
          value={branch?.id ?? ''}
          options={[
            ...(branch ? [] : [['', 'مش محدد'] as const]),
            ...branches.map((b) => [b.id, b.nameAr] as const),
          ]}
          onChange={(event) => {
            api
              .put(`${path}/branch`, { branchId: event.target.value })
              .then(() => update(api.get(path)))
              .catch((error: unknown) => toast(messageOf(error), true))
              .finally(onChanged);
          }}
        />
      )}
      {ticket.status !== 'RESOLVED' && (
        <Act
          className="btn o"
          confirm="الشكوى اتحلت؟ لو العميل رد تاني هتتفتح لوحدها."
          run={() => update(api.post(`${path}/resolve`))}
        >
          الشكوى اتحلت
        </Act>
      )}
    </aside>
  );
}
