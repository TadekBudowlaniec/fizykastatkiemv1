import { COURSES } from '@/lib/courses';
import type { StudyPlan, UserLevel, UserMaterial } from '@/lib/types';

export const STUDY_TOPICS = COURSES.map((c) => ({
  id: c.id,
  name: c.title,
}));

/** Finisz: tyle ostatnich dni kalendarzowych przed maturą to pełne arkusze. */
const FINISH_DAYS = 21;

// ---------------------------------------------------------------------------
// Typy aktywności = kroki ścieżki działu (spójne z panelem kursu):
//   video        obejrzenie lekcji wideo
//   p1:<plik>    jeden plik teorii Poziomu 1 (gdy znamy listę plików)
//   p1           cały Poziom 1 (tylko gdy dział nie ma jeszcze wgranych plików)
//   p2 / p3 / p4 Poziom 2 (dogrzewające), 3 (autorskie maturalne), 4 (arkusz CKE)
//   quiz         quiz sprawdzający działu
//   arkusz       pełny arkusz maturalny na finiszu
//   rest         niedziela
// Typ trzymamy w kolumnie activity_type (tekst); dla plików P1 dopisujemy
// nazwę pliku po dwukropku, żeby dało się zsynchronizować z user_materialy.
// ---------------------------------------------------------------------------

export type ActivityKind =
  | 'video'
  | 'p1'
  | 'p2'
  | 'p3'
  | 'p4'
  | 'quiz'
  | 'arkusz'
  | 'powtorka'
  | 'rest';

export function activityKind(type: string): ActivityKind {
  const base = type.split(':')[0];
  if (
    base === 'video' ||
    base === 'p1' ||
    base === 'p2' ||
    base === 'p3' ||
    base === 'p4' ||
    base === 'quiz' ||
    base === 'arkusz' ||
    base === 'powtorka' ||
    base === 'rest'
  )
    return base;
  // Stare plany (etap_1..3) - traktuj jak poziomy.
  if (base === 'etap_1') return 'p1';
  if (base === 'etap_2') return 'p2';
  if (base === 'etap_3') return 'p3';
  return 'p1';
}

/** Nazwa pliku P1 zakodowana w activity_type („p1:<plik>") albo null. */
export function activityFile(type: string): string | null {
  const i = type.indexOf(':');
  return type.startsWith('p1:') && i > 0 ? type.slice(i + 1) : null;
}

export const activityMeta: Record<
  ActivityKind,
  { icon: string; label: string; short: string }
> = {
  video: { icon: '🎬', label: 'Lekcja wideo', short: 'Wideo' },
  p1: { icon: '📘', label: 'Poziom 1 · Teoria i Rozgrzewka', short: 'Poziom 1' },
  p2: { icon: '📗', label: 'Poziom 2 · Zadania Dogrzewające', short: 'Poziom 2' },
  p3: { icon: '📙', label: 'Poziom 3 · Autorskie Zadania Maturalne', short: 'Poziom 3' },
  p4: { icon: '📕', label: 'Poziom 4 · Arkusz CKE', short: 'Poziom 4' },
  quiz: { icon: '🧩', label: 'Quiz sprawdzający', short: 'Quiz' },
  arkusz: { icon: '📝', label: 'Arkusz maturalny', short: 'Arkusz' },
  powtorka: { icon: '🔁', label: 'Powtórka', short: 'Powtórka' },
  rest: { icon: '🌴', label: 'Dzień wolny', short: 'Wolne' },
};

// Dawne tytuły działów (plany wygenerowane przed zmianą nazw).
const LEGACY_TITLES: Record<string, string> = {
  'Prąd elektryczny': 'Prąd stały',
  'Fizyka jądrowa i relatywistyczna': 'Fizyka jądrowa i relatywistyka',
};

/** ID działu po nazwie tematu z planu (topic_name = tytuł działu). */
export function courseIdForTopic(topicName: string): number | null {
  const title = LEGACY_TITLES[topicName] ?? topicName;
  return COURSES.find((c) => c.title === title)?.id ?? null;
}

function prettyFile(name: string): string {
  return name.replace(/\.pdf$/i, '').replace(/_/g, ' ');
}

function ymd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Najbliższa data matury z fizyki: 19 maja (bieżący lub następny rok). */
export function nextExamDate(from = new Date()): Date {
  const year = from.getFullYear();
  let exam = new Date(year, 4, 19);
  if (from >= exam) exam = new Date(year + 1, 4, 19);
  return exam;
}

