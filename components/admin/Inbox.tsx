'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { postAdmin } from '@/components/admin/adminApi';
import { cn } from '@/lib/cn';

/**
 * Sekcja „Poczta" w panelu admina: maile odebrane (Resend Receiving) i wysłane.
 * Lista jest zwarta (2 linie na mail), treść dociąga się dopiero po rozwinięciu.
 * Backend: netlify/functions/admin-emails.js (po bramce is_admin).
 */

type Box = 'received' | 'sent';
type Item = {
  id: string;
  from: string;
  to: string[];
  subject: string;
  created_at: string;
  status: string | null;
  attachments: number;
};
type Detail = Omit<Item, 'attachments'> & {
  cc: string[];
  reply_to: string[];
  html: string | null;
  text: string | null;
  attachments: { filename: string; size: number | null; content_type: string | null }[];
};
type BoxState = { items: Item[]; hasMore: boolean; loading: boolean; error: string | null; loaded: boolean };

const ENDPOINT = '/.netlify/functions/admin-emails';
const EMPTY: BoxState = { items: [], hasMore: false, loading: false, error: null, loaded: false };
const BTN =
  'inline-flex items-center justify-center rounded-full px-3 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50';

const STATUS: Record<string, { label: string; cls: string }> = {
  delivered: { label: 'Dostarczony', cls: 'bg-emerald-50 text-emerald-700' },
  opened: { label: 'Otwarty', cls: 'bg-brand-50 text-brand-700' },
  clicked: { label: 'Kliknięty', cls: 'bg-brand-50 text-brand-700' },
  sent: { label: 'Wysłany', cls: 'bg-cloud text-slate' },
  queued: { label: 'W kolejce', cls: 'bg-cloud text-slate' },
  scheduled: { label: 'Zaplanowany', cls: 'bg-cloud text-slate' },
  delivery_delayed: { label: 'Opóźniony', cls: 'bg-amber-50 text-amber-700' },
  bounced: { label: 'Odbity', cls: 'bg-red-50 text-red-600' },
  complained: { label: 'Spam', cls: 'bg-red-50 text-red-600' },
  failed: { label: 'Błąd', cls: 'bg-red-50 text-red-600' },
  canceled: { label: 'Anulowany', cls: 'bg-cloud text-slate' },
};

/** „Jan Kowalski <jan@x.pl>" → { name: 'Jan Kowalski', addr: 'jan@x.pl' } */
function parseAddr(s: string): { name: string; addr: string } {
  const m = /^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/.exec(s || '');
  if (m) return { name: m[1].trim() || m[2], addr: m[2] };
  return { name: s || '—', addr: s || '' };
}

function shortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  if (d.toDateString() === now.toDateString())
    return d.toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' });
  if (d.getFullYear() === now.getFullYear())
    return d.toLocaleDateString('pl-PL', { day: 'numeric', month: 'short' });
  return d.toLocaleDateString('pl-PL', { day: '2-digit', month: '2-digit', year: '2-digit' });
}

