// Loadery treści SEO - czytają te same źródła co seo/generate.js.
// Dane statyczne (import JSON) => pełne SSG w Next.js.
import batch1 from '@/seo/content/batch1.json';
import batch2 from '@/seo/content/batch2.json';
import batch3 from '@/seo/content/batch3.json';
import batch4 from '@/seo/content/batch4.json';
import batch5 from '@/seo/content/batch5.json';
import extraProblems from '@/seo/content/extra-problems.json';
import cke from '@/seo/content/cke.json';
import figures from '@/seo/content/figures.json';
import blog from '@/seo/content/blog.json';
// cities.js to CommonJS (module.exports = [...])
import citiesRaw from '@/seo/cities.js';
import { COURSES, type Course } from '@/lib/courses';

export type Formula = { name: string; latex: string; desc: string };
export type Definition = { term: string; def: string };
export type Section = { heading: string; html: string };
export type Faq = { q: string; a: string };
export type Problem = {
  title: string;
  tresc: string;
  steps: string[];
  answer?: string;
};
/** Zadanie z arkusza CKE: treść własnymi słowami, wynik zgodny z kluczem. */
export type CkeProblem = Problem & {
  /** Sesja, np. „maj 2025”. */
  arkusz: string;
  /** Numer zadania w arkuszu, np. „1.2”. */
  nr: string;
  pkt: number;
};
export type Subtopic = {
  slug: string;
  name: string;
  /** Własny H1 strony /zadania-z-fizyki/<dzial>/<podtemat>/ (domyślnie „<name> - zadania z rozwiązaniami”). */
  h1?: string;
  intro?: string;
  /** Ramka „krótka odpowiedź” nad zadaniami (HTML + LaTeX): wzór z oznaczeniami, maks. 4-5 linijek. */
  summary?: Section;
  /** Sekcje z nagłówkiem H2 nad zadaniami (np. tabela wzorów, wykresy). */
  sections?: Section[];
  /** Nagłówek H2 nad listą zadań - używany razem z `sections`. */
  problemsHeading?: string;
  problems?: Problem[];
  /**
   * Blok kursu z ceną (KursCenaBox) wstawiany po zadaniu o tym numerze (1 = po pierwszym).
   * Gdy ustawiony, oferta działu (TopicOffer) przechodzi pod ostatnie zadanie.
   */
  kursAfter?: number;
  /** Dodatkowe zdanie w bloku kursu (np. dane z zamówień). */
  kursNote?: string;
  /** Sekcja pod zadaniami (HTML) - np. linki do teorii i strony maturalnej działu. */
  outro?: Section;
  faq?: Faq[];
  /** Data ostatniej merytorycznej zmiany podstrony (dateModified, sitemap). Domyślnie SEO_CONTENT_UPDATED. */
  updated?: string;
  /** Podpis pod treścią (np. „Autor: Cezary Prusak.”), wyświetlany z datą `updated`. */
  reviewNote?: string;
};
export type MaturaInfo = {
  poziom?: string;
  zakres?: string;
  html?: string;
  typoweZadania?: string[];
  strategia?: string[];
};
export type Topic = {
  slug: string;
  name: string;
  dopelniacz: string;
  /** Własny H1 strony /fizyka/<slug>/ (domyślnie „<name> - teoria, wzory i definicje”). */
  h1?: string;
  /**
   * Jedno wezwanie do działania na stronie /fizyka/<slug>/: chowa bloki sprzedażowe
   * (TopicOffer, MaturaPath, LeadBox, CtaBand, pasek mobilny), a jedynym CTA zostaje
   * link do oferty wpisany w treść sekcji. Domyślnie wyłączone.
   */
  singleCta?: boolean;
  /** Data ostatniej merytorycznej zmiany strony /fizyka/<slug>/ (dateModified, sitemap). Domyślnie SEO_CONTENT_UPDATED. */
  updated?: string;
  /** Notka pod treścią strony /fizyka/<slug>/: kto sprawdził tekst i jak powstał (z datą `updated`). */
  reviewNote?: string;
  metaTeoria?: string;
  metaMatura?: string;
  intro: string;
  /** Własny lead strony /zadania-z-fizyki/<slug>/ (domyślnie `intro`), żeby nie powielać odpowiedzi ze strony teorii. */
  introZadania?: string;
  theory?: Section[];
  formulas?: Formula[];
  definitions?: Definition[];
  maturaInfo?: MaturaInfo;
  /** Zadania z arkuszy CKE na stronę /matura-z-fizyki/<slug>/ (seo/content/cke.json). */
  ckeProblems?: CkeProblem[];
  faqTeoria?: Faq[];
  faqMatura?: Faq[];
  /** FAQ strony /zadania-z-fizyki/<slug>/ (domyślnie `faqTeoria`); pytania definicyjne zostają tylko na stronie teorii. */
  faqZadania?: Faq[];
  subtopics?: Subtopic[];
  related?: string[];
};
export type Post = {
  slug: string;
  title: string;
  metaDesc?: string;
  keywords?: string;
  excerpt: string;
  intro: string;
  sections?: Section[];
  faq?: Faq[];
  relatedTopics?: string[];
  related?: string[];
  date?: string;
  /** Data ostatniej merytorycznej aktualizacji (dateModified, „Zaktualizowano”, sitemap). */
  updated?: string;
};
export type City = {
  slug: string;
  name: string;
  locative: string;
  mieszkancy: string;
  uczelnie?: string[];
  dzielnice?: string[];
  akcent: string;
};