type PlanRow = Omit<StudyPlan, 'id'>;

/** Dzisiejsza data jako YYYY-MM-DD (czas lokalny). */
export function todayYmd(): string {
  return ymd(new Date());
}

// ---------------------------------------------------------------------------
// Warianty planu - ile ścieżki działu wchodzi do planu. Gdy do matury jest mało
// czasu, cały materiał daje nierealną liczbę kroków dziennie.
// ---------------------------------------------------------------------------

export type PlanMode = 'full' | 'short' | 'rescue';

export const PLAN_MODES: { key: PlanMode; label: string; desc: string }[] = [
  {
    key: 'full',
    label: 'Cały materiał',
    desc: 'Wideo, teoria, wszystkie zadania, zadania CKE i quizy.',
  },
  {
    key: 'short',
    label: 'Najważniejsze',
    desc: 'Wideo, teoria i zadania. Bez zadań CKE z działów (Poziom 4) i bez quizów.',
  },
  {
    key: 'rescue',
    label: 'Na ostatnią chwilę',
    desc: 'Tylko wideo i autorskie zadania maturalne.',
  },
];

/** Powyżej tylu kroków na dzień nauki plan uznajemy za nierealny i ostrzegamy. */
export const LOAD_WARN_PER_DAY = 3;

// Dni nauki w tygodniu (getDay(): 0 = niedziela).
export const WEEK_OPTIONS: { days: number; label: string; weekdays: number[] }[] = [
  { days: 3, label: 'pon., śr., pt.', weekdays: [1, 3, 5] },
  { days: 4, label: 'pon., wt., czw., sob.', weekdays: [1, 2, 4, 6] },
  { days: 5, label: 'od poniedziałku do piątku', weekdays: [1, 2, 3, 4, 5] },
  { days: 6, label: 'od poniedziałku do soboty', weekdays: [1, 2, 3, 4, 5, 6] },
];
export const DEFAULT_DAYS_PER_WEEK = 5;

function weekdaysFor(daysPerWeek: number): Set<number> {
  const opt = WEEK_OPTIONS.find((o) => o.days === daysPerWeek);
  return new Set((opt ?? WEEK_OPTIONS[2]).weekdays);
}

export type PlanStep = { topic: string; type: string; desc: string };

/** Kolejka kroków w kolejności ścieżki działu (jak w panelu kursu). */
function buildQueue(
  knownTopicIds: number[],
  p1Files: Record<number, string[]>,
  mode: PlanMode
): PlanStep[] {
  const known = new Set(knownTopicIds);
  const queue: PlanStep[] = [];
  for (const t of STUDY_TOPICS) {
    if (known.has(t.id)) continue;
    queue.push({ topic: t.name, type: 'video', desc: 'Obejrzyj lekcję wideo działu' });
    if (mode !== 'rescue') {
      const files = p1Files[t.id] ?? [];
      if (files.length) {
        for (const f of files) {
          queue.push({
            topic: t.name,
            type: `p1:${f}`,
            desc: `Teoria: ${prettyFile(f)} (przeczytaj i zrób rozgrzewkę)`,
          });
        }
      } else {
        queue.push({
          topic: t.name,
          type: 'p1',
          desc: 'Poziom 1: przerób wszystkie pliki teorii i rozgrzewkę',
        });
      }
      queue.push({
        topic: t.name,
        type: 'p2',
        desc: 'Poziom 2: rozwiąż zadania dogrzewające, sprawdź z odpowiedziami',
      });
    }
    queue.push({
      topic: t.name,
      type: 'p3',
      desc: 'Poziom 3: autorskie zadania maturalne, potem odpowiedzi',
    });
    if (mode === 'full') {
      queue.push({
        topic: t.name,
        type: 'p4',
        desc: 'Poziom 4: prawdziwe zadania CKE z tego działu',
      });
      queue.push({ topic: t.name, type: 'quiz', desc: 'Quiz sprawdzający działu' });
    }
  }
  return queue;
}

// ---------------------------------------------------------------------------
// Zapisany postęp. Odhaczone wiersze planu są nietykalne: zmiana tempa zastępuje
// wyłącznie kroki niezrobione.
// ---------------------------------------------------------------------------

