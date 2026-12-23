'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  STUDY_TOPICS,
  PLAN_MODES,
  WEEK_OPTIONS,
  LOAD_WARN_PER_DAY,
  DEFAULT_DAYS_PER_WEEK,
  planLoad,
  recommendMode,
  settingsFromPlan,
  workFromSettings,
  type CourseProgress,
  type PlanLoad,
  type PlanMode,
  type PlanWork,
} from '@/lib/planner';
import { listMaterialy } from '@/lib/db';
import type { StudyPlan } from '@/lib/types';
import { Button } from '@/components/ui/Button';
import { IconCheck } from '@/components/app/CourseIcons';
import { cn } from '@/lib/cn';
import { plural } from '@/lib/plural';

const eyebrow = 'text-[0.7rem] font-bold uppercase tracking-[0.14em] text-brand-500';
const card = 'rounded-3xl border border-line bg-white p-6 shadow-soft sm:p-8';

function perDayText(load: PlanLoad): string {
  if (load.steps === 0) return 'nic do nadrobienia';
  if (!Number.isFinite(load.perDay)) return 'brak dni nauki';
  if (load.perDay <= 1) return 'najwyżej 1 krok na dzień nauki';
  return `ok. ${load.perDay.toFixed(1).replace('.', ',')} kroku na dzień nauki`;
}

/**
 * Ustawienia planu: co już umiesz -> ile dni w tygodniu -> jeden polecany
 * wariant (pozostałe pod „Wolisz inaczej?"). Przy istniejącym planie odhaczone
 * kroki zostają, a przeliczane są tylko niezrobione.
 */
