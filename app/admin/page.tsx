'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '@/components/auth/AuthProvider';
import { Container } from '@/components/ui/Container';
import { Button } from '@/components/ui/Button';
import { COURSES } from '@/lib/courses';
import { cn } from '@/lib/cn';
import { PushSettings, isStandaloneApp } from '@/components/admin/PushSettings';
import { StudentProgress } from '@/components/admin/StudentProgress';
import { Campaigns } from '@/components/admin/Campaigns';
import { Feedback } from '@/components/admin/Feedback';
import { Inbox } from '@/components/admin/Inbox';
import { postAdmin } from '@/components/admin/adminApi';

type AdminUser = {
  id: string;
  email: string;
  full_name: string | null;
  is_admin: boolean;
  courses: number;
  created_at: string | null;
};
type UsersResponse = {
  users: AdminUser[];
  summary: { total: number; paying: number };
  generatedAt: string;
};

// Jeden zakup: Kurs Pełny = 16 wierszy enrollments sklejonych w jedną pozycję.
type Purchase = {
  user_id: string;
  email: string | null;
  courses: number[];
  kind: 'full' | 'single' | 'multi';
  enrolled_at: string | null;
  amount: number | null;
  currency: string | null;
};
type LeadRow = {
  email: string;
  source: string;
  consent_marketing: boolean;
  status: string;
  seq_day_sent: number;
  created_at: string | null;
};
type LeadsData = {
  total: number;
  withConsent: number;
  last30d: number;
  unsubscribed: number;
  totalDays: number;
  totalSent: number;
  completed: number;
  byStage: number[];
  list: LeadRow[];
};
type FunnelCounts = {
  created: number;
  paid: number;
  pending: number;
  open: number;
  expired: number;
  conversion: number | null;
  abandonRate: number | null;
};
type AbandonedRow = {
  created_at: string;
  course_id: number;
  amount: number | null;
  currency: string;
  email: string | null;
  guest: boolean;
  boughtLater: boolean;
};
type CheckoutData = {
  last30d: FunnelCounts;
  last7d: FunnelCounts;
  abandonedWithEmail: number;
  abandonedRecovered: number;
  byCourse: { course_id: number; created: number; paid: number; expired: number; conversion: number | null }[];
  recentAbandoned: AbandonedRow[];
};
type Stats = {
  checkout?: CheckoutData | { error: string } | null;
  enrollments: {
    total: number;
    last30d: number;
    last7d: number;
    byCourse: { course_id: number; count: number }[];
    purchases: { total: number; last30d: number; last7d: number };
    recent: Purchase[];
    recentNote: string | null;
  };
  leads: LeadsData | { error: string } | null;
  revenue:
    | { currency: string; totalNet: number; last30dNet: number; last30dCount: number }
    | { error: string }
    | null;
  generatedAt: string;
};

const COURSE_NAME = new Map<number, string>([
  ...COURSES.map((c) => [c.id, c.title] as [number, string]),
  [17, 'Wszystkie materiały (pełny dostęp)'],
  [19, 'VIP 1:1'],
]);

function fmtPct(v: number | null): string {
  return v === null ? '—' : `${String(v).replace('.', ',')}%`;
}

function courseName(id: number): string {
  return COURSE_NAME.get(id) ?? `Dział #${id}`;
}

function purchaseName(p: Purchase): string {
  if (p.kind === 'full') return 'Kurs Pełny';
  if (p.kind === 'single') return courseName(p.courses[0]);
  return `${p.courses.length} ${plural(p.courses.length, 'dział', 'działy', 'działów')}: ${p.courses
    .map(courseName)
    .join(', ')}`;
}

const SOURCE_LABEL: Record<string, string> = {
  planer_squeeze: 'Planer',
  exit_intent: 'Exit-popup',
  baza_wiedzy: 'Baza wiedzy',
  konto: 'Konto (wypis)',
};

// Filtr listy kont: wszyscy / z wykupionym kursem / leady (konto bez kursu).
type UserKind = 'all' | 'paid' | 'lead';
const USER_KIND: { id: UserKind; label: string }[] = [
  { id: 'all', label: 'Wszyscy' },
  { id: 'paid', label: 'Z kursem' },
  { id: 'lead', label: 'Leady' },
];

// Ile wierszy list pokazujemy na start (mobile = karty, więc nie zalewamy ekranu).
const PAGE = 30;

function plural(n: number, one: string, few: string, many: string): string {
  const m10 = n % 10;
  const m100 = n % 100;
  if (n === 1) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}

function fmtPln(v: number, currency = 'PLN'): string {
  try {
    return new Intl.NumberFormat('pl-PL', {
      style: 'currency',
      currency,
      maximumFractionDigits: 0,
    }).format(v);
  } catch {
    return `${v} ${currency}`;
  }
}

function fmtDate(iso: string | null): string {
  if (!iso) return '—';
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

function fmtDay(iso: string | null): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleDateString('pl-PL', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  } catch {
    return iso;
  }
}

// ── Ikony (inline SVG, bez zależności) ───────────────────────────────────────
type IconName =
  | 'overview'
  | 'sales'
  | 'students'
  | 'mail'
  | 'refresh'
  | 'wallet'
  | 'check'
  | 'send'
  | 'search'
  | 'bell'
  | 'star'
  | 'inbox';
function Icon({ name, className = 'h-5 w-5' }: { name: IconName; className?: string }) {
  const p: Record<IconName, React.ReactNode> = {
    overview: (
      <>
        <rect x="3" y="3" width="7" height="7" rx="1.5" />
        <rect x="14" y="3" width="7" height="7" rx="1.5" />
        <rect x="14" y="14" width="7" height="7" rx="1.5" />
        <rect x="3" y="14" width="7" height="7" rx="1.5" />
      </>
    ),
    sales: (
      <>
        <path d="M3 3v18h18" />
        <path d="M7 15l4-4 3 3 5-6" />
      </>
    ),
    students: (
      <>
        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
        <path d="M16 3.13a4 4 0 0 1 0 7.75" />
      </>
    ),
    mail: (
      <>
        <rect x="2" y="4" width="20" height="16" rx="2" />
        <path d="m22 7-10 6L2 7" />
      </>
    ),
    refresh: (
      <>
        <path d="M21 12a9 9 0 1 1-3-6.7L21 8" />
        <path d="M21 3v5h-5" />
      </>
    ),
    wallet: (
      <>
        <path d="M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
        <path d="M16 12h.01" />
      </>
    ),
    check: (
      <>
        <path d="M20 6 9 17l-5-5" />
      </>
    ),
    send: (
      <>
        <path d="M22 2 11 13" />
        <path d="M22 2 15 22l-4-9-9-4z" />
      </>
    ),
    search: (
      <>
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-3.5-3.5" />
      </>
    ),
    bell: (
      <>
        <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
        <path d="M13.7 21a2 2 0 0 1-3.4 0" />
      </>
    ),
    star: (
      <>
        <path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 2.9 1.1-6.2L3 9.6l6.2-.9z" />
      </>
    ),
    inbox: (
      <>
        <path d="M22 12h-6l-2 3h-4l-2-3H2" />
        <path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" />
      </>
    ),
  };
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {p[name]}
    </svg>
  );
}

