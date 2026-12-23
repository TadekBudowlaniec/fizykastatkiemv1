import type { Metadata } from 'next';
import { metaOverride } from '@/lib/seo-overrides';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { SITE } from '@/lib/site';
import {
  getTopics,
  getTopic,
  seoTitle,
  clipDesc,
  courseForTopic,
  plain,
  SEO_PUBLISHED,
} from '@/lib/seo';
import { MathContent } from '@/components/seo/MathContent';
import {
  SeoHero,
  RelatedCard,
  RelatedGrid,
  ProblemCard,
  SeoFaq,
  faqLd,
  CtaBand,
  JsonLd,
  breadcrumbLd,
} from '@/components/seo/SeoBits';
import {
  TopicOffer,
  MaturaPath,
  LeadBox,
  SeoSalesLayer,
  ZadaniaKursCta,
  KursCenaBox,
} from '@/components/seo/SalesBits';

const fmtDate = (d: string) =>
  new Intl.DateTimeFormat('pl-PL', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(d));

type Params = { params: Promise<{ slug: string; sub: string }> };

export function generateStaticParams() {
  const out: { slug: string; sub: string }[] = [];
  for (const t of getTopics()) {
    for (const s of t.subtopics ?? []) {
      out.push({ slug: t.slug, sub: s.slug });
    }
  }
  return out;
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug, sub } = await params;
  const t = getTopic(slug);
  const s = t?.subtopics?.find((x) => x.slug === sub);
  if (!t || !s) return {};
  const o = metaOverride(`/zadania-z-fizyki/${t.slug}/${s.slug}/`);
  return {
    // Bez „| Dział” - nazwa działu jest w opisie i okruszkach; tytuł ma
    // zmieścić frazę „zadania z rozwiązaniami” w limicie SERP.
    title: seoTitle(o.title ?? `${s.name} - zadania z rozwiązaniami`),
    description: o.description ?? clipDesc(
      `${s.name} (${t.name}): zadania z fizyki z pełnymi rozwiązaniami krok po kroku. ${s.intro ?? ''}`
    ),
    keywords: `${s.name.toLowerCase()}, ${s.name.toLowerCase()} zadania, zadania z fizyki`,
    alternates: { canonical: `${SITE.url}/zadania-z-fizyki/${t.slug}/${s.slug}/` },
  };
}

