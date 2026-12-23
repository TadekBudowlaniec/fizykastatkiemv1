import { AppHero } from '@/components/app/AppHero';
import { IconCheck } from '@/components/app/CourseIcons';
import { SqueezeForm } from '@/components/landing/SqueezeForm';
import { Container } from '@/components/ui/Container';
import { activityMeta, type ActivityKind } from '@/lib/planner';
import { cn } from '@/lib/cn';

type Sample = { kind: ActivityKind; topic: string; text: string; done?: boolean };

// Przykład w tym samym układzie, co prawdziwy harmonogram w planerze.
const SAMPLE: { day: string; tag?: string; steps: Sample[] }[] = [
  {
    day: 'Poniedziałek',
    tag: 'Zrobione',
    steps: [
      { kind: 'video', topic: 'Dynamika', text: 'Obejrzyj lekcję wideo działu', done: true },
      { kind: 'p1', topic: 'Dynamika', text: 'Teoria: zasady dynamiki Newtona', done: true },
    ],
  },
  {
    day: 'Wtorek',
    tag: 'Dziś',
    steps: [
      { kind: 'p2', topic: 'Dynamika', text: 'Rozwiąż zadania dogrzewające' },
      { kind: 'p3', topic: 'Dynamika', text: 'Autorskie zadania maturalne' },
    ],
  },
  {
    day: 'Środa',
    steps: [{ kind: 'p4', topic: 'Dynamika', text: 'Prawdziwe zadania CKE z tego działu' }],
  },
];

const BENEFITS = [
  {
    title: 'Wiesz, co robić dziś',
    text: 'Każdy dzień nauki ma konkretny krok: lekcję, teorię, zadania albo powtórkę.',
  },
  {
    title: 'Pomijasz to, co umiesz',
    text: 'Zaznaczasz opanowane działy i mówisz, ile dni w tygodniu masz na fizykę.',
  },
  {
    title: 'Zaległości to nie koniec planu',
    text: 'Wypadł Ci tydzień? Jednym kliknięciem rozkładasz zaległe kroki na nowo, a postęp zostaje.',
  },
];

function PlanSample() {
  return (
    <figure className="rounded-3xl bg-white p-4 text-left shadow-soft">
      <figcaption className="px-1 pb-3 text-xs font-bold uppercase tracking-[0.14em] text-muted">
        Przykładowy plan
      </figcaption>
      <div className="space-y-2.5">
        {SAMPLE.map((d) => (
          <div
            key={d.day}
            className={cn(
              'overflow-hidden rounded-2xl border',
              d.tag === 'Dziś' ? 'border-brand-300' : 'border-line'
            )}
          >
            <div
              className={cn(
                'flex items-center justify-between px-4 py-2',
                d.tag === 'Dziś' ? 'bg-brand-50' : 'bg-cloud'
              )}
            >
              <span className="text-sm font-bold text-ink">{d.day}</span>
              {d.tag && <span className="text-xs font-bold text-brand-700">{d.tag}</span>}
            </div>
            <ul className="divide-y divide-line">
              {d.steps.map((s) => (
                <li key={s.text} className="flex items-center gap-3 px-4 py-2.5">
                  <span
                    className={cn(
                      'flex h-6 w-6 flex-none items-center justify-center rounded-full',
                      s.done
                        ? 'bg-[linear-gradient(135deg,#6b4df6,#f43f8f)] text-white'
                        : 'text-transparent ring-2 ring-line'
                    )}
                  >
                    <IconCheck className="h-3.5 w-3.5" strokeWidth={2.5} />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[0.7rem] font-bold text-brand-600">
                      {activityMeta[s.kind].icon} {s.topic}
                    </span>
                    <span
                      className={cn(
                        'block text-sm leading-snug',
                        s.done ? 'text-muted line-through' : 'text-ink'
                      )}
                    >
                      {s.text}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </figure>
  );
}

/** /planer dla niezalogowanych: co uczeń dostaje i zapis na e-mail. */
export function PlanerIntro({ examStr, daysLeft }: { examStr: string; daysLeft: number }) {
  return (
    <>
      <AppHero
        title="Darmowy planer nauki do matury z fizyki"
        breadcrumb={[
          { label: 'Start', href: '/' },
          { label: 'Planer', href: '/planer' },
        ]}
      >
        <div className="mt-4 grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_23rem]">
          <div>
            <p className="max-w-lg text-base text-slate-300/85 sm:text-lg">
              Do matury zostało {daysLeft} dni ({examStr}). Rozpiszemy Ci naukę dzień po dniu.
              Wpisz e-mail, a wyślemy link do planera. Bez hasła i bez opłat.
            </p>
            <div className="mt-6">
              <SqueezeForm />
            </div>
            <p className="mt-4 text-sm text-slate-400">
              Masz już konto?{' '}
              <a href="/login" className="text-brand-300 underline">
                Zaloguj się
              </a>
              .
            </p>
          </div>
          <PlanSample />
        </div>
      </AppHero>

      <section className="bg-cloud py-14 sm:py-20">
        <Container>
          <div className="mx-auto max-w-4xl">
            <div className="grid gap-8 sm:grid-cols-3">
              {BENEFITS.map((b) => (
                <div key={b.title}>
                  <h2 className="text-lg font-extrabold text-ink">{b.title}</h2>
                  <p className="mt-2 text-slate">{b.text}</p>
                </div>
              ))}
            </div>
            <blockquote className="mt-12 rounded-3xl border border-line bg-white p-6 shadow-soft sm:p-8">
              <p className="text-lg text-ink">
                „Z fizyki byłam zielona, a dzięki kursowi ogarnęłam całą mechanikę i elektryczność.
                Planer trzymał mnie w ryzach do samego końca.”
              </p>
              <footer className="mt-3 text-sm text-muted">Nadia, kursantka</footer>
            </blockquote>
            <p className="mt-8 text-sm text-muted">
              Planer jest darmowy. Lekcje wideo i PDF-y, do których prowadzi, są częścią kursu, a bez
              kursu przy każdym dziale znajdziesz darmową teorię i zadania.
            </p>
          </div>
        </Container>
      </section>
    </>
  );
}