type Tone = 'brand' | 'green' | 'amber' | 'sky' | 'slate';
const TONES: Record<Tone, string> = {
  brand: 'bg-brand-50 text-brand-600',
  green: 'bg-emerald-50 text-emerald-600',
  amber: 'bg-amber-50 text-amber-600',
  sky: 'bg-sky-50 text-sky-600',
  slate: 'bg-slate-100 text-slate-600',
};

// Kafelek statystyki: na telefonie 2 w rzędzie (ciasny, ale czytelny),
// od sm normalne rozmiary.
function StatTile({
  label,
  value,
  hint,
  icon,
  tone = 'brand',
}: {
  label: string;
  value: string;
  hint?: string;
  icon: IconName;
  tone?: Tone;
}) {
  return (
    <div className="min-w-0 rounded-2xl border border-line bg-white p-3.5 shadow-card sm:p-5">
      <div className="flex items-start justify-between gap-2">
        <p className="min-w-0 text-[0.65rem] font-bold uppercase leading-tight tracking-wider text-muted sm:text-xs">
          {label}
        </p>
        <span
          className={cn(
            'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg sm:h-9 sm:w-9 sm:rounded-xl',
            TONES[tone]
          )}
        >
          <Icon name={icon} className="h-4 w-4 sm:h-[18px] sm:w-[18px]" />
        </span>
      </div>
      <p className="mt-2 truncate text-xl font-extrabold tracking-tight text-ink sm:mt-3 sm:text-3xl">
        {value}
      </p>
      {hint && (
        <p className="mt-0.5 truncate text-xs text-muted sm:mt-1 sm:text-sm">{hint}</p>
      )}
    </div>
  );
}

function SectionCard({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('rounded-2xl border border-line bg-white shadow-card', className)}>
      {children}
    </div>
  );
}

function SearchInput({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
}) {
  return (
    <label className="relative block w-full sm:max-w-xs">
      <Icon
        name="search"
        className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
      />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded-full border border-line bg-white py-2.5 pl-10 pr-4 text-sm text-ink shadow-soft focus:border-brand-400 focus:outline-none"
      />
    </label>
  );
}

function ShowMore({
  shown,
  total,
  onMore,
}: {
  shown: number;
  total: number;
  onMore: () => void;
}) {
  if (total <= shown) return null;
  return (
    <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-3 text-xs text-muted sm:px-5">
      <span>
        Pokazano {shown} z {total}
      </span>
      <button
        onClick={onMore}
        className="rounded-full bg-cloud px-3.5 py-1.5 text-xs font-semibold text-brand-700 transition hover:bg-brand-50"
      >
        Pokaż więcej
      </button>
    </div>
  );
}

// Pasek postępu sekwencji: X/total wysłanych maili.
function SequenceProgress({ sent, total }: { sent: number; total: number }) {
  return (
    <div className="flex items-center gap-2">
      <div className="flex gap-1">
        {Array.from({ length: total }).map((_, i) => (
          <span
            key={i}
            className={cn('h-1.5 w-4 rounded-full sm:w-5', i < sent ? 'bg-brand-500' : 'bg-line')}
          />
        ))}
      </div>
      <span className="text-xs font-semibold text-ink">
        {sent}/{total}
      </span>
    </div>
  );
}

function LeadStatus({ lead, totalDays }: { lead: LeadRow; totalDays: number }) {
  const unsub = lead.status === 'unsubscribed';
  if (unsub)
    return (
      <span className="rounded-full bg-red-50 px-2 py-0.5 text-[0.7rem] font-bold text-red-600">
        wypisany
      </span>
    );
  if (lead.consent_marketing && lead.seq_day_sent >= totalDays)
    return (
      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[0.7rem] font-bold text-emerald-600">
        ukończona
      </span>
    );
  if (lead.consent_marketing)
    return (
      <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[0.7rem] font-bold text-brand-600">
        w trakcie
      </span>
    );
  return (
    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[0.7rem] font-bold text-slate-500">
      tylko planer
    </span>
  );
}

function SourceChip({ source }: { source: string }) {
  return (
    <span className="whitespace-nowrap rounded-full bg-slate-100 px-2 py-0.5 text-[0.7rem] font-semibold text-slate-600">
      {SOURCE_LABEL[source] || source}
    </span>
  );
}

const NAV: { id: string; label: string; short: string; icon: IconName }[] = [
  { id: 'przeglad', label: 'Przegląd', short: 'Przegląd', icon: 'overview' },
  { id: 'sprzedaz', label: 'Sprzedaż', short: 'Sprzedaż', icon: 'sales' },
  { id: 'koszyk', label: 'Koszyk (Stripe)', short: 'Koszyk', icon: 'wallet' },
  { id: 'kursanci', label: 'Kursanci', short: 'Kursanci', icon: 'students' },
  { id: 'mailing', label: 'Sekwencja mailowa', short: 'Mailing', icon: 'mail' },
  { id: 'kampanie', label: 'Kampanie', short: 'Kampanie', icon: 'send' },
  { id: 'oceny', label: 'Oceny kursu', short: 'Oceny', icon: 'star' },
  { id: 'poczta', label: 'Poczta', short: 'Poczta', icon: 'inbox' },
  { id: 'powiadomienia', label: 'Powiadomienia', short: 'Push', icon: 'bell' },
];

// Auto-odświeżanie danych, gdy panel jest widoczny (PWA nie ma paska adresu).
const REFRESH_MS = 60 * 1000;