const MATERIAL: ActivityKind[] = ['video', 'p1', 'p2', 'p3', 'p4', 'quiz'];

/** Krok materiału działu (nie powtórka, arkusz ani dzień wolny). */
function isMaterial(type: string): boolean {
  return MATERIAL.includes(activityKind(type));
}

function stepKey(topic: string, type: string): string {
  const course = courseIdForTopic(topic) ?? topic;
  return `${course}|${activityKind(type)}|${activityFile(type) ?? ''}`;
}

/** Czy krok jest już zaliczony w odhaczonych wierszach planu. */
function isDoneInPlan(step: PlanStep, doneKeys: Set<string>): boolean {
  if (doneKeys.has(stepKey(step.topic, step.type))) return true;
  // Starszy plan: „cały Poziom 1" jako jeden odhaczony krok = każdy jego plik.
  return activityKind(step.type) === 'p1' && doneKeys.has(stepKey(step.topic, 'p1'));
}

export type PlanWork = {
  /** kroki do rozłożenia na dni */
  todo: PlanStep[];
  /** kroki zaliczone w kursie, których nie ma jeszcze w planie */
  doneInCourse: PlanStep[];
  /** działy już zaczęte (do powtórek) */
  startedTopics: string[];
  papersDone: number;
  /** dziś już coś odhaczono - nowe kroki zaczynają się od jutra */
  startTomorrow: boolean;
};

function workContext(existing: StudyPlan[]) {
  const done = existing.filter((r) => r.is_completed);
  const doneMaterial = done.filter((r) => isMaterial(r.activity_type));
  return {
    doneKeys: new Set(doneMaterial.map((r) => stepKey(r.topic_name, r.activity_type))),
    startedTopics: [...new Set(doneMaterial.map((r) => r.topic_name))],
    papersDone: done.filter((r) => activityKind(r.activity_type) === 'arkusz').length,
    startTomorrow: done.some(
      (r) => r.scheduled_date === todayYmd() && r.activity_type !== 'rest'
    ),
  };
}

/** Praca dla nowych ustawień, z pominięciem tego, co uczeń już zrobił. */
export function workFromSettings(opts: {
  knownTopicIds: number[];
  p1Files: Record<number, string[]>;
  mode: PlanMode;
  existing: StudyPlan[];
  progress: CourseProgress;
}): PlanWork {
  const { doneKeys, startedTopics, ...rest } = workContext(opts.existing);

  // Gdy lista plików działu się nie wczytała, bierzemy pliki z obecnego planu.
  const files: Record<number, string[]> = { ...opts.p1Files };
  for (const t of STUDY_TOPICS) {
    if (files[t.id]?.length) continue;
    const known = opts.existing
      .filter((r) => courseIdForTopic(r.topic_name) === t.id)
      .map((r) => activityFile(r.activity_type))
      .filter((f): f is string => Boolean(f));
    if (known.length) files[t.id] = [...new Set(known)].sort();
  }

  const todo: PlanStep[] = [];
  const doneInCourse: PlanStep[] = [];
  for (const step of buildQueue(opts.knownTopicIds, files, opts.mode)) {
    if (isDoneInPlan(step, doneKeys)) continue;
    if (
      isDoneInCourse({ topic_name: step.topic, activity_type: step.type }, opts.progress)
    ) {
      doneInCourse.push(step);
    } else {
      todo.push(step);
    }
  }
  return {
    todo,
    doneInCourse,
    startedTopics: [...new Set([...startedTopics, ...doneInCourse.map((s) => s.topic)])],
    ...rest,
  };
}

/** Praca dla „rozłóż na nowo": te same niezrobione kroki, w tej samej kolejności. */
export function workFromPlan(existing: StudyPlan[]): PlanWork {
  const { doneKeys, startedTopics, ...rest } = workContext(existing);
  const seen = new Set<string>();
  const todo: PlanStep[] = [];
  const open = existing
    .filter((r) => !r.is_completed && isMaterial(r.activity_type))
    .sort((a, b) =>
      a.scheduled_date === b.scheduled_date
        ? a.id - b.id
        : a.scheduled_date < b.scheduled_date
          ? -1
          : 1
    );
  for (const r of open) {
    const step = { topic: r.topic_name, type: r.activity_type, desc: r.description };
    const key = stepKey(step.topic, step.type);
    if (seen.has(key) || isDoneInPlan(step, doneKeys)) continue;
    seen.add(key);
    todo.push(step);
  }
  return { todo, doneInCourse: [], startedTopics, ...rest };
}

