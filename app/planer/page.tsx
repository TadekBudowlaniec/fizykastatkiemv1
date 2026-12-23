'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/components/auth/AuthProvider';
import {
  getStudyPlan,
  deleteStudyPlan,
  replaceOpenPlan,
  setPlanItemCompleted,
  getCourseProgress,
} from '@/lib/db';
import {
  generatePlanRows,
  workFromPlan,
  settingsFromPlan,
  activityMeta,
  activityKind,
  courseIdForTopic,
  isDoneInCourse,
  isExamDayPaper,
  nextExamDate,
  stepHref,
  todayYmd,
  type CourseProgress,
  type PlanWork,
} from '@/lib/planner';
import type { StudyPlan } from '@/lib/types';
import { AppHero } from '@/components/app/AppHero';
import { PlanSetup } from '@/components/app/PlanSetup';
import { Container } from '@/components/ui/Container';
import { SqueezeForm } from '@/components/landing/SqueezeForm';
import { IconArrow, IconCheck } from '@/components/app/CourseIcons';
import { cn } from '@/lib/cn';
import { plural } from '@/lib/plural';

function formatDate(iso: string): string {
  const d = new Date(iso + 'T00:00:00');
  return d.toLocaleDateString('pl-PL', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
}

const NO_PROGRESS: CourseProgress = { levels: [], materialy: [], quizzes: [] };

export default function PlanerPage() {
  const { user, loading, hasAccessToCourse, accessLoading } = useAuth();
  const uid = user?.id;
  const [plan, setPlan] = useState<StudyPlan[]>([]);
  const [phase, setPhase] = useState<'loading' | 'error' | 'config' | 'plan'>('loading');
  const [progress, setProgress] = useState<CourseProgress>(NO_PROGRESS);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [synced, setSynced] = useState(0); // ile kroków odhaczył postęp z kursu

  // Plan z bazy + synchronizacja kurs -> planer (kroki zaliczone w panelu działu).
  const fetchPlan = useCallback(async (id: string) => {
    const [rows, done] = await Promise.all([getStudyPlan(id), getCourseProgress(id)]);
    const toMark = rows.filter((r) => !r.is_completed && isDoneInCourse(r, done));
    await Promise.all(
      toMark.map((r) => setPlanItemCompleted(r.id, true).catch(() => {}))
    );
    const ids = new Set(toMark.map((r) => r.id));
    return {
      done,
      marked: toMark.length,
      rows: rows.map((r) => (ids.has(r.id) ? { ...r, is_completed: true } : r)),
    };
  }, []);

  const load = useCallback(async () => {
    if (!uid) return;
    setPhase('loading');
    try {
      const { rows, done, marked } = await fetchPlan(uid);
      setPlan(rows);
      setProgress(done);
      setSynced(marked);
      setPhase(rows.length ? 'plan' : 'config');
    } catch {
      setPhase('error');
    }
  }, [uid, fetchPlan]);

  useEffect(() => {
    load();
  }, [load]);

  /** Zapis nowego rozkładu. Odhaczone kroki zostają, wymieniamy tylko resztę. */
  const savePlan = async (
    makeWork: (fresh: StudyPlan[]) => PlanWork,
    daysPerWeek?: number
  ) => {
    if (!uid) return;
    setBusy(true);
    setError('');
    try {
      // Świeży stan z bazy: coś mogło zostać odhaczone w innej karcie.
      const { rows: fresh } = await fetchPlan(uid);
      const days = daysPerWeek ?? settingsFromPlan(fresh).daysPerWeek;
      await replaceOpenPlan(uid, fresh, generatePlanRows(uid, makeWork(fresh), days));
      await load();
      window.scrollTo({ top: 0 });
    } catch {
      setError('Nie udało się zapisać planu. Twój postęp jest bezpieczny, spróbuj jeszcze raz.');
    } finally {
      setBusy(false);
    }
  };

  const removePlan = async () => {
    if (!uid) return;
    setBusy(true);
    setError('');
    try {
      await deleteStudyPlan(uid);
      await load();
    } catch {
      setError('Nie udało się usunąć planu. Spróbuj jeszcze raz.');
    } finally {
      setBusy(false);
    }
  };

  const toggleDone = async (item: StudyPlan) => {
    const val = !item.is_completed;
    setPlan((prev) =>
      prev.map((p) => (p.id === item.id ? { ...p, is_completed: val } : p))
    );
    try {
      await setPlanItemCompleted(item.id, val);
    } catch {
      setPlan((prev) =>
        prev.map((p) => (p.id === item.id ? { ...p, is_completed: !val } : p))
      );
    }
  };

  const today = todayYmd();
  const exam = nextExamDate();
  const examStr = exam.toLocaleDateString('pl-PL', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const daysLeft = Math.max(
    0,
    Math.round((exam.getTime() - new Date(today + 'T00:00:00').getTime()) / 86400000)
  );

  // Grupowanie planu po dacie.
  const byDate = useMemo(() => {
    const m = new Map<string, StudyPlan[]>();
    for (const item of plan) {
      if (isExamDayPaper(item)) continue;
      const arr = m.get(item.scheduled_date) ?? [];
      arr.push(item);
      m.set(item.scheduled_date, arr);
    }
    return m;
  }, [plan]);

  const steps = plan.filter((p) => p.activity_type !== 'rest' && !isExamDayPaper(p));
  const overdue = steps.filter((p) => !p.is_completed && p.scheduled_date < today).length;
  const missingAccess =
    !accessLoading &&
    plan.some((p) => {
      const cid = courseIdForTopic(p.topic_name);
      return cid !== null && !hasAccessToCourse(cid);
    });
  const doneCount = steps.filter((p) => p.is_completed).length;
  const pct = steps.length ? Math.round((doneCount / steps.length) * 100) : 0;
  // Średnie obciążenie od dziś: niezrobione kroki / dni nauki (bez arkuszy,
  // bez niedziel) od dziś do przodu.
  const remaining = steps.filter(
    (p) => !p.is_completed && activityKind(p.activity_type) !== 'arkusz'
  ).length;
  const studyDaysAhead = new Set(
    steps
      .filter(
        (p) => p.scheduled_date >= today && activityKind(p.activity_type) !== 'arkusz'
      )
      .map((p) => p.scheduled_date)
  ).size;
  const topicsInPlan = new Set(
    steps.filter((p) => courseIdForTopic(p.topic_name)).map((p) => p.topic_name)
  ).size;

  // Pierwszy dzień z niezrobionym krokiem (dziś lub później) - „skocz do dziś".
  const nextDate =
    [...byDate.keys()].find(
      (d) => d >= today && (byDate.get(d) ?? []).some((i) => !i.is_completed)
    ) ?? null;

  // --- Niezalogowany ---
  if (!loading && !user) {
    return (
      <AppHero
        title="Twój planer nauki do matury 🧭"
        subtitle="Podaj e-mail - wyślemy Ci magiczny link, który otworzy Twój spersonalizowany planer."
        breadcrumb={[
          { label: 'Start', href: '/' },
          { label: 'Planer', href: '/planer' },
        ]}
      >
        <div className="mt-7">
          <SqueezeForm />
        </div>
        <p className="mt-4 text-sm text-slate-400">
          Masz już konto?{' '}
          <a href="/login" className="text-brand-300 underline">
            Zaloguj się
          </a>
          .
        </p>
      </AppHero>
    );
  }

  return (
    <>
      <AppHero
        title="Twój planer nauki 🧭"
        subtitle={`Cel: matura z fizyki - ${examStr}. Krok po kroku, aż do wyniku.`}
        breadcrumb={[
          { label: 'Start', href: '/' },
          { label: 'Planer', href: '/planer' },
        ]}
      >
        {phase === 'plan' && (
          <div className="glass mt-7 max-w-md rounded-2xl p-4 sm:p-5">
            <div className="flex items-center justify-between gap-4">
              <span className="text-[0.7rem] font-bold uppercase tracking-[0.14em] text-brand-200">
                Postęp planu
              </span>
              <span className="font-display text-lg font-extrabold text-white">
                {pct}%
              </span>
            </div>
            <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-[linear-gradient(90deg,#6b4df6,#a855f7,#f43f8f)] transition-[width] duration-700 ease-out"
                style={{ width: `${pct}%` }}
              />
            </div>
            <p className="mt-2.5 text-sm text-slate-300/85">
              {doneCount} z {steps.length} {plural(steps.length, 'kroku', 'kroków', 'kroków')} · {topicsInPlan}{' '}
              {topicsInPlan === 1 ? 'dział' : 'działów'} · {daysLeft} dni do matury
              {studyDaysAhead > 0 && remaining > 0 && (
                <>
                  {' '}
                  · ok. {(remaining / studyDaysAhead).toFixed(1).replace('.', ',')} kroku na
                  dzień nauki
                </>
              )}
            </p>
          </div>
        )}
      </AppHero>

      <section className="bg-cloud py-10 sm:py-14">
        <Container size="narrow">
          {phase === 'loading' && <p className="text-muted">Ładowanie planera…</p>}

          {phase === 'error' && (
            <div className="rounded-2xl border border-magenta-500/30 bg-white px-5 py-4 text-sm text-ink">
              Nie udało się wczytać planu. Twój postęp jest zapisany.{' '}
              <button onClick={load} className="font-semibold text-brand-700 underline">
                Spróbuj ponownie
              </button>
            </div>
          )}

          {error && (
            <p
              role="alert"
              className="mb-5 rounded-2xl border border-magenta-500/30 bg-white px-5 py-4 text-sm text-magenta-600"
            >
              {error}
            </p>
          )}

          {phase === 'config' && (
            <PlanSetup
              plan={plan}
              progress={progress}
              busy={busy}
              onSave={savePlan}
              onCancel={plan.length ? () => setPhase('plan') : undefined}
              onDelete={plan.length ? removePlan : undefined}
            />
          )}

          {/* Plan */}
          {phase === 'plan' && (
            <div>
              <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-display text-xl font-extrabold text-ink">
                  Twój harmonogram
                </h2>
                <div className="flex flex-wrap items-center gap-2">
                  {nextDate && (
                    <a
                      href={`#dzien-${nextDate}`}
                      className="rounded-full bg-brand-50 px-4 py-2 text-sm font-semibold text-brand-700 transition hover:bg-brand-100"
                    >
                      Skocz do dziś
                    </a>
                  )}
                  <button
                    onClick={() => {
                      setError('');
                      setPhase('config');
                    }}
                    disabled={busy}
                    className="rounded-full px-4 py-2 text-sm font-semibold text-muted transition hover:text-brand-700"
                  >
                    Zmień tempo lub zakres
                  </button>
                </div>
              </div>

              {synced > 0 && (
                <p className="mb-5 rounded-2xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm text-brand-800">
                  Odhaczyliśmy {synced}{' '}
                  {plural(synced, 'krok', 'kroki', 'kroków')} na
                  podstawie Twojego postępu w kursie.
                </p>
              )}

              {overdue > 0 && (
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-magenta-500/30 bg-white px-5 py-4">
                  <p className="text-sm text-ink">
                    <strong>
                      Masz {overdue}{' '}
                      {plural(overdue, 'zaległy krok', 'zaległe kroki', 'zaległych kroków')}.
                    </strong>{' '}
                    Rozłożymy je na kolejne dni, a to, co zrobione, zostanie.
                  </p>
                  <button
                    onClick={() => savePlan(workFromPlan)}
                    disabled={busy}
                    className="rounded-full bg-brand-500 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-600 disabled:opacity-60"
                  >
                    {busy ? 'Rozkładam…' : 'Rozłóż na nowo'}
                  </button>
                </div>
              )}

              {missingAccess && (
                <p className="mb-5 rounded-2xl bg-white px-5 py-4 text-sm text-muted ring-1 ring-line">
                  Lekcje wideo i PDF-y z planu są w kursie. Przy działach, których nie masz,
                  strzałka prowadzi do darmowej teorii i zadań.{' '}
                  <Link href="/cennik" className="font-semibold text-brand-700 underline">
                    Zobacz kurs
                  </Link>
                </p>
              )}

              <div className="space-y-4">
                {[...byDate.entries()].map(([date, items]) => {
                  const isToday = date === today;
                  const isPast = date < today;
                  const allDone = items.every(
                    (i) => i.is_completed || i.activity_type === 'rest'
                  );
                  const restOnly = items.every((i) => i.activity_type === 'rest');
                  return (
                    <div
                      key={date}
                      id={`dzien-${date}`}
                      className={cn(
                        'scroll-mt-28 overflow-hidden rounded-3xl border bg-white shadow-soft transition-colors',
                        isToday
                          ? 'border-brand-300'
                          : allDone && !restOnly
                            ? 'border-brand-200'
                            : 'border-line',
                        isPast && !allDone && 'border-magenta-500/30'
                      )}
                    >
                      <div
                        className={cn(
                          'flex items-center justify-between gap-3 border-b border-line px-5 py-3',
                          isToday ? 'bg-brand-50' : 'bg-cloud/70'
                        )}
                      >
                        <p className="font-bold capitalize text-ink">{formatDate(date)}</p>
                        {isToday ? (
                          <span className="rounded-full bg-[linear-gradient(120deg,#6b4df6,#f43f8f)] px-2.5 py-0.5 text-[0.7rem] font-bold uppercase tracking-wider text-white">
                            Dziś
                          </span>
                        ) : allDone && !restOnly ? (
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-brand-700">
                            <IconCheck className="h-3.5 w-3.5" strokeWidth={2.5} /> Zrobione
                          </span>
                        ) : isPast ? (
                          <span className="text-xs font-bold text-magenta-600">Zaległe</span>
                        ) : null}
                      </div>
                      <ul className="divide-y divide-line">
                        {items.map((item) => {
                          const kind = activityKind(item.activity_type);
                          const meta = activityMeta[kind];
                          const rest = kind === 'rest';
                          const courseId = courseIdForTopic(item.topic_name);
                          const access =
                            courseId !== null && (accessLoading || hasAccessToCourse(courseId));
                          return (
                            <li
                              key={item.id}
                              className="flex items-center gap-3 px-4 py-3 sm:px-5"
                            >
                              {rest ? (
                                <span className="flex h-8 w-8 flex-none items-center justify-center text-xl">
                                  {meta.icon}
                                </span>
                              ) : (
                                <button
                                  onClick={() => toggleDone(item)}
                                  aria-pressed={item.is_completed}
                                  aria-label={
                                    item.is_completed ? 'Cofnij' : 'Oznacz jako zrobione'
                                  }
                                  className={cn(
                                    'flex h-8 w-8 flex-none items-center justify-center rounded-full ring-2 transition-all duration-300',
                                    item.is_completed
                                      ? 'bg-[linear-gradient(135deg,#6b4df6,#f43f8f)] text-white ring-transparent'
                                      : 'bg-white text-transparent ring-line hover:text-brand-300 hover:ring-brand-300'
                                  )}
                                >
                                  <IconCheck className="h-4 w-4" strokeWidth={2.5} />
                                </button>
                              )}
                              <div className="min-w-0 flex-1">
                                {!rest && (
                                  <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[0.7rem] font-bold uppercase tracking-wider text-brand-500">
                                    <span>
                                      {meta.icon} {meta.short}
                                    </span>
                                    {courseId && (
                                      <span className="normal-case tracking-normal text-muted">
                                        · {item.topic_name}
                                      </span>
                                    )}
                                  </p>
                                )}
                                <p
                                  className={cn(
                                    'text-sm leading-snug',
                                    item.is_completed
                                      ? 'text-muted line-through'
                                      : 'text-ink'
                                  )}
                                >
                                  {item.description}
                                </p>
                              </div>
                              {courseId && !item.is_completed && (
                                <Link
                                  href={stepHref(courseId, item.activity_type, access)}
                                  aria-label={`${access ? 'Otwórz dział' : 'Darmowe materiały'}: ${item.topic_name}`}
                                  className="inline-flex h-9 w-9 flex-none items-center justify-center rounded-full bg-cloud text-brand-700 transition hover:bg-brand-50 sm:h-auto sm:w-auto sm:gap-1 sm:bg-transparent sm:px-3 sm:py-1.5 sm:text-xs sm:font-semibold"
                                >
                                  <span className="hidden sm:inline">
                                    {access ? 'Otwórz dział' : 'Darmowe materiały'}
                                  </span>
                                  <IconArrow className="h-3.5 w-3.5" />
                                </Link>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </Container>
      </section>
    </>
  );
}
