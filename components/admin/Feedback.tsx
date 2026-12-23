'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { postAdmin } from '@/components/admin/adminApi';
import { cn } from '@/lib/cn';

/**
 * Sekcja „Oceny kursu" w panelu admina: średnia, rozkład gwiazdek i komentarze
 * z kampanii z prośbą o ocenę (tabela course_feedback).
 * Backend: netlify/functions/admin-feedback.js (po bramce is_admin).
 */

type Row = {
  campaign: string;
  email: string;
  rating: number;
  comment: string | null;
  created_at: string;
  updated_at: string;
};
type Summary = { campaign: string; count: number; comments: number; dist: number[]; avg: number | null };
type Data = { rows: Row[]; summary: Summary[] };
type Filter = 'all' | 'comments' | 'low';

const ENDPOINT = '/.netlify/functions/admin-feedback';
const PAGE = 20;
const BTN =
  'inline-flex items-center justify-center rounded-full px-3 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50';

function fmt(iso: string): string {
  try {
    return new Date(iso).toLocaleString('pl-PL', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function Stars({ n, className }: { n: number; className?: string }) {
  return (
    <span className={cn('whitespace-nowrap tracking-tight', className)} aria-label={`${n} na 5`}>
      <span className="text-[#f5a623]">{'★'.repeat(n)}</span>
      <span className="text-slate-200">{'★'.repeat(5 - n)}</span>
    </span>
  );
}

export function Feedback() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [campaign, setCampaign] = useState<string>('');
  const [filter, setFilter] = useState<Filter>('all');
  const [shown, setShown] = useState(PAGE);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const d = await postAdmin<Data>(ENDPOINT, { action: 'list' });
      setData(d);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Nie udało się wczytać ocen.');
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Domyślnie najnowsza kampania (pierwsza w summary wg kolejności wierszy).
  useEffect(() => {
    if (data && !campaign && data.summary[0]) setCampaign(data.summary[0].campaign);
  }, [data, campaign]);

  const summary = data?.summary.find((s) => s.campaign === campaign) || null;
  const rows = useMemo(() => {
    const list = (data?.rows || []).filter((r) => r.campaign === campaign);
    if (filter === 'comments') return list.filter((r) => r.comment);
    if (filter === 'low') return list.filter((r) => r.rating <= 3);
    return list;
  }, [data, campaign, filter]);

  const remove = async (r: Row) => {
    if (!window.confirm(`Usunąć ocenę ${r.rating}/5 od ${r.email}?`)) return;
    setBusy(r.email);
    try {
      const d = await postAdmin<Data>(ENDPOINT, { action: 'delete', campaign: r.campaign, email: r.email });
      setData(d);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Nie udało się usunąć.');
    } finally {
      setBusy(null);
    }
  };

  if (error && !data) {
    return (
      <div className="mt-5 rounded-2xl border border-line bg-white p-5 text-sm text-red-600 shadow-card sm:p-6">
        {error}
      </div>
    );
  }
  if (!data) {
    return (
      <div className="mt-5 rounded-2xl border border-line bg-white p-5 text-sm text-muted shadow-card sm:p-6">
        Ładowanie ocen…
      </div>
    );
  }
  if (data.summary.length === 0) {
    return (
      <div className="mt-5 rounded-2xl border border-line bg-white p-5 text-sm text-muted shadow-card sm:p-6">
        Nie ma jeszcze żadnych ocen. Wyślij kampanię „ocena kursu” z sekcji Kampanie, a odpowiedzi pojawią
        się tutaj.
      </div>
    );
  }

  const max = summary ? Math.max(1, ...summary.dist) : 1;

  return (
    <>
      {data.summary.length > 1 && (
        <div className="mt-4 flex flex-wrap gap-2">
          {data.summary.map((s) => (
            <button
              key={s.campaign}
              type="button"
              onClick={() => {
                setCampaign(s.campaign);
                setShown(PAGE);
              }}
              className={cn(
                BTN,
                s.campaign === campaign ? 'bg-brand-500 text-white' : 'bg-cloud text-slate hover:bg-brand-50'
              )}
            >
              {s.campaign}
            </button>
          ))}
        </div>
      )}

      {summary && (
        <div className="mt-4 grid gap-4 sm:mt-5 sm:gap-6 lg:grid-cols-3">
          <div className="rounded-2xl border border-line bg-white p-4 shadow-card sm:p-6">
            <p className="text-xs font-bold uppercase tracking-wider text-muted">Średnia ocena</p>
            <p className="mt-1 text-4xl font-extrabold text-ink">
              {summary.avg !== null ? summary.avg.toFixed(2).replace('.', ',') : '—'}
              <span className="text-lg font-bold text-muted"> / 5</span>
            </p>
            <Stars n={Math.round(summary.avg || 0)} className="mt-1 block text-2xl" />
            <p className="mt-2 text-sm text-muted">
              {summary.count} {summary.count === 1 ? 'ocena' : summary.count < 5 ? 'oceny' : 'ocen'}, w tym{' '}
              {summary.comments} z komentarzem
            </p>
          </div>
          <div className="rounded-2xl border border-line bg-white p-4 shadow-card sm:p-6 lg:col-span-2">
            <p className="mb-3 text-xs font-bold uppercase tracking-wider text-muted">Rozkład</p>
            <ul className="space-y-2">
              {[5, 4, 3, 2, 1].map((n) => {
                const c = summary.dist[n - 1];
                return (
                  <li key={n} className="flex items-center gap-3 text-sm">
                    <span className="w-8 shrink-0 font-semibold text-ink">{n} ★</span>
                    <span className="h-3 flex-1 overflow-hidden rounded-full bg-cloud">
                      <span
                        className="block h-full rounded-full bg-[#f5a623]"
                        style={{ width: `${(c / max) * 100}%` }}
                      />
                    </span>
                    <span className="w-16 shrink-0 text-right text-muted">
                      {c} ({summary.count ? Math.round((c / summary.count) * 100) : 0}%)
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}

      <div className="mt-4 overflow-hidden rounded-2xl border border-line bg-white shadow-card sm:mt-6">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <h3 className="text-base font-bold text-ink">Odpowiedzi</h3>
          <div className="flex flex-wrap gap-2">
            {(
              [
                ['all', 'Wszystkie'],
                ['comments', 'Z komentarzem'],
                ['low', '1-3 gwiazdki'],
              ] as [Filter, string][]
            ).map(([f, label]) => (
              <button
                key={f}
                type="button"
                onClick={() => {
                  setFilter(f);
                  setShown(PAGE);
                }}
                className={cn(BTN, f === filter ? 'bg-brand-500 text-white' : 'bg-cloud text-slate hover:bg-brand-50')}
              >
                {label}
              </button>
            ))}
            <button type="button" onClick={load} className={cn(BTN, 'bg-cloud text-slate hover:bg-brand-50')}>
              Odśwież
            </button>
          </div>
        </div>
        {error && <p className="border-t border-line px-4 py-3 text-sm text-red-600 sm:px-6">{error}</p>}
        {rows.length === 0 ? (
          <p className="border-t border-line px-4 py-6 text-center text-sm text-muted">Brak odpowiedzi w tym widoku.</p>
        ) : (
          <ul className="divide-y divide-line border-t border-line">
            {rows.slice(0, shown).map((r) => (
              <li key={`${r.campaign}-${r.email}`} className="px-4 py-3.5 text-sm sm:px-6">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <Stars n={r.rating} className="text-lg" />
                  <span className="break-all font-semibold text-ink">{r.email}</span>
                  <span className="text-xs text-muted">{fmt(r.updated_at)}</span>
                  <button
                    type="button"
                    className={cn(BTN, 'ml-auto bg-red-50 text-red-600 hover:bg-red-100')}
                    disabled={!!busy}
                    onClick={() => remove(r)}
                  >
                    {busy === r.email ? 'Usuwam…' : 'Usuń'}
                  </button>
                </div>
                {r.comment ? (
                  <p className="mt-1.5 whitespace-pre-line text-slate">{r.comment}</p>
                ) : (
                  <p className="mt-1 text-xs text-muted">bez komentarza</p>
                )}
              </li>
            ))}
          </ul>
        )}
        {rows.length > shown && (
          <div className="border-t border-line px-4 py-3 text-center sm:px-6">
            <button
              type="button"
              className={cn(BTN, 'bg-cloud text-slate hover:bg-brand-50')}
              onClick={() => setShown((s) => s + PAGE)}
            >
              Pokaż więcej ({rows.length - shown})
            </button>
          </div>
        )}
      </div>
    </>
  );
}