/** Ustawienia odczytane z istniejącego planu (nie trzymamy ich osobno w bazie). */
export function settingsFromPlan(existing: StudyPlan[]): {
  knownTopicIds: number[];
  mode: PlanMode;
  daysPerWeek: number;
} {
  const material = existing.filter((r) => isMaterial(r.activity_type));
  const topics = new Set(material.map((r) => courseIdForTopic(r.topic_name)));
  const kinds = new Set(material.map((r) => activityKind(r.activity_type)));
  const mode: PlanMode =
    !material.length || kinds.has('p4') || kinds.has('quiz')
      ? 'full'
      : kinds.has('p1') || kinds.has('p2')
        ? 'short'
        : 'rescue';

  // Dzień tygodnia liczy się, gdy plan korzysta z niego regularnie (pojedynczy
  // start w niedzielę nie robi z planu siedmiodniowego).
  const perWeekday = new Array(7).fill(0) as number[];
  const dates = new Set(
    existing
      .filter((r) => r.activity_type !== 'rest')
      .map((r) => r.scheduled_date)
  );
  for (const d of dates) perWeekday[new Date(d + 'T00:00:00').getDay()] += 1;
  const max = Math.max(...perWeekday);
  const used = perWeekday.filter((n) => n > 0 && n >= max * 0.25).length;
  return {
    knownTopicIds: STUDY_TOPICS.filter((t) => !topics.has(t.id)).map((t) => t.id),
    mode,
    daysPerWeek: dates.size >= 7 ? Math.min(6, Math.max(3, used)) : DEFAULT_DAYS_PER_WEEK,
  };
}

// ---------------------------------------------------------------------------
// Rozkład na dni
// ---------------------------------------------------------------------------

/**
 * Dni od dziś (albo jutra) do dnia PRZED maturą. Finisz na arkusze to ostatnie
 * 3 tygodnie, a przy krótszym starcie najwyżej 1/3 pozostałego czasu - dzięki
 * temu materiał nigdy nie ląduje w jednym dniu.
 */
function partitionDays(daysPerWeek: number, startTomorrow: boolean) {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const exam = nextExamDate(start);
  if (startTomorrow) start.setDate(start.getDate() + 1);

  const days: Date[] = [];
  for (const d = new Date(start); d < exam; d.setDate(d.getDate() + 1)) {
    days.push(new Date(d));
  }
  const finish = Math.min(FINISH_DAYS, Math.floor(days.length / 3));
  const before = days.slice(0, days.length - finish);
  const weekdays = weekdaysFor(daysPerWeek);
  return {
    // Pierwszy dzień zawsze ma zadanie, nawet gdy wypada poza dniami nauki.
    studyDays: before.filter((d, i) => i === 0 || weekdays.has(d.getDay())),
    restDays: before.filter((d, i) => i > 0 && d.getDay() === 0),
    paperDays: days
      .slice(days.length - finish)
      .filter((d) => weekdays.has(d.getDay())),
  };
}

export type PlanLoad = {
  steps: number;
  studyDays: number;
  perDay: number;
};

/** Obciążenie planu przed zapisaniem: kroki, dni nauki, kroki na dzień nauki. */
export function planLoad(work: PlanWork, daysPerWeek: number): PlanLoad {
  const { studyDays } = partitionDays(daysPerWeek, work.startTomorrow);
  const steps = work.todo.length;
  return {
    steps,
    studyDays: studyDays.length,
    perDay: steps === 0 ? 0 : studyDays.length ? steps / studyDays.length : Infinity,
  };
}

/** Najpełniejszy wariant, który da się zrealizować w dostępnym czasie. */
export function recommendMode(loads: Record<PlanMode, PlanLoad>): PlanMode {
  return (
    PLAN_MODES.find((m) => loads[m.key].perDay <= LOAD_WARN_PER_DAY)?.key ?? 'rescue'
  );
}

/**
 * Wiersze planu: kroki równo na dni nauki, dni bez nowego materiału = powtórki,
 * niedziele = wolne, finisz = pełne arkusze.
 */