export function PlanSetup({
  plan,
  progress,
  busy,
  onSave,
  onCancel,
  onDelete,
}: {
  plan: StudyPlan[];
  progress: CourseProgress;
  busy: boolean;
  onSave: (work: (fresh: StudyPlan[]) => PlanWork, daysPerWeek: number) => void;
  onCancel?: () => void;
  onDelete?: () => void;
}) {
  const [initial] = useState(() => (plan.length ? settingsFromPlan(plan) : null));
  const [known, setKnown] = useState<Set<number>>(new Set(initial?.knownTopicIds));
  const [daysPerWeek, setDaysPerWeek] = useState(
    initial?.daysPerWeek ?? DEFAULT_DAYS_PER_WEEK
  );
  // null = idziemy za poleceniem planera
  const [picked, setPicked] = useState<PlanMode | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [p1Files, setP1Files] = useState<Record<number, string[]> | null>(null);

  // Listowanie nazw plików P1 jest dostępne dla każdego zalogowanego (treść
  // PDF nadal wymaga dostępu do działu).
  useEffect(() => {
    let cancelled = false;
    const files: Record<number, string[]> = {};
    Promise.all(
      STUDY_TOPICS.map(async (t) => {
        try {
          const list = await listMaterialy(t.id, 1);
          if (list.length) files[t.id] = list.map((f) => f.name);
        } catch {
          /* materiały działu jeszcze nie wgrane - Poziom 1 jako jeden krok */
        }
      })
    ).then(() => {
      if (!cancelled) setP1Files(files);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const loading = p1Files === null;
  const loads = useMemo(() => {
    const out = {} as Record<PlanMode, PlanLoad>;
    for (const m of PLAN_MODES) {
      out[m.key] = planLoad(
        workFromSettings({
          knownTopicIds: [...known],
          p1Files: p1Files ?? {},
          mode: m.key,
          existing: plan,
          progress,
        }),
        daysPerWeek
      );
    }
    return out;
  }, [known, p1Files, plan, progress, daysPerWeek]);

  const recommended = recommendMode(loads);
  const mode = picked ?? recommended;
  const load = loads[mode];
  const meta = PLAN_MODES.find((m) => m.key === mode)!;
  const heavy = load.perDay > LOAD_WARN_PER_DAY;
  const doneCount = plan.filter((p) => p.is_completed).length;
  const week = WEEK_OPTIONS.find((o) => o.days === daysPerWeek)!;

  const toggleKnown = (id: number) =>
    setKnown((prev) => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const save = () =>
    onSave(
      (fresh) =>
        workFromSettings({
          knownTopicIds: [...known],
          p1Files: p1Files ?? {},
          mode,
          existing: fresh,
          progress,
        }),
      daysPerWeek
    );

  return (
    <div className="space-y-6">
      {plan.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand-200 bg-brand-50 px-5 py-4 text-sm text-brand-800">
          <p>
            <strong>Twój postęp zostaje.</strong>{' '}
            {doneCount > 0
              ? `Masz ${doneCount} ${plural(doneCount, 'odhaczony krok', 'odhaczone kroki', 'odhaczonych kroków')}. Na nowo rozłożymy tylko to, co jeszcze przed Tobą.`
              : 'Na nowo rozłożymy tylko to, co jeszcze przed Tobą.'}
          </p>
          {onCancel && (
            <button
              onClick={onCancel}
              disabled={busy}
              className="font-semibold text-brand-700 underline"
            >
              Wróć do planu bez zmian
            </button>
          )}
        </div>
      )}

      <div className={card}>
        <p className={eyebrow}>Krok 1</p>
        <h2 className="mt-2 font-display text-2xl font-extrabold text-ink">
          Zaznacz, co już umiesz
        </h2>
        <p className="mt-2 text-muted">
          Te działy pominiemy. Nic nie umiesz? Zostaw puste i idź dalej.
        </p>
        <div className="mt-6 grid gap-2.5 sm:grid-cols-2">
          {STUDY_TOPICS.map((t) => {
            const on = known.has(t.id);
            return (
              <button
                key={t.id}
                onClick={() => toggleKnown(t.id)}
                aria-pressed={on}
                className={cn(
                  'flex items-center gap-3 rounded-2xl px-4 py-3 text-left text-sm font-semibold ring-1 transition-all duration-300',
                  on
                    ? 'bg-brand-50 text-brand-700 ring-brand-200'
                    : 'bg-white text-slate ring-line hover:text-ink hover:ring-brand-300'
                )}
              >
                <span
                  className={cn(
                    'flex h-6 w-6 flex-none items-center justify-center rounded-full transition-all duration-300',
                    on
                      ? 'bg-[linear-gradient(135deg,#6b4df6,#f43f8f)] text-white'
                      : 'bg-cloud text-transparent ring-1 ring-line'
                  )}
                >
                  <IconCheck className="h-3.5 w-3.5" strokeWidth={2.5} />
                </span>
                {t.name}
              </button>
            );
          })}
        </div>
      </div>

      <div className={card}>
        <p className={eyebrow}>Krok 2</p>
        <h2 className="mt-2 font-display text-2xl font-extrabold text-ink">
          Ile dni w tygodniu chcesz się uczyć?
        </h2>
        <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {WEEK_OPTIONS.map((o) => (
            <button
              key={o.days}
              onClick={() => setDaysPerWeek(o.days)}
              aria-pressed={daysPerWeek === o.days}
              className={cn(
                'rounded-2xl px-4 py-3 text-center font-bold ring-1 transition-all duration-300',
                daysPerWeek === o.days
                  ? 'bg-brand-50 text-brand-700 ring-2 ring-brand-500'
                  : 'bg-white text-slate ring-line hover:text-ink hover:ring-brand-300'
              )}
            >
              {o.days} dni
            </button>
          ))}
        </div>
        <p className="mt-3 text-sm text-muted">Uczysz się: {week.label}.</p>
      </div>

      <div className={card}>
        <p className={eyebrow}>Krok 3</p>
        <h2 className="mt-2 font-display text-2xl font-extrabold text-ink">Twój plan</h2>

        <div
          aria-live="polite"
          className="mt-5 rounded-2xl bg-brand-50/50 p-5 ring-2 ring-brand-500"
        >
          {loading ? (
            <p className="text-sm text-muted">Dobieram plan…</p>
          ) : (
            <>
              <span className="rounded-full bg-brand-100 px-3 py-1 text-xs font-bold text-brand-700">
                {mode === recommended ? 'Polecany dla Ciebie' : 'Twój wybór'}
              </span>
              <p className="mt-3 font-display text-xl font-extrabold text-ink">{meta.label}</p>
              <p className="mt-1 text-sm text-slate">{meta.desc}</p>
              <p className="mt-3 text-sm font-semibold text-ink">
                {load.steps === 0
                  ? 'Cały wybrany materiał masz już zrobiony. Zostają powtórki i arkusze.'
                  : `${load.steps} ${plural(load.steps, 'krok', 'kroki', 'kroków')} w ${load.studyDays} ${plural(load.studyDays, 'dzień', 'dni', 'dni')} nauki, ${perDayText(load)}. Na koniec próbne arkusze.`}
              </p>
              {heavy && (
                <p className="mt-2 text-sm text-magenta-600">
                  To bardzo dużo. Dodaj dzień nauki, zaznacz działy, które już umiesz
                  {mode !== 'rescue' && ', albo wybierz lżejszy wariant'}.
                </p>
              )}
            </>
          )}
        </div>

        {!loading && (
          <>
            <p className="mt-6 text-sm font-semibold text-muted">Wolisz inaczej?</p>
            <div className="mt-2 space-y-2">
              {PLAN_MODES.filter((m) => m.key !== mode).map((m) => (
                <button
                  key={m.key}
                  onClick={() => setPicked(m.key === recommended ? null : m.key)}
                  className="flex w-full flex-col gap-1 rounded-2xl bg-white px-4 py-3 text-left ring-1 ring-line transition hover:ring-brand-300 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                >
                  <span>
                    <span className="block font-bold text-ink">
                      {m.label}
                      {m.key === recommended && (
                        <span className="ml-2 text-xs font-bold text-brand-600">polecany</span>
                      )}
                    </span>
                    <span className="block text-sm text-muted">{m.desc}</span>
                  </span>
                  <span
                    className={cn(
                      'flex-none text-sm font-semibold',
                      loads[m.key].perDay > LOAD_WARN_PER_DAY
                        ? 'text-magenta-600'
                        : 'text-slate'
                    )}
                  >
                    {perDayText(loads[m.key])}
                  </span>
                </button>
              ))}
            </div>
          </>
        )}

        <div className="mt-6">
          <Button variant="gradient" size="lg" onClick={save} disabled={busy || loading}>
            {busy ? 'Układam plan…' : plan.length ? 'Zapisz nowy plan' : 'Ułóż mój plan'}
          </Button>
        </div>
        <p className="mt-4 text-sm text-muted">
          Krok to jedna rzecz do zrobienia: lekcja wideo, plik z teorią, zestaw zadań albo
          quiz. To, co odhaczysz w panelu działu, zaliczy się tu samo.
        </p>
      </div>

      {onDelete && (
        <div className="px-2 text-sm text-muted">
          {confirmDelete ? (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <span>
                Usunąć cały plan
                {doneCount > 0 &&
                  ` i ${doneCount} ${plural(doneCount, 'odhaczony krok', 'odhaczone kroki', 'odhaczonych kroków')}`}
                ? Tego nie da się cofnąć.
              </span>
              <button
                onClick={onDelete}
                disabled={busy}
                className="font-semibold text-magenta-600 underline"
              >
                Tak, usuń
              </button>
              <button
                onClick={() => setConfirmDelete(false)}
                className="font-semibold text-ink underline"
              >
                Nie, zostaw
              </button>
            </div>
          ) : (
            <button
              onClick={() => setConfirmDelete(true)}
              disabled={busy}
              className="underline hover:text-magenta-600"
            >
              Usuń plan razem z postępem
            </button>
          )}
        </div>
      )}
    </div>
  );
}