// Odstęp kotwic: na mobile pod nagłówkiem strony (4rem) + przyklejonym paskiem
// zakładek (~3.5rem); na desktopie sidebar nie zasłania treści.
const SECTION = 'scroll-mt-[8rem] lg:scroll-mt-6';

export default function AdminPage() {
  const { user, loading, isAdmin, accessLoading } = useAuth();
  const [stats, setStats] = useState<Stats | null>(null);
  const [usersData, setUsersData] = useState<UsersResponse | null>(null);
  const [q, setQ] = useState('');
  const [userKind, setUserKind] = useState<UserKind>('all');
  const [leadQ, setLeadQ] = useState('');
  const [active, setActive] = useState('przeglad');
  const [error, setError] = useState<string | null>(null);
  const [fetching, setFetching] = useState(false);
  const [usersShown, setUsersShown] = useState(PAGE);
  const [leadsShown, setLeadsShown] = useState(PAGE);
  const [selectedUser, setSelectedUser] = useState<string | null>(null);

  const load = useCallback(async () => {
    setFetching(true);
    setError(null);
    const [s, u] = await Promise.allSettled([
      postAdmin<Stats>('/.netlify/functions/admin-stats'),
      postAdmin<UsersResponse>('/.netlify/functions/admin-users'),
    ]);
    if (s.status === 'fulfilled') setStats(s.value);
    if (u.status === 'fulfilled') setUsersData(u.value);
    if (s.status === 'rejected' && u.status === 'rejected') {
      setError(
        s.reason instanceof Error ? s.reason.message : 'Nie udało się wczytać danych.'
      );
    }
    setFetching(false);
  }, []);

  useEffect(() => {
    if (user && isAdmin) load();
  }, [user, isAdmin, load]);

  // Panel jako aplikacja na telefonie: dane odświeżają się same po powrocie na
  // pierwszy plan (powrót z tła, przełączenie karty) i co minutę, gdy panel
  // jest widoczny. Ręcznie: przycisk „Odśwież” w pasku / sidebarze.
  const fetchingRef = useRef(false);
  fetchingRef.current = fetching;
  const [standalone, setStandalone] = useState(false);
  useEffect(() => {
    if (!user || !isAdmin) return;
    setStandalone(isStandaloneApp());
    let last = Date.now();
    const refresh = () => {
      if (document.visibilityState !== 'visible' || fetchingRef.current) return;
      // Nie dublujemy odświeżeń, gdy focus/visibility/pageshow strzelą razem.
      if (Date.now() - last < 5000) return;
      last = Date.now();
      load();
    };
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    window.addEventListener('pageshow', refresh);
    const id = window.setInterval(refresh, REFRESH_MS);
    return () => {
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('pageshow', refresh);
      window.clearInterval(id);
    };
  }, [user, isAdmin, load]);

  const ready = !!user && isAdmin && !loading && !accessLoading;

  // Aktywna zakładka podąża za przewijaniem (mobile: pasek, desktop: sidebar).
  useEffect(() => {
    if (!ready || typeof IntersectionObserver === 'undefined') return;
    const els = NAV.map((n) => document.getElementById(n.id)).filter(
      (el): el is HTMLElement => !!el
    );
    if (!els.length) return;
    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActive(visible[0].target.id);
      },
      { rootMargin: '-35% 0px -55% 0px', threshold: 0 }
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [ready, stats, usersData]);

  const filteredUsers = (usersData?.users ?? []).filter((u) => {
    if (userKind === 'paid' && u.courses === 0) return false;
    if (userKind === 'lead' && u.courses > 0) return false;
    if (!q.trim()) return true;
    const needle = q.trim().toLowerCase();
    return (
      u.email.toLowerCase().includes(needle) ||
      (u.full_name ?? '').toLowerCase().includes(needle)
    );
  });

  const gate = loading || accessLoading;
  const revenue = stats?.revenue;
  const hasRevenue = revenue && !('error' in revenue);
  const leads = stats?.leads;
  const hasLeads = leads && !('error' in leads);
  const leadsData = hasLeads ? (leads as LeadsData) : null;
  const checkoutRaw = stats?.checkout;
  const checkout = checkoutRaw && !('error' in checkoutRaw) ? (checkoutRaw as CheckoutData) : null;

  const filteredLeads = (leadsData?.list ?? []).filter((l) => {
    if (!leadQ.trim()) return true;
    return l.email.toLowerCase().includes(leadQ.trim().toLowerCase());
  });

  const visibleUsers = filteredUsers.slice(0, usersShown);
  const visibleLeads = filteredLeads.slice(0, leadsShown);

  // Lejek: ilu leadów otrzymało co najmniej mail dnia N (kumulatywnie).
  const funnel =
    leadsData?.byStage && leadsData.byStage.length
      ? Array.from({ length: leadsData.totalDays }).map((_, i) => {
          const day = i + 1;
          const reached = leadsData.byStage.slice(day).reduce((a, b) => a + b, 0);
          return { day, reached };
        })
      : [];
  const funnelMax = funnel.reduce((m, f) => Math.max(m, f.reached), 0) || 1;

  // --- Bramki dostępu (bez sidebara) ---
  if (gate) {
    return (
      <section className="min-h-[60vh] bg-cloud py-16">
        <Container size="wide">
          <p className="text-muted">Ładowanie…</p>
        </Container>
      </section>
    );
  }
  if (!user) {
    return (
      <section className="min-h-[60vh] bg-cloud py-16">
        <Container size="narrow">
          <div className="rounded-2xl border border-line bg-white p-6 text-center shadow-card sm:p-8">
            <p className="text-lg font-bold text-ink">Musisz być zalogowany</p>
            <div className="mt-4 flex justify-center">
              <Button href="/login" variant="gradient">
                Zaloguj się
              </Button>
            </div>
          </div>
        </Container>
      </section>
    );
  }
  if (!isAdmin) {
    return (
      <section className="min-h-[60vh] bg-cloud py-16">
        <Container size="narrow">
          <div className="rounded-2xl border border-line bg-white p-6 text-center shadow-card sm:p-8">
            <p className="text-lg font-bold text-ink">Brak dostępu</p>
            <p className="mt-1 text-muted">
              Ta strona jest dostępna tylko dla administratorów.
            </p>
          </div>
        </Container>
      </section>
    );
  }

  const refreshButton = (
    <button
      onClick={load}
      disabled={fetching}
      className="flex items-center justify-center gap-2 rounded-xl border border-line bg-white px-3 py-2 text-sm font-semibold text-ink transition hover:bg-cloud disabled:opacity-60"
      aria-label="Odśwież dane"
    >
      <Icon name="refresh" className={cn('h-4 w-4', fetching && 'animate-spin')} />
      <span className="hidden sm:inline">{fetching ? 'Odświeżanie…' : 'Odśwież'}</span>
    </button>
  );

  return (
    <section className="min-h-screen bg-cloud pb-10 lg:py-10">
      {/* ── Pasek mobile/tablet: tytuł + odśwież + zakładki (przyklejony) ── */}
      <div className="sticky top-16 z-30 border-b border-line bg-cloud/90 backdrop-blur-lg lg:hidden">
        <Container size="wide" className="flex items-center justify-between gap-3 pt-3">
          <div className="flex min-w-0 items-center gap-2">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-500 text-white">
              <Icon name="overview" className="h-4 w-4" />
            </span>
            <div className="min-w-0 leading-tight">
              <p className="truncate text-sm font-extrabold text-ink">Panel admina</p>
              {stats && (
                <p className="truncate text-[0.65rem] text-muted">
                  Aktualne na {fmtDate(stats.generatedAt)}
                </p>
              )}
            </div>
          </div>
          {refreshButton}
        </Container>
        <nav
          className="-mb-px flex gap-1 overflow-x-auto px-5 pb-2 pt-2 [scrollbar-width:none] sm:px-8 [&::-webkit-scrollbar]:hidden"
          aria-label="Sekcje panelu"
        >
          {NAV.map((n) => (
            <a
              key={n.id}
              href={`#${n.id}`}
              onClick={() => setActive(n.id)}
              className={cn(
                'flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-semibold transition',
                active === n.id
                  ? 'bg-brand-500 text-white shadow-soft'
                  : 'bg-white text-slate ring-1 ring-line hover:text-ink'
              )}
            >
              <Icon name={n.icon} className="h-4 w-4" />
              {n.short}
            </a>
          ))}
        </nav>
      </div>

      <Container size="wide" className="pt-5 lg:pt-0">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
          {/* ── Sidebar (desktop) ── */}
          <aside className="hidden lg:sticky lg:top-6 lg:block lg:self-start">
            <div className="rounded-2xl border border-line bg-white p-4 shadow-card">
              <div className="mb-4 flex items-center gap-2 px-1">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-500 text-white">
                  <Icon name="overview" className="h-[18px] w-[18px]" />
                </span>
                <div className="leading-tight">
                  <p className="text-sm font-extrabold text-ink">Panel admina</p>
                  <p className="text-[0.7rem] text-muted">FizykaStatkiem</p>
                </div>
              </div>

              <nav className="flex flex-col gap-1">
                {NAV.map((n) => (
                  <a
                    key={n.id}
                    href={`#${n.id}`}
                    onClick={() => setActive(n.id)}
                    className={cn(
                      'flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold transition',
                      active === n.id
                        ? 'bg-brand-50 text-brand-700'
                        : 'text-muted hover:bg-cloud hover:text-ink'
                    )}
                  >
                    <Icon name={n.icon} className="h-[18px] w-[18px]" />
                    {n.label}
                  </a>
                ))}
              </nav>

              <div className="mt-4 border-t border-line pt-4">
                <div className="[&>button]:w-full">{refreshButton}</div>
                {stats && (
                  <p className="mt-2 px-1 text-[0.7rem] text-muted">
                    Aktualne na {fmtDate(stats.generatedAt)}
                  </p>
                )}
              </div>
            </div>
          </aside>

          {/* ── Main ── */}
          <div className="min-w-0 space-y-10 lg:space-y-12">
            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                {error}
              </div>
            )}

            {/* Przegląd */}
            <div id="przeglad" className={SECTION}>
              <h1 className="text-2xl font-extrabold tracking-tight text-ink">Przegląd</h1>
              <p className="mt-1 text-sm text-muted">
                Sprzedaż, dostępy i mailing w jednym miejscu.
              </p>
              <div className="mt-4 grid grid-cols-2 gap-3 sm:mt-5 sm:gap-4 xl:grid-cols-4">
                <StatTile
                  icon="wallet"
                  tone="green"
                  label="Przychód (30 dni)"
                  value={hasRevenue ? fmtPln(revenue.last30dNet, revenue.currency) : '—'}
                  hint={
                    hasRevenue
                      ? `${revenue.last30dCount} transakcji`
                      : revenue && 'error' in revenue
                        ? 'Stripe niedostępny'
                        : undefined
                  }
                />
                <StatTile
                  icon="sales"
                  tone="brand"
                  label="Przychód (całość)"
                  value={hasRevenue ? fmtPln(revenue.totalNet, revenue.currency) : '—'}
                  hint="Netto po zwrotach"
                />
                <StatTile
                  icon="check"
                  tone="sky"
                  label="Zakupy (30 dni)"
                  value={stats ? String(stats.enrollments.purchases.last30d) : '—'}
                  hint={stats ? `7 dni: ${stats.enrollments.purchases.last7d}` : undefined}
                />
                <StatTile
                  icon="mail"
                  tone="amber"
                  label="Leady ze zgodą"
                  value={leadsData ? String(leadsData.withConsent) : '—'}
                  hint={leadsData ? `${leadsData.totalSent} maili wysłanych` : undefined}
                />
              </div>
            </div>

            {/* Sprzedaż */}
            <div id="sprzedaz" className={SECTION}>
              <h2 className="text-xl font-extrabold tracking-tight text-ink">Sprzedaż</h2>
              <div className="mt-4 grid gap-4 sm:mt-5 sm:gap-6 lg:grid-cols-2">
                <SectionCard className="p-4 sm:p-6">
                  <h3 className="mb-3 text-base font-bold text-ink sm:mb-4">Dostępy wg działu</h3>
                  {stats && stats.enrollments.byCourse.length > 0 ? (
                    <ul className="divide-y divide-line">
                      {stats.enrollments.byCourse.map((b) => (
                        <li
                          key={b.course_id}
                          className="flex items-center justify-between gap-3 py-2.5 text-sm"
                        >
                          <span className="min-w-0 truncate text-ink">{courseName(b.course_id)}</span>
                          <span className="shrink-0 font-bold text-brand-600">{b.count}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-muted">Brak danych.</p>
                  )}
                </SectionCard>

                <SectionCard className="p-4 sm:p-6">
                  <h3 className="mb-3 text-base font-bold text-ink sm:mb-4">Ostatnie zakupy</h3>
                  {stats && stats.enrollments.recent.length > 0 ? (
                    <ul className="divide-y divide-line">
                      {stats.enrollments.recent.map((p, i) => (
                        <li
                          key={`${p.user_id}-${p.enrolled_at}-${i}`}
                          onClick={() => setSelectedUser(p.user_id)}
                          className="flex cursor-pointer items-center justify-between gap-3 py-2.5 text-sm transition hover:bg-cloud/60"
                          title="Pokaż postęp kursanta"
                        >
                          <div className="min-w-0">
                            <p className="flex min-w-0 items-center gap-2">
                              <span
                                className={cn(
                                  'truncate',
                                  p.kind === 'full' ? 'font-bold text-brand-700' : 'text-ink'
                                )}
                              >
                                {purchaseName(p)}
                              </span>
                              {p.kind === 'full' && (
                                <span className="shrink-0 rounded-full bg-brand-50 px-2 py-0.5 text-[0.65rem] font-bold text-brand-600">
                                  16 działów
                                </span>
                              )}
                            </p>
                            <p className="truncate text-xs text-muted">
                              {p.email ?? 'konto bez e-maila'}
                              <span aria-hidden> · </span>
                              {fmtDate(p.enrolled_at)}
                            </p>
                          </div>
                          <span
                            className={cn(
                              'shrink-0 text-sm font-bold',
                              p.amount !== null ? 'text-emerald-600' : 'text-muted'
                            )}
                            title={p.amount === null ? 'Brak pasującej płatności w Stripe' : undefined}
                          >
                            {p.amount !== null ? fmtPln(p.amount, p.currency ?? 'PLN') : '—'}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-muted">Brak danych.</p>
                  )}
                  {stats?.enrollments.recentNote && (
                    <p className="mt-2 text-xs text-muted">{stats.enrollments.recentNote}</p>
                  )}
                </SectionCard>
              </div>
            </div>

            {/* Koszyk: sesje Stripe Checkout -> ile kończy się płatnością */}
            <div id="koszyk" className={SECTION}>
              <h2 className="text-xl font-extrabold tracking-tight text-ink">Koszyk (Stripe)</h2>
              <p className="mt-1 text-sm text-muted">
                Sesja = ktoś kliknął „Kup” i trafił na stronę płatności. Nieopłacona wygasa po
                24h i liczy się jako porzucona. Konwersja liczona tylko z sesji rozstrzygniętych.
              </p>
              {checkoutRaw && 'error' in checkoutRaw && (
                <p className="mt-3 text-sm text-red-600">{checkoutRaw.error}</p>
              )}
              <div className="mt-4 grid grid-cols-2 gap-3 sm:mt-5 sm:gap-4 xl:grid-cols-4">
                <StatTile
                  icon="sales"
                  tone="slate"
                  label="Sesje (30 dni)"
                  value={checkout ? String(checkout.last30d.created) : '—'}
                  hint={checkout ? `7 dni: ${checkout.last7d.created}` : undefined}
                />
                <StatTile
                  icon="check"
                  tone="green"
                  label="Opłacone (30 dni)"
                  value={checkout ? String(checkout.last30d.paid) : '—'}
                  hint={
                    checkout
                      ? `7 dni: ${checkout.last7d.paid}` +
                        (checkout.last30d.pending ? ` · w toku: ${checkout.last30d.pending}` : '')
                      : undefined
                  }
                />
                <StatTile
                  icon="wallet"
                  tone="amber"
                  label="Porzucone (30 dni)"
                  value={checkout ? String(checkout.last30d.expired) : '—'}
                  hint={
                    checkout
                      ? `${fmtPct(checkout.last30d.abandonRate)} · otwarte: ${checkout.last30d.open}`
                      : undefined
                  }
                />
                <StatTile
                  icon="overview"
                  tone="brand"
                  label="Konwersja (30 dni)"
                  value={checkout ? fmtPct(checkout.last30d.conversion) : '—'}
                  hint={checkout ? `7 dni: ${fmtPct(checkout.last7d.conversion)}` : undefined}
                />
              </div>

              {checkout && (
                <div className="mt-4 grid gap-4 sm:mt-5 sm:gap-6 lg:grid-cols-2">
                  <SectionCard className="p-4 sm:p-6">
                    <h3 className="mb-3 text-base font-bold text-ink sm:mb-4">
                      Wg produktu (30 dni)
                    </h3>
                    {checkout.byCourse.length > 0 ? (
                      <ul className="divide-y divide-line">
                        {checkout.byCourse.map((b) => (
                          <li
                            key={b.course_id}
                            className="flex items-center justify-between gap-3 py-2.5 text-sm"
                          >
                            <span className="min-w-0 truncate text-ink">
                              {b.course_id ? courseName(b.course_id) : 'Inne / bez kursu'}
                            </span>
                            <span className="shrink-0 text-muted">
                              <span className="font-bold text-emerald-600">{b.paid}</span>
                              {' / '}
                              {b.created}
                              <span className="ml-2 font-bold text-brand-600">
                                {fmtPct(b.conversion)}
                              </span>
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-muted">Brak sesji w tym okresie.</p>
                    )}
                    <p className="mt-2 text-xs text-muted">opłacone / wszystkie sesje · konwersja</p>
                  </SectionCard>

                  <SectionCard className="p-4 sm:p-6">
                    <h3 className="mb-1 text-base font-bold text-ink">Ostatnie porzucone</h3>
                    <p className="mb-3 text-xs text-muted sm:mb-4">
                      Z e-mailem: {checkout.abandonedWithEmail} z {checkout.last30d.expired} · kupiło
                      później: {checkout.abandonedRecovered}
                    </p>
                    {checkout.recentAbandoned.length > 0 ? (
                      <ul className="divide-y divide-line">
                        {checkout.recentAbandoned.map((a, i) => (
                          <li
                            key={`${a.created_at}-${i}`}
                            className="flex items-center justify-between gap-3 py-2.5 text-sm"
                          >
                            <div className="min-w-0">
                              <p className="flex min-w-0 items-center gap-2">
                                <span className="truncate text-ink">
                                  {a.course_id ? courseName(a.course_id) : 'Inne'}
                                </span>
                                {a.boughtLater && (
                                  <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-[0.65rem] font-bold text-emerald-600">
                                    kupił później
                                  </span>
                                )}
                              </p>
                              <p className="truncate text-xs text-muted">
                                {a.email ?? (a.guest ? 'gość bez e-maila' : 'bez e-maila')}
                                <span aria-hidden> · </span>
                                {fmtDate(a.created_at)}
                              </p>
                            </div>
                            <span className="shrink-0 text-sm font-bold text-muted">
                              {a.amount !== null ? fmtPln(a.amount, a.currency) : '—'}
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-muted">Brak porzuconych sesji.</p>
                    )}
                  </SectionCard>
                </div>
              )}
            </div>

            {/* Kursanci */}
            <div id="kursanci" className={SECTION}>
              <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <h2 className="text-xl font-extrabold tracking-tight text-ink">
                  Kursanci
                  {usersData && (
                    <span className="ml-2 text-sm font-semibold text-muted">
                      {usersData.summary.total} kont · {usersData.summary.paying} z kursem ·{' '}
                      {usersData.summary.total - usersData.summary.paying} leadów
                    </span>
                  )}
                </h2>
                <SearchInput
                  value={q}
                  onChange={(v) => {
                    setQ(v);
                    setUsersShown(PAGE);
                  }}
                  placeholder="Szukaj: e-mail lub imię"
                />
              </div>
              <div
                className="mb-4 inline-flex rounded-full border border-line bg-white p-1 shadow-soft"
                role="tablist"
                aria-label="Filtr kont"
              >
                {USER_KIND.map((k) => {
                  const n =
                    k.id === 'all'
                      ? usersData?.summary.total
                      : k.id === 'paid'
                        ? usersData?.summary.paying
                        : usersData
                          ? usersData.summary.total - usersData.summary.paying
                          : undefined;
                  return (
                    <button
                      key={k.id}
                      type="button"
                      role="tab"
                      aria-selected={userKind === k.id}
                      onClick={() => {
                        setUserKind(k.id);
                        setUsersShown(PAGE);
                      }}
                      className={cn(
                        'rounded-full px-3.5 py-1.5 text-xs font-semibold transition',
                        userKind === k.id
                          ? 'bg-brand-500 text-white'
                          : 'text-slate hover:bg-brand-50 hover:text-brand-700'
                      )}
                    >
                      {k.label}
                      {n !== undefined && (
                        <span className={cn('ml-1.5', userKind === k.id ? 'text-white/80' : 'text-muted')}>
                          {n}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <SectionCard className="overflow-hidden">
                {/* Mobile: karty */}
                <ul className="divide-y divide-line lg:hidden">
                  {visibleUsers.length > 0 ? (
                    visibleUsers.map((u) => (
                      <li
                        key={u.id}
                        onClick={() => setSelectedUser(u.id)}
                        className="flex cursor-pointer items-start gap-3 px-4 py-3.5 transition hover:bg-cloud/60"
                        title="Pokaż postęp"
                      >
                        <span
                          className={cn(
                            'flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold',
                            u.courses > 0 ? 'bg-brand-50 text-brand-700' : 'bg-cloud text-muted'
                          )}
                        >
                          {(u.full_name || u.email).slice(0, 1).toUpperCase()}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-ink">
                            <span className="break-all">{u.email}</span>
                            {u.is_admin && (
                              <span className="ml-2 inline-block whitespace-nowrap rounded-full bg-brand-50 px-2 py-0.5 align-middle text-[0.65rem] font-bold text-brand-600">
                                admin
                              </span>
                            )}
                          </p>
                          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted">
                            <span>{u.full_name || 'bez imienia'}</span>
                            <span aria-hidden>·</span>
                            <span>{fmtDay(u.created_at)}</span>
                          </p>
                        </div>
                        <span
                          className={cn(
                            'shrink-0 rounded-full px-2.5 py-1 text-xs font-bold',
                            u.courses > 0
                              ? 'bg-brand-50 text-brand-700'
                              : 'bg-cloud text-muted'
                          )}
                          title="Odblokowane działy"
                        >
                          {u.courses} {plural(u.courses, 'dział', 'działy', 'działów')}
                        </span>
                      </li>
                    ))
                  ) : (
                    <li className="px-4 py-6 text-center text-sm text-muted">
                      {usersData ? 'Brak wyników.' : 'Ładowanie…'}
                    </li>
                  )}
                </ul>

                {/* Desktop: tabela */}
                <div className="hidden overflow-x-auto lg:block">
                  <table className="w-full min-w-[560px] text-left text-sm">
                    <thead>
                      <tr className="border-b border-line bg-cloud/50 text-xs uppercase tracking-wider text-muted">
                        <th className="px-5 py-3 font-bold">E-mail</th>
                        <th className="px-5 py-3 font-bold">Imię</th>
                        <th className="px-5 py-3 font-bold">Dostępy</th>
                        <th className="px-5 py-3 font-bold">Rejestracja</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {visibleUsers.length > 0 ? (
                        visibleUsers.map((u) => (
                          <tr
                            key={u.id}
                            onClick={() => setSelectedUser(u.id)}
                            className="cursor-pointer transition hover:bg-cloud/60"
                            title="Pokaż postęp"
                          >
                            <td className="px-5 py-3">
                              <span className="text-ink">{u.email}</span>
                              {u.is_admin && (
                                <span className="ml-2 rounded-full bg-brand-50 px-2 py-0.5 text-[0.7rem] font-bold text-brand-600">
                                  admin
                                </span>
                              )}
                            </td>
                            <td className="px-5 py-3 text-muted">{u.full_name || '—'}</td>
                            <td className="px-5 py-3">
                              <span className={u.courses > 0 ? 'font-bold text-brand-600' : 'text-muted'}>
                                {u.courses}
                              </span>
                              <span
                                className={cn(
                                  'ml-2 rounded-full px-2 py-0.5 text-[0.7rem] font-bold',
                                  u.courses > 0 ? 'bg-brand-50 text-brand-700' : 'bg-slate-100 text-slate-500'
                                )}
                              >
                                {u.courses > 0 ? 'kurs' : 'lead'}
                              </span>
                            </td>
                            <td className="px-5 py-3 text-muted">{fmtDate(u.created_at)}</td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={4} className="px-5 py-6 text-center text-muted">
                            {usersData ? 'Brak wyników.' : 'Ładowanie…'}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
                <ShowMore
                  shown={visibleUsers.length}
                  total={filteredUsers.length}
                  onMore={() => setUsersShown((n) => n + PAGE)}
                />
              </SectionCard>
            </div>

            {/* Sekwencja mailowa */}
            <div id="mailing" className={SECTION}>
              <h2 className="text-xl font-extrabold tracking-tight text-ink">Sekwencja mailowa</h2>
              <p className="mt-1 text-sm text-muted">
                5-dniowa sekwencja powitalna (Resend). „Wysłane" = maile już nadane do danego leada.
              </p>

              {!leadsData ? (
                <div className="mt-5 rounded-2xl border border-line bg-white p-5 text-muted shadow-card sm:p-6">
                  {leads && 'error' in leads
                    ? 'Brak dostępu do tabeli email_subscribers.'
                    : 'Brak danych o leadach.'}
                </div>
              ) : (
                <>
                  <div className="mt-4 grid grid-cols-2 gap-3 sm:mt-5 sm:gap-4 xl:grid-cols-4">
                    <StatTile
                      icon="mail"
                      tone="brand"
                      label="Leady łącznie"
                      value={String(leadsData.total)}
                      hint={`+${leadsData.last30d} w 30 dni`}
                    />
                    <StatTile
                      icon="send"
                      tone="sky"
                      label="Maili wysłanych"
                      value={String(leadsData.totalSent)}
                      hint="Suma z całej sekwencji"
                    />
                    <StatTile
                      icon="check"
                      tone="green"
                      label="Ukończyli 5/5"
                      value={String(leadsData.completed)}
                      hint="Cała sekwencja"
                    />
                    <StatTile
                      icon="students"
                      tone="amber"
                      label="Wypisani"
                      value={String(leadsData.unsubscribed)}
                    />
                  </div>

                  {/* Lejek dni */}
                  <SectionCard className="mt-4 p-4 sm:mt-6 sm:p-6">
                    <h3 className="mb-1 text-base font-bold text-ink">Zasięg sekwencji</h3>
                    <p className="mb-4 text-xs text-muted sm:text-sm">
                      Ilu leadów dostało mail danego dnia.
                    </p>
                    <ul className="space-y-2.5">
                      {funnel.map((f) => (
                        <li key={f.day} className="flex items-center gap-3 text-sm">
                          <span className="w-14 shrink-0 font-semibold text-ink sm:w-16">
                            Dzień {f.day}
                          </span>
                          <div className="h-2.5 min-w-0 flex-1 overflow-hidden rounded-full bg-cloud">
                            <div
                              className="h-full rounded-full bg-brand-500 transition-all"
                              style={{ width: `${(f.reached / funnelMax) * 100}%` }}
                            />
                          </div>
                          <span className="w-10 shrink-0 text-right font-bold text-ink">
                            {f.reached}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </SectionCard>

                  {/* Lista leadów */}
                  <div className="mb-4 mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <h3 className="text-base font-bold text-ink">
                      Leady w sekwencji
                      <span className="ml-2 text-sm font-semibold text-muted">
                        {filteredLeads.length}
                        {leadsData.list.length >= 500 ? ' (ostatnie 500)' : ''}
                      </span>
                    </h3>
                    <SearchInput
                      value={leadQ}
                      onChange={(v) => {
                        setLeadQ(v);
                        setLeadsShown(PAGE);
                      }}
                      placeholder="Szukaj po e-mailu"
                    />
                  </div>

                  <SectionCard className="overflow-hidden">
                    {/* Mobile: karty */}
                    <ul className="divide-y divide-line lg:hidden">
                      {visibleLeads.length > 0 ? (
                        visibleLeads.map((l) => {
                          const unsub = l.status === 'unsubscribed';
                          return (
                            <li key={l.email} className="px-4 py-3.5">
                              <div className="flex items-start justify-between gap-3">
                                <p className="min-w-0 break-all text-sm font-semibold text-ink">
                                  {l.email}
                                </p>
                                <LeadStatus lead={l} totalDays={leadsData.totalDays} />
                              </div>
                              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-muted">
                                <SourceChip source={l.source} />
                                <span>
                                  {l.consent_marketing ? (
                                    <span className="text-emerald-600">✓ zgoda</span>
                                  ) : (
                                    <span>— bez zgody</span>
                                  )}
                                </span>
                                <span>{fmtDay(l.created_at)}</span>
                                {l.consent_marketing && !unsub && (
                                  <SequenceProgress
                                    sent={l.seq_day_sent}
                                    total={leadsData.totalDays}
                                  />
                                )}
                              </div>
                            </li>
                          );
                        })
                      ) : (
                        <li className="px-4 py-6 text-center text-sm text-muted">Brak leadów.</li>
                      )}
                    </ul>

                    {/* Desktop: tabela */}
                    <div className="hidden overflow-x-auto lg:block">
                      <table className="w-full min-w-[720px] text-left text-sm">
                        <thead>
                          <tr className="border-b border-line bg-cloud/50 text-xs uppercase tracking-wider text-muted">
                            <th className="px-5 py-3 font-bold">E-mail</th>
                            <th className="px-5 py-3 font-bold">Źródło</th>
                            <th className="px-5 py-3 font-bold">Zgoda</th>
                            <th className="px-5 py-3 font-bold">Postęp (wysłane)</th>
                            <th className="px-5 py-3 font-bold">Status</th>
                            <th className="px-5 py-3 font-bold">Zapis</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-line">
                          {visibleLeads.length > 0 ? (
                            visibleLeads.map((l) => {
                              const unsub = l.status === 'unsubscribed';
                              return (
                                <tr key={l.email} className="transition hover:bg-cloud/60">
                                  <td className="px-5 py-3 text-ink">{l.email}</td>
                                  <td className="px-5 py-3">
                                    <SourceChip source={l.source} />
                                  </td>
                                  <td className="px-5 py-3">
                                    {l.consent_marketing ? (
                                      <span className="text-emerald-600" title="Zgoda marketingowa">
                                        ✓ tak
                                      </span>
                                    ) : (
                                      <span className="text-muted" title="Brak zgody — nie dostaje maili">
                                        — nie
                                      </span>
                                    )}
                                  </td>
                                  <td className="px-5 py-3">
                                    {l.consent_marketing && !unsub ? (
                                      <SequenceProgress sent={l.seq_day_sent} total={leadsData.totalDays} />
                                    ) : (
                                      <span className="text-xs text-muted">—</span>
                                    )}
                                  </td>
                                  <td className="px-5 py-3">
                                    <LeadStatus lead={l} totalDays={leadsData.totalDays} />
                                  </td>
                                  <td className="px-5 py-3 text-muted">{fmtDay(l.created_at)}</td>
                                </tr>
                              );
                            })
                          ) : (
                            <tr>
                              <td colSpan={6} className="px-5 py-6 text-center text-muted">
                                Brak leadów.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                    <ShowMore
                      shown={visibleLeads.length}
                      total={filteredLeads.length}
                      onMore={() => setLeadsShown((n) => n + PAGE)}
                    />
                  </SectionCard>
                </>
              )}

              {/* Ruch na stronie */}
              <div className="mt-6 rounded-2xl border border-dashed border-line bg-white/60 p-5 sm:p-6">
                <p className="text-xs font-bold uppercase tracking-wider text-muted">
                  Ruch na stronie
                </p>
                <h3 className="mt-1 text-base font-bold text-ink">Statystyki wejść</h3>
                <p className="mt-1 text-sm text-muted">
                  Wejścia, źródła i sesje śledzi GA4 — najlepsze narzędzie do ruchu.
                </p>
                <div className="mt-3">
                  <Button href="https://analytics.google.com/" variant="outline" size="sm">
                    Otwórz GA4 →
                  </Button>
                </div>
              </div>
            </div>

            {/* Kampanie mailowe */}
            <div id="kampanie" className={SECTION}>
              <h2 className="text-xl font-extrabold tracking-tight text-ink">Kampanie</h2>
              <p className="mt-1 text-sm text-muted">
                Jednorazowe maile do całej bazy leadów: podgląd, test, wysyłka teraz albo na zaplanowaną godzinę.
              </p>
              <Campaigns />
            </div>

            {/* Oceny kursu (kampania z prośbą o ocenę, tabela course_feedback) */}
            <div id="oceny" className={SECTION}>
              <h2 className="text-xl font-extrabold tracking-tight text-ink">Oceny kursu</h2>
              <p className="mt-1 text-sm text-muted">
                Gwiazdki i komentarze kursantów z maila z prośbą o ocenę. Zapisują się po kliknięciu „Wyślij
                ocenę” na stronie /ocena/.
              </p>
              <Feedback />
            </div>

            {/* Poczta: maile odebrane i wysłane (Resend) */}
            <div id="poczta" className={SECTION}>
              <h2 className="text-xl font-extrabold tracking-tight text-ink">Poczta</h2>
              <p className="mt-1 text-sm text-muted">
                Maile, które przyszły na adresy @fizykastatkiem.pl, i wszystko, co wysłała strona. Stuknij mail, żeby go rozwinąć.
              </p>
              <Inbox />
            </div>

            {/* Powiadomienia (panel jako aplikacja na telefonie) */}
            <div id="powiadomienia" className={SECTION}>
              <h2 className="text-xl font-extrabold tracking-tight text-ink">Powiadomienia na telefon</h2>
              <p className="mt-1 text-sm text-muted">
                Panel dodany na ekran główny telefonu działa jak aplikacja i dostaje push o tym,
                co się dzieje w projekcie.
              </p>

              <SectionCard className="mt-4 p-4 sm:mt-5 sm:p-6">
                <h3 className="mb-3 text-base font-bold text-ink">Push na tym urządzeniu</h3>
                <PushSettings />
              </SectionCard>

              <div className="mt-4 grid gap-4 sm:gap-6 lg:grid-cols-2">
                <SectionCard className="p-4 sm:p-6">
                  <h3 className="mb-3 text-base font-bold text-ink">Instalacja na iPhonie</h3>
                  <ol className="list-inside list-decimal space-y-1.5 text-sm text-slate">
                    <li>
                      W Safari otwórz <strong>fizykastatkiem.pl/admin</strong> i zaloguj się.
                    </li>
                    <li>
                      Udostępnij (kwadrat ze strzałką) → <strong>„Do ekranu początkowego”</strong> → Dodaj.
                    </li>
                    <li>Uruchom panel z ikony „FS Admin” na ekranie głównym (nie z Safari).</li>
                    <li>
                      Wejdź tu i kliknij <strong>„Włącz powiadomienia”</strong>, potem „Wyślij testowe”.
                    </li>
                  </ol>
                  <p className="mt-3 text-xs text-muted">
                    Wymagany iOS 16.4+. Sesja w aplikacji z ekranu głównego jest osobna od Safari - przy
                    pierwszym uruchomieniu może poprosić o ponowne zalogowanie. Android/Chrome: menu ⋮ →
                    „Dodaj do ekranu głównego”.
                  </p>
                </SectionCard>

                <SectionCard className="p-4 sm:p-6">
                  <h3 className="mb-3 text-base font-bold text-ink">O czym dostaniesz push</h3>
                  <ul className="space-y-1.5 text-sm text-slate">
                    <li>💰 Nowe opłacone zamówienie (kurs, VIP, pojedynczy dział) z kwotą i e-mailem.</li>
                    <li>🧭 Nowy lead z planera / exit-popupu (ze zgodą lub bez).</li>
                    <li>⚠️ Płatność, po której nie udało się nadać dostępu - do ręcznej interwencji.</li>
                    <li>❌ Nieudana płatność odroczona (Klarna), ↩️ zwrot, 🚨 chargeback.</li>
                    <li>⚠️ Błędy wysyłki sekwencji mailowej (cron dzienny).</li>
                  </ul>
                  <p className="mt-3 text-xs text-muted">
                    Dane w panelu odświeżają się same po powrocie do aplikacji i co minutę, gdy jest
                    otwarta{standalone ? ' (tryb aplikacji aktywny)' : ''}.
                  </p>
                </SectionCard>
              </div>
            </div>
          </div>
        </div>
      </Container>
      {selectedUser && (
        <StudentProgress userId={selectedUser} onClose={() => setSelectedUser(null)} />
      )}
    </section>
  );
}