const BASE_TOPICS: Topic[] = [
  ...(batch1 as unknown as Topic[]),
  ...(batch2 as unknown as Topic[]),
  ...(batch3 as unknown as Topic[]),
  ...(batch4 as unknown as Topic[]),
  ...(batch5 as unknown as Topic[]),
];

// Dodatki trzymane w osobnych plikach i dopinane do działów z batch*.json:
// - extra-problems.json: „<dzial>/<podtemat>” -> kolejne zadania na końcu listy,
// - cke.json: „<dzial>” -> zadania z arkuszy CKE,
// - figures.json: „<dzial>” -> rysunki SVG pod sekcją teorii o danym nagłówku.
const EXTRA = extraProblems as unknown as Record<string, Problem[]>;
const CKE = cke as unknown as Record<string, CkeProblem[]>;
const FIGURES = figures as unknown as Record<string, Section[]>;
const ADDONS_UPDATED = '2026-12-23';
const later = (d?: string) => (d && d < ADDONS_UPDATED ? ADDONS_UPDATED : d);

const TOPICS: Topic[] = BASE_TOPICS.map((t) => {
  const figs = FIGURES[t.slug];
  return {
    ...t,
    updated: figs ? later(t.updated) : t.updated,
    ckeProblems: CKE[t.slug],
    theory: figs
      ? t.theory?.map((s) => ({
          ...s,
          html: s.html + figs.filter((f) => f.heading === s.heading).map((f) => f.html).join(''),
        }))
      : t.theory,
    subtopics: t.subtopics?.map((s) => {
      const extra = EXTRA[`${t.slug}/${s.slug}`];
      return extra
        ? { ...s, updated: later(s.updated), problems: [...(s.problems ?? []), ...extra] }
        : s;
    }),
  };
});

const POSTS: Post[] = blog as unknown as Post[];
const CITIES: City[] = citiesRaw as unknown as City[];

export function getTopics(): Topic[] {
  return TOPICS;
}
export function getTopic(slug: string): Topic | undefined {
  return TOPICS.find((t) => t.slug === slug);
}
export function topicsBySlug(): Record<string, Topic> {
  return Object.fromEntries(TOPICS.map((t) => [t.slug, t]));
}

export function getPosts(): Post[] {
  return POSTS;
}
export function getPost(slug: string): Post | undefined {
  return POSTS.find((p) => p.slug === slug);
}
export function postsBySlug(): Record<string, Post> {
  return Object.fromEntries(POSTS.map((p) => [p.slug, p]));
}

export function getCities(): City[] {
  return CITIES;
}
export function getCity(slug: string): City | undefined {
  return CITIES.find((c) => c.slug === slug);
}

// --- Temat bazy wiedzy -> dział kursu (do CTA „ten dział w kursie”) ---
// 16 slugów pokrywa się z CANONICAL w lib/courses.ts; 4 tematy SEO nie mają
// własnego działu i wskazują na dział, w którym są omawiane.
const TOPIC_COURSE_ALIAS: Record<string, string> = {
  'ped-i-zasada-zachowania': 'dynamika',
  'gazy-przemiany': 'termodynamika',
  'optyka-geometryczna': 'optyka-falowa',
  'teoria-wzglednosci': 'fizyka-jadrowa',
};
export function courseForTopic(slug: string): Course | undefined {
  const target = TOPIC_COURSE_ALIAS[slug] ?? slug;
  return COURSES.find((c) => c.slug === target);
}

/** Czysty tekst do JSON-LD (usuwa tagi HTML i delimitery math). */
export function plain(s: string | undefined | null): string {
  return String(s ?? '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\$\$/g, ' ')
    .replace(/\\[()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// --- Daty do JSON-LD Article i sitemapy ---
export const SEO_PUBLISHED = '2025-09-01';
/** Ostatnia realna aktualizacja treści bazy wiedzy (batch*.json). Podbijać
 *  ręcznie przy edycji treści - NIE `new Date()`, bo każdy deploy zawyżałby
 *  dateModified/lastmod wszystkich stron i Google przestałby ufać datom. */
export const SEO_CONTENT_UPDATED = '2026-12-23';
/** Ostatnia zmiana stron marketingowych (oferta, cennik, layout). */
export const SITE_UPDATED = '2026-11-03';
export function seoModified(): string {
  return process.env.SEO_DATE || SEO_CONTENT_UPDATED;
}

/** Meta description: ucina na granicy słowa (nie w połowie wyrazu) i dokleja „…”. */
export function clipDesc(text: string, max = 158): string {
  const t = plain(text);
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  const at = cut.lastIndexOf(' ');
  return (at > max * 0.6 ? cut.slice(0, at) : cut).replace(/[,;:.\s]+$/, '') + '…';
}

// --- Tytuły SERP ---
// Layout dokleja „ | Fizyka Statkiem” (17 znaków). Google ucina tytuły ok.
// 60 znaków, więc przy dłuższych bazach oddajemy tytuł bez sufiksu marki
// (absolute) zamiast pozwolić, by ucięta została fraza kluczowa.
const BRAND_SUFFIX_LEN = ' | Fizyka Statkiem'.length;
const TITLE_MAX = 62;
export function seoTitle(base: string): string | { absolute: string } {
  const b = base.trim();
  return b.length + BRAND_SUFFIX_LEN > TITLE_MAX ? { absolute: b } : b;
}