export function generatePlanRows(
  userId: string,
  work: PlanWork,
  daysPerWeek: number
): PlanRow[] {
  const { studyDays, restDays, paperDays } = partitionDays(
    daysPerWeek,
    work.startTomorrow
  );
  const rows: PlanRow[] = [];
  const add = (
    date: string,
    topic_name: string,
    activity_type: string,
    description: string,
    is_completed = false
  ) =>
    rows.push({
      user_id: userId,
      scheduled_date: date,
      topic_name,
      activity_type,
      description,
      is_completed,
    });

  // Postęp z kursu od razu widoczny w planie (jako wczorajszy, zrobiony).
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  for (const s of work.doneInCourse) add(ymd(yesterday), s.topic, s.type, s.desc, true);

  const { todo } = work;
  const byDay: PlanStep[][] = studyDays.map(() => []);
  if (studyDays.length) {
    todo.forEach((s, i) => {
      byDay[Math.floor((i * studyDays.length) / todo.length)].push(s);
    });
  }
  const started = [...work.startedTopics];
  let reviewPtr = 0;
  studyDays.forEach((d, i) => {
    for (const s of byDay[i]) {
      if (!started.includes(s.topic)) started.push(s.topic);
      add(ymd(d), s.topic, s.type, s.desc);
    }
    if (!byDay[i].length && started.length) {
      const topic = started[reviewPtr % started.length];
      reviewPtr += 1;
      add(
        ymd(d),
        topic,
        'powtorka',
        `Powtórka: ${topic} — wróć do zadań i sprawdź, ile pamiętasz.`
      );
    }
  });

  for (const d of restDays) {
    add(ymd(d), 'Odpoczynek', 'rest', 'Dzień wolny 🌴 - naładuj baterie.');
  }
  paperDays.forEach((d, i) =>
    add(
      ymd(d),
      'Arkusz maturalny',
      'arkusz',
      `Rozwiąż arkusz maturalny #${work.papersDone + i + 1} na czas.`
    )
  );
  return rows;
}

/** Starsze plany miały ostatni arkusz w dniu matury - nie pokazujemy go. */
export function isExamDayPaper(item: StudyPlan): boolean {
  return (
    !item.is_completed &&
    activityKind(item.activity_type) === 'arkusz' &&
    item.scheduled_date.endsWith('-05-19')
  );
}

/** Dokąd prowadzi krok: panel działu, a bez dostępu - darmowa baza wiedzy. */
export function stepHref(courseId: number, type: string, hasAccess: boolean): string {
  if (hasAccess) return `/kurs/${courseId}`;
  const slug = COURSES.find((c) => c.id === courseId)?.slug;
  if (!slug) return `/kurs/${courseId}`;
  const kind = activityKind(type);
  if (kind === 'video' || kind === 'p1') return `/fizyka/${slug}`;
  if (kind === 'p3' || kind === 'p4') return `/matura-z-fizyki/${slug}`;
  return `/zadania-z-fizyki/${slug}`;
}

// ---------------------------------------------------------------------------
// Synchronizacja z postępem w kursie (user_levels + user_materialy + quizy).
// Kierunek: kurs -> planer (odhaczone w panelu działu = zrobione w planie).
// ---------------------------------------------------------------------------

export type CourseProgress = {
  levels: UserLevel[];
  materialy: UserMaterial[];
  /** działy z ukończonym quizem */
  quizzes: number[];
};

/** Czy krok planu jest już zaliczony w panelu kursu. */
export function isDoneInCourse(
  item: Pick<StudyPlan, 'topic_name' | 'activity_type'>,
  progress: CourseProgress
): boolean {
  const courseId = courseIdForTopic(item.topic_name);
  if (!courseId) return false;
  const kind = activityKind(item.activity_type);
  if (kind === 'video') {
    return progress.materialy.some(
      (m) => m.course_id === courseId && m.poziom === 0
    );
  }
  if (kind === 'p1') {
    const file = activityFile(item.activity_type);
    if (!file) return false;
    return progress.materialy.some(
      (m) => m.course_id === courseId && m.poziom === 1 && m.file === file
    );
  }
  if (kind === 'p2' || kind === 'p3' || kind === 'p4') {
    const poziom = Number(kind[1]);
    return progress.levels.some(
      (l) => l.course_id === courseId && l.poziom === poziom
    );
  }
  if (kind === 'quiz') return progress.quizzes.includes(courseId);
  return false;
}