export default async function ZadaniaSub({ params }: Params) {
  const { slug, sub } = await params;
  const t = getTopic(slug);
  const s = t?.subtopics?.find((x) => x.slug === sub);
  if (!t || !s) notFound();

  const crumbs = [
    { name: 'Strona główna', url: '/' },
    { name: 'Baza wiedzy', url: '/baza-wiedzy/' },
    { name: `Zadania: ${t.name}`, url: `/zadania-z-fizyki/${t.slug}/` },
    { name: s.name },
  ];

  const canonical = `/zadania-z-fizyki/${t.slug}/${s.slug}/`;
  const h1 = s.h1 ?? `${s.name} - zadania z rozwiązaniami`;
  // Article tylko dla podstron z potwierdzonym autorem i datą zmiany.
  const article =
    s.updated && s.reviewNote?.includes(SITE.owner)
      ? {
          '@context': 'https://schema.org',
          '@type': 'Article',
          headline: h1,
          inLanguage: 'pl',
          description: plain(s.intro),
          author: { '@type': 'Person', '@id': `${SITE.url}/#czarek`, name: SITE.owner },
          publisher: { '@id': `${SITE.url}/#org` },
          mainEntityOfPage: SITE.url + canonical,
          image: `${SITE.url}/images/logo_magenta.png`,
          datePublished: SEO_PUBLISHED,
          dateModified: s.updated,
        }
      : null;

  return (
    <>
      <JsonLd data={[breadcrumbLd(crumbs), article, faqLd(s.faq ?? [])].filter(Boolean) as object[]} />
      <SeoHero
        eyebrow={`${t.name} · zadania`}
        title={h1}
        intro={s.intro}
        crumbs={crumbs}
      >
        {s.updated ? (
          <p className="text-sm text-slate-300/85">
            Zaktualizowano: <time dateTime={s.updated}>{fmtDate(s.updated)}</time>
          </p>
        ) : null}
      </SeoHero>

      <section className="bg-cloud py-14 sm:py-16">
        <div className="mx-auto max-w-3xl px-5 sm:px-8">
          {s.summary ? (
            <section
              aria-label={s.summary.heading}
              className="mb-10 rounded-3xl border-l-4 border-brand-500 bg-white p-6 shadow-soft ring-1 ring-line sm:p-7"
            >
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-brand-500">
                {s.summary.heading}
              </p>
              <MathContent html={s.summary.html} className="mt-2" />
            </section>
          ) : null}
          <MaturaPath slug={t.slug} name={t.name} />
          {(s.sections ?? []).map((sec) => (
            <section key={sec.heading} className="mb-12">
              <h2 className="mb-3 font-display text-2xl font-extrabold text-ink">{sec.heading}</h2>
              <MathContent html={sec.html} />
            </section>
          ))}
          {s.problemsHeading ? (
            <h2 className="mb-6 font-display text-2xl font-extrabold text-ink">{s.problemsHeading}</h2>
          ) : null}
          <div className="space-y-6">
            {(s.problems ?? []).map((p, i) => (
              <div key={i}>
                <ProblemCard p={p} n={i + 1} />
                {/* Blok kursu z ceną po wskazanym zadaniu (pole `kursAfter`) */}
                {s.kursAfter && i === s.kursAfter - 1 ? (
                  <KursCenaBox slug={t.slug} note={s.kursNote} />
                ) : null}
                {/* Oferta po 2. zadaniu - moment, w którym czytelnik sprawdza, czy „umie”.
                    Przy `kursAfter` oferta działu idzie pod ostatnie zadanie. */}
                {i ===
                (s.kursAfter
                  ? (s.problems?.length ?? 1) - 1
                  : Math.min(1, (s.problems?.length ?? 1) - 1)) ? (
                  <TopicOffer
                    slug={t.slug}
                    heading={`Utknąłeś na zadaniu? Zobacz ${t.dopelniacz} wytłumaczone na wideo`}
                    lead="Rozwiązanie na kartce nie zawsze wystarcza. W dziale kursu każdy typ zadania przerabiasz krok po kroku na wideo, a potem ćwiczysz na zadaniach typu CKE."
                  />
                ) : null}
              </div>
            ))}
          </div>

          {s.problems?.length && !s.kursAfter ? (
            <ZadaniaKursCta slug={t.slug} dopelniacz={t.dopelniacz} />
          ) : null}

          {s.outro ? (
            <section className="mt-12">
              <h2 className="mb-3 font-display text-2xl font-extrabold text-ink">{s.outro.heading}</h2>
              <MathContent html={s.outro.html} />
            </section>
          ) : null}

          {s.faq?.length ? (
            <div className="mt-12">
              <SeoFaq faqs={s.faq} />
            </div>
          ) : null}

          {s.reviewNote ? (
            <p className="mt-10 border-t border-line pt-6 text-sm text-slate">
              {s.reviewNote}
              {s.updated ? (
                <>
                  {' '}
                  Aktualizacja:{' '}
                  <time dateTime={s.updated}>{fmtDate(s.updated)}</time>
                  .
                </>
              ) : null}{' '}
              <Link href="/o-mnie/" className="font-semibold text-brand-600 hover:underline">
                O autorze
              </Link>
            </p>
          ) : null}

          {s.problems?.length ? null : <TopicOffer slug={t.slug} />}
          <LeadBox source={`zadania/${t.slug}/${s.slug}`} />
        </div>
      </section>

      <CtaBand course={courseForTopic(t.slug)} />
      <SeoSalesLayer slug={t.slug} pageType="zadania_podtemat" />

      <section className="bg-white py-14">
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          <h2 className="mb-6 font-display text-2xl font-extrabold text-ink">
            Więcej zadań
          </h2>
          <RelatedGrid>
            {(t.subtopics ?? [])
              .filter((x) => x.slug !== s.slug)
              .map((x) => (
                <RelatedCard
                  key={x.slug}
                  kicker="Zadania"
                  title={x.name}
                  desc={x.intro}
                  href={`/zadania-z-fizyki/${t.slug}/${x.slug}`}
                />
              ))}
            <RelatedCard
              kicker="Teoria"
              title={`${t.name} - teoria`}
              desc={`Wzory i definicje z ${t.dopelniacz}.`}
              href={`/fizyka/${t.slug}`}
            />
          </RelatedGrid>
        </div>
      </section>
    </>
  );
}
