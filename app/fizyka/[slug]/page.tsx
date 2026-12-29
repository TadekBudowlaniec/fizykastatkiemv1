import type { Metadata } from 'next';
import { metaOverride } from '@/lib/seo-overrides';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { SITE } from '@/lib/site';
import {
  getTopics,
  getTopic,
  topicsBySlug,
  plain,
  seoTitle,
  courseForTopic,
  SEO_PUBLISHED,
  seoModified,
} from '@/lib/seo';
import { MathContent } from '@/components/seo/MathContent';
import {
  SeoHero,
  RelatedCard,
  RelatedGrid,
  FormulaGrid,
  DefinitionList,
  QuickSheet,
  SeoFaq,
  faqLd,
  CtaBand,
  JsonLd,
  breadcrumbLd,
} from '@/components/seo/SeoBits';
import { TopicOffer, MaturaPath, LeadBox, SeoSalesLayer } from '@/components/seo/SalesBits';
import { KursLink } from '@/components/seo/KursLink';
import { CtaTracker } from '@/components/seo/SeoClient';

type Params = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return getTopics().map((t) => ({ slug: t.slug }));
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const t = getTopic(slug);
  if (!t) return {};
  const desc =
    t.metaTeoria ||
    `${t.name}: teoria, wzory i definicje. Wytłumaczenie krok po kroku dla licealistów i maturzystów.`;
  const o = metaOverride(`/fizyka/${t.slug}/`);
  return {
    title: seoTitle(o.title ?? `${t.name} - wzory, teoria i zadania do matury`),
    description: o.description ?? desc,
    keywords: `${t.name.toLowerCase()}, ${t.name.toLowerCase()} wzory, ${t.name.toLowerCase()} teoria, fizyka, matura`,
    alternates: { canonical: `${SITE.url}/fizyka/${t.slug}/` },
  };
}