function fullDate(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleString('pl-PL', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function fmtSize(n: number | null): string {
  if (!n) return '';
  return n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} kB`;
}

/** Treść HTML w odizolowanej ramce: bez skryptów, linki w nowej karcie, wysokość dopasowana do treści. */
function MailFrame({ html }: { html: string }) {
  const ref = useRef<HTMLIFrameElement>(null);
  const [h, setH] = useState(160);
  const doc = useMemo(
    () =>
      `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><base target="_blank"><style>html,body{margin:0;padding:0;background:#fff}body{font:14px/1.5 system-ui,-apple-system,Segoe UI,sans-serif;color:#1f2937;overflow-wrap:anywhere}img{max-width:100%!important;height:auto!important}table{max-width:100%!important}pre{white-space:pre-wrap}</style></head><body>${html}</body></html>`,
    [html]
  );
  const measure = () => {
    const d = ref.current?.contentDocument;
    if (d) setH(Math.max(80, d.documentElement.scrollHeight));
  };
  return (
    <iframe
      ref={ref}
      title="Treść maila"
      srcDoc={doc}
      // Bez allow-scripts: żaden skrypt z maila się nie wykona. allow-same-origin tylko po to,
      // żeby rodzic mógł zmierzyć wysokość treści.
      sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
      onLoad={() => {
        measure();
        // Obrazki doczytują się po load — mierzymy jeszcze raz.
        setTimeout(measure, 600);
      }}
      style={{ height: Math.min(h, 640) }}
      className="block w-full rounded-xl border border-line bg-white"
    />
  );
}

function Row({
  item,
  box,
  open,
  onToggle,
  detail,
  detailError,
}: {
  item: Item;
  box: Box;
  open: boolean;
  onToggle: () => void;
  detail: Detail | undefined;
  detailError: string | undefined;
}) {
  // Odebrane: pokazujemy nadawcę; wysłane: adresata.
  const who = box === 'received' ? parseAddr(item.from) : parseAddr(item.to[0] || '');
  const more = box === 'sent' && item.to.length > 1 ? ` +${item.to.length - 1}` : '';
  const st = item.status ? STATUS[item.status] || { label: item.status, cls: 'bg-cloud text-slate' } : null;
  const replyTo = detail ? parseAddr(detail.reply_to[0] || detail.from).addr : parseAddr(item.from).addr;
  const [showText, setShowText] = useState(false);

  return (
    <li className={cn(open && 'bg-cloud/50')}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full items-start gap-3 px-4 py-2.5 text-left transition hover:bg-cloud/60 sm:px-6"
      >
        <span
          aria-hidden
          className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-bold uppercase text-brand-700"
        >
          {(who.name || '?').replace(/[^\p{L}\p{N}]/gu, '').charAt(0) || '?'}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-2">
            <span className="min-w-0 flex-1 truncate text-sm font-semibold text-ink">
              {box === 'sent' && <span className="font-normal text-muted">do: </span>}
              {who.name}
              {more && <span className="font-normal text-muted">{more}</span>}
            </span>
            <span className="shrink-0 text-[0.7rem] text-muted">{shortDate(item.created_at)}</span>
          </span>
          <span className="mt-0.5 flex items-center gap-1.5">
            <span className="min-w-0 flex-1 truncate text-[0.8rem] text-slate">
              {item.subject || <em className="text-muted">(bez tematu)</em>}
            </span>
            {item.attachments > 0 && (
              <span className="shrink-0 text-[0.7rem] text-muted" title="Załączniki">
                📎{item.attachments}
              </span>
            )}
            {st && (
              <span className={cn('shrink-0 rounded-full px-1.5 py-px text-[0.6rem] font-semibold', st.cls)}>
                {st.label}
              </span>
            )}
          </span>
        </span>
        <svg
          viewBox="0 0 24 24"
          className={cn('mt-2 h-4 w-4 shrink-0 text-muted transition-transform', open && 'rotate-180')}
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          aria-hidden
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>

      {open && (
        <div className="px-4 pb-4 sm:px-6 sm:pl-[4.25rem]">
          <dl className="mb-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 gap-y-0.5 text-xs">
            <dt className="text-muted">Od</dt>
            <dd className="break-all text-ink">{item.from}</dd>
            <dt className="text-muted">Do</dt>
            <dd className="break-all text-ink">{item.to.join(', ')}</dd>
            {detail && detail.cc.length > 0 && (
              <>
                <dt className="text-muted">DW</dt>
                <dd className="break-all text-ink">{detail.cc.join(', ')}</dd>
              </>
            )}
            <dt className="text-muted">Data</dt>
            <dd className="text-ink">{fullDate(item.created_at)}</dd>
          </dl>

          {detailError ? (
            <p className="text-sm text-red-600">{detailError}</p>
          ) : !detail ? (
            <p className="text-sm text-muted">Wczytuję treść…</p>
          ) : (
            <>
              {detail.html && detail.text && (
                <div className="mb-2 flex gap-1.5">
                  {(['HTML', 'Tekst'] as const).map((l, i) => (
                    <button
                      key={l}
                      type="button"
                      onClick={() => setShowText(i === 1)}
                      className={cn(
                        BTN,
                        'px-2.5 py-1',
                        showText === (i === 1) ? 'bg-brand-500 text-white' : 'bg-white text-slate ring-1 ring-line'
                      )}
                    >
                      {l}
                    </button>
                  ))}
                </div>
              )}
              {detail.html && !showText ? (
                <MailFrame html={detail.html} />
              ) : detail.text ? (
                <pre className="max-h-[640px] overflow-auto whitespace-pre-wrap break-words rounded-xl border border-line bg-white p-3 font-sans text-sm text-ink">
                  {detail.text}
                </pre>
              ) : (
                <p className="text-sm text-muted">Mail nie ma treści.</p>
              )}

              {detail.attachments.length > 0 && (
                <ul className="mt-3 flex flex-wrap gap-1.5">
                  {detail.attachments.map((a, i) => (
                    <li
                      key={i}
                      className="max-w-full truncate rounded-lg bg-white px-2 py-1 text-xs text-slate ring-1 ring-line"
                    >
                      📎 {a.filename} {a.size ? <span className="text-muted">· {fmtSize(a.size)}</span> : null}
                    </li>
                  ))}
                </ul>
              )}

              {box === 'received' && replyTo && (
                <div className="mt-3">
                  <a
                    href={`mailto:${replyTo}?subject=${encodeURIComponent(
                      /^re:/i.test(item.subject) ? item.subject : `Re: ${item.subject}`
                    )}`}
                    className={cn(BTN, 'bg-white text-slate ring-1 ring-line hover:bg-brand-50')}
                  >
                    Odpowiedz w aplikacji pocztowej
                  </a>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </li>
  );
}

export function Inbox() {
  const [box, setBox] = useState<Box>('received');
  const [boxes, setBoxes] = useState<Record<Box, BoxState>>({ received: EMPTY, sent: EMPTY });
  const [openId, setOpenId] = useState<string | null>(null);
  const [details, setDetails] = useState<Record<string, Detail>>({});
  const [detailErr, setDetailErr] = useState<Record<string, string>>({});
  const [q, setQ] = useState('');

  const load = useCallback(async (b: Box, after?: string) => {
    setBoxes((s) => ({ ...s, [b]: { ...s[b], loading: true, error: null } }));
    try {
      const d = await postAdmin<{ items: Item[]; hasMore: boolean }>(ENDPOINT, { action: 'list', box: b, after });
      setBoxes((s) => ({
        ...s,
        [b]: {
          items: after ? [...s[b].items, ...d.items] : d.items,
          hasMore: d.hasMore,
          loading: false,
          error: null,
          loaded: true,
        },
      }));
    } catch (e) {
      setBoxes((s) => ({
        ...s,
        [b]: { ...s[b], loading: false, loaded: true, error: e instanceof Error ? e.message : 'Nie udało się wczytać.' },
      }));
    }
  }, []);

  // Każdą skrzynkę wczytujemy dopiero, gdy ktoś na nią przejdzie.
  useEffect(() => {
    if (!boxes[box].loaded && !boxes[box].loading) load(box);
  }, [box, boxes, load]);

  const toggle = async (id: string) => {
    if (openId === id) return setOpenId(null);
    setOpenId(id);
    if (details[id]) return;
    try {
      const d = await postAdmin<{ email: Detail }>(ENDPOINT, { action: 'get', box, id });
      setDetails((s) => ({ ...s, [id]: d.email }));
    } catch (e) {
      setDetailErr((s) => ({ ...s, [id]: e instanceof Error ? e.message : 'Nie udało się wczytać treści.' }));
    }
  };

  const refresh = () => {
    setOpenId(null);
    setDetailErr({});
    load(box);
  };

  const state = boxes[box];
  const items = useMemo(() => {
    const n = q.trim().toLowerCase();
    if (!n) return state.items;
    return state.items.filter((i) =>
      [i.from, i.subject, ...i.to].some((v) => v.toLowerCase().includes(n))
    );
  }, [state.items, q]);
  const last = state.items[state.items.length - 1];

  return (
    <div className="mt-4 overflow-hidden rounded-2xl border border-line bg-white shadow-card sm:mt-5">
      <div className="flex flex-wrap items-center gap-2 px-4 py-3 sm:px-6">
        <div className="flex rounded-full bg-cloud p-0.5" role="tablist" aria-label="Skrzynka">
          {(
            [
              ['received', 'Odebrane'],
              ['sent', 'Wysłane'],
            ] as [Box, string][]
          ).map(([b, label]) => (
            <button
              key={b}
              type="button"
              role="tab"
              aria-selected={box === b}
              onClick={() => {
                setBox(b);
                setOpenId(null);
              }}
              className={cn(
                'rounded-full px-3.5 py-1.5 text-xs font-semibold transition',
                box === b ? 'bg-white text-ink shadow-soft' : 'text-muted hover:text-ink'
              )}
            >
              {label}
              {boxes[b].loaded && (
                <span className="ml-1 text-muted">
                  {boxes[b].items.length}
                  {boxes[b].hasMore ? '+' : ''}
                </span>
              )}
            </button>
          ))}
        </div>
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Szukaj…"
          className="order-last w-full min-w-0 rounded-full border sm:order-none sm:w-auto sm:flex-1 border-line bg-cloud px-3 py-1.5 text-sm text-ink outline-none focus:border-brand-300 focus:bg-white"
        />
        <button
          type="button"
          onClick={refresh}
          disabled={state.loading}
          className={cn(BTN, 'ml-auto bg-cloud text-slate hover:bg-brand-50 sm:ml-0')}
        >
          {state.loading ? '…' : 'Odśwież'}
        </button>
      </div>

      {state.error && <p className="border-t border-line px-4 py-3 text-sm text-red-600 sm:px-6">{state.error}</p>}

      {!state.loaded && state.loading ? (
        <p className="border-t border-line px-4 py-6 text-center text-sm text-muted">Wczytuję maile…</p>
      ) : items.length === 0 && !state.error ? (
        <p className="border-t border-line px-4 py-6 text-center text-sm text-muted">
          {q
            ? 'Nic nie pasuje do wyszukiwania (szukam w wczytanych mailach).'
            : box === 'received'
              ? 'Brak odebranych maili. Wiadomości na adresy @fizykastatkiem.pl pojawią się tutaj.'
              : 'Brak wysłanych maili.'}
        </p>
      ) : (
        <ul className="divide-y divide-line border-t border-line">
          {items.map((it) => (
            <Row
              key={it.id}
              item={it}
              box={box}
              open={openId === it.id}
              onToggle={() => toggle(it.id)}
              detail={details[it.id]}
              detailError={detailErr[it.id]}
            />
          ))}
        </ul>
      )}

      {state.hasMore && last && (
        <div className="border-t border-line px-4 py-3 text-center sm:px-6">
          <button
            type="button"
            className={cn(BTN, 'bg-cloud text-slate hover:bg-brand-50')}
            disabled={state.loading}
            onClick={() => load(box, last.id)}
          >
            {state.loading ? 'Wczytuję…' : 'Wczytaj starsze'}
          </button>
        </div>
      )}
    </div>
  );
}
