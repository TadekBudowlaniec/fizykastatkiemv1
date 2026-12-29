import Link from 'next/link';

/**
 * Jedno zdanie z linkiem do strony docelowej frazy „kurs maturalny z fizyki”
 * (/kurs-maturalny-z-fizyki/) na dole działów bazy wiedzy. Anchor zmienia się
 * zależnie od działu i typu strony (teoria / matura), żeby profil anchorów był
 * naturalny, a nie 30 identycznych linków.
 */
const HREF = '/kurs-maturalny-z-fizyki/';

const VARIANTS: ((name: string, a: React.ReactNode) => React.ReactNode)[] = [
  (n, a) => (
    <>
      Dział „{n}” przerabiasz krok po kroku, z lekcjami wideo i zadaniami z arkuszy CKE, w naszym {a}.
    </>
  ),
  (n, a) => <>„{n}” to jeden z 16 działów, które obejmuje nasz {a}.</>,
  (n, a) => (
    <>
      Chcesz przerobić „{n}” z wideo, zadaniami i quizem? Ten dział jest częścią {a}.
    </>
  ),
  (n, a) => (
    <>
      Teorię z tej strony rozwijamy na wideo i w zadaniach w {a}, gdzie „{n}” jest jednym z 16 działów.
    </>
  ),
];

// Odmiana anchora pasująca do konstrukcji zdania w danym wariancie.
const ANCHORS = [
  'kursie maturalnym z fizyki online',
  'kurs do matury z fizyki rozszerzonej',
  'kursu maturalnego z fizyki',
  'kursie maturalnym z fizyki rozszerzonej',
];

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

export function KursLink({ slug, name, kind }: { slug: string; name: string; kind: 'teoria' | 'matura' }) {
  const i = (hash(slug) + (kind === 'matura' ? 1 : 0)) % VARIANTS.length;
  const a = (
    <Link href={HREF} className="font-semibold text-brand-600 underline underline-offset-4 hover:text-magenta-600">
      {ANCHORS[i]}
    </Link>
  );
  return <p className="mt-8 text-sm leading-relaxed text-slate">{VARIANTS[i](name, a)}</p>;
}