export default async function TeoriaPage({ params }: Params) {
  const { slug } = await params;
  const t = getTopic(slug);
  if (!t) notFound();
  const bySlug = topicsBySlug();
  const course = courseForTopic(t.slug);

  const canonical = `/fizyka/${t.slug}/`;
  // Notka bez nazwiska właściciela = tekst nie ma potwierdzonego autora-osoby,
  // więc w danych strukturalnych i w podpisie występuje marka, nie Cezary Prusak.
  const brandAuthored = Boolean(t.reviewNote) && !t.reviewNote!.includes(SITE.owner);
  const crumbs = [
    { name: 'Strona główna', url: '/' },
    { name: 'Baza wiedzy', url: '/baza-wiedzy/' },
    { name: `${t.name} - teoria` },
  ];

  const article = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: `${t.name} - teoria i wzory`,
    inLanguage: 'pl',
    description: plain(t.metaTeoria || t.intro),
    author: brandAuthored
      ? { '@type': 'Organization', '@id': `${SITE.url}/#org`, name: SITE.name, url: SITE.url }
      : { '@type': 'Person', '@id': `${SITE.url}/#czarek`, name: SITE.owner },
    publisher: {
      '@type': 'Organization',
      name: SITE.name,
      logo: {
        '@type': 'ImageObject',
        url: `${SITE.url}/images/logo_magenta.png`,
      },
    },
    mainEntityOfPage: SITE.url + canonical,
    image: `${SITE.url}/images/logo_magenta.png`,
    datePublished: SEO_PUBLISHED,
    dateModified: t.updated || seoModified(),
  };

  return (
    <>
      <JsonLd data={[breadcrumbLd(crumbs), article, faqLd(t.faqTeoria ?? [])].filter(Boolean) as object[]} />
      <SeoHero
        eyebrow="Teoria fizyki"
        title={t.h1 ?? `${t.name} - teoria, wzory i definicje`}
        intro={t.intro}
        crumbs={crumbs}
      >
        <Link
          href={`/zadania-z-fizyki/${t.slug}`}
          className="rounded-full bg-white/10 px-6 py-3 font-semibold text-white ring-1 ring-white/20 transition hover:bg-white/20"
        >
          Przejdź do zadań →
        </Link>
      </SeoHero>

      <section className="bg-cloud py-10 sm:py-16">
        <div className="mx-auto max-w-3xl px-5 sm:px-8">
          {/* Ściąga na start - wzory i pojęcia widoczne przed teorią */}
          <div className="mb-10 sm:mb-12">
            <QuickSheet formulas={t.formulas ?? []} defs={t.definitions ?? []} />
          </div>

          <div className="space-y-8">
            {(t.theory ?? []).map((s, i) => (
              <div key={i}>
                <section id={`sek-${i}`}>
                  <h2 className="mb-3 font-display text-2xl font-extrabold text-ink">
                    {s.heading}
                  </h2>
                  <MathContent html={s.html} />
                </section>
                {/* Oferta po 2. sekcji - czytelnik jest już „w temacie”, a większość nie doczytuje do końca */}
                {!t.singleCta && i === Math.min(1, (t.theory?.length ?? 1) - 1) ? (
                  <TopicOffer slug={t.slug} />
                ) : null}
              </div>
            ))}
          </div>

          {!t.singleCta ? (
            <div className="mt-10">
              <MaturaPath slug={t.slug} name={t.name} />
            </div>
          ) : null}

          {t.formulas?.length ? (
            <div id="wzory" className="mt-12 scroll-mt-24">
              <p className="text-[0.7rem] font-bold uppercase tracking-[0.14em] text-brand-500">
                Do zapamiętania
              </p>
              <h2 className="mb-5 mt-1 font-display text-2xl font-extrabold text-ink sm:text-3xl">
                Najważniejsze wzory
              </h2>
              <FormulaGrid formulas={t.formulas} />
            </div>
          ) : null}

          {t.definitions?.length ? (
            <div id="pojecia" className="mt-12 scroll-mt-24">
              <p className="text-[0.7rem] font-bold uppercase tracking-[0.14em] text-brand-500">
                Słowniczek
              </p>
              <h2 className="mb-5 mt-1 font-display text-2xl font-extrabold text-ink sm:text-3xl">
                Kluczowe pojęcia
              </h2>
              <DefinitionList defs={t.definitions} />
            </div>
          ) : null}

          {t.faqTeoria?.length ? (
            <div className="mt-12">
              <SeoFaq faqs={t.faqTeoria} />
            </div>
          ) : null}

          {t.reviewNote ? (
            <p className="mt-10 border-t border-line pt-6 text-sm text-slate">
              {t.reviewNote}
              {t.updated ? (
                <>
                  {' '}
                  Aktualizacja:{' '}
                  <time dateTime={t.updated}>
                    {new Intl.DateTimeFormat('pl-PL', {
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                      timeZone: 'UTC',
                    }).format(new Date(t.updated))}
                  </time>
                  .
                </>
              ) : null}{' '}
              <Link href="/o-mnie/" className="font-semibold text-brand-600 hover:underline">
                {brandAuthored ? 'O nas' : 'O autorze'}
              </Link>
            </p>
          ) : null}

          <KursLink slug={t.slug} name={t.name} kind="teoria" />

          {!t.singleCta ? <LeadBox source={`fizyka/${t.slug}`} /> : null}
        </div>
      </section>

      {t.singleCta ? (
        // Tylko śledzenie kliknięć [data-cta]; jedyne CTA jest w treści sekcji.
        <CtaTracker pageType="teoria" topic={t.slug} />
      ) : (
        <>
          <CtaBand course={course} />
          <SeoSalesLayer slug={t.slug} pageType="teoria" />
        </>
      )}

      <section className="bg-white py-14">
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          <h2 className="mb-6 font-display text-2xl font-extrabold text-ink">
            Zobacz również
          </h2>
          <RelatedGrid>
            <RelatedCard
              kicker="Zadania"
              title={`Zadania z ${t.dopelniacz}`}
              desc="Rozwiązania krok po kroku."
              href={`/zadania-z-fizyki/${t.slug}`}
            />
            <RelatedCard
              kicker="Matura"
              title={`${t.name} na maturze`}
              desc="Wymagania CKE i typowe zadania."
              href={`/matura-z-fizyki/${t.slug}`}
            />
            {(t.related ?? []).map((sl) => {
              const rt = bySlug[sl];
              return rt ? (
                <RelatedCard
                  key={sl}
                  kicker="Powiązany dział"
                  title={rt.name}
                  desc={`Przejdź do teorii ${rt.dopelniacz}.`}
                  href={`/fizyka/${rt.slug}`}
                />
              ) : null;
            })}
          </RelatedGrid>
        </div>
      </section>
    </>
  );
}
