// Ręczne tytuły i opisy (meta) dla stron z dużą liczbą wyświetleń i niskim CTR.
// Źródło: Google Search Console + Bing Webmaster (Windsor.ai), ostatnie 30 dni do 2026-11-18.
// Zmieniają tylko <title> i meta description - nagłówki H1 na stronach zostają bez zmian.
// Klucz = ścieżka kanoniczna (z końcowym ukośnikiem).

export type MetaOverride = { title?: string; description?: string };

export const META_OVERRIDES: Record<string, MetaOverride> = {
  // 804 wyśw., poz. 8,1 (90 dni do 2026-12-01). Fraza „dział mechaniki opisujący ruch” = 682 wyśw., poz. 8,0.
  // Title zaczyna się od frazy i od razu daje odpowiedź (hasło do krzyżówki).
  '/fizyka/kinematyka/': {
    title: 'Dział mechaniki opisujący ruch ciał to kinematyka: wzory',
    description:
      'Kinematyka to dział mechaniki opisujący ruch ciał bez jego przyczyn, które bada dynamika. Wielkości, wzory, rodzaje ruchu i hasło do krzyżówki: KINEMATYKA.',
  },
  // 979 wyśw., poz. 8, CTR 0,5%. W Bingu wygrywa „prawo coulomba zadania”.
  '/fizyka/elektrostatyka/': {
    title: 'Elektrostatyka - prawo Coulomba, wzory i zadania do matury',
    description:
      'Elektrostatyka w pigułce: prawo Coulomba, natężenie i potencjał pola, kondensatory. Wszystkie wzory w jednym miejscu + zadania z rozwiązaniami krok po kroku.',
  },
  // 965 wyśw., 4 klik., poz. 8,5 (90 dni do 2026-12-01). Fraza „termodynamika wzory” poz. 21.
  // Snippet obiecuje to, co jest na górze strony: tabele zasad i przemian gazowych.
  '/fizyka/termodynamika/': {
    // Bez „przemiany gazowe” w title - na tę frazę odpowiada /fizyka/gazy-przemiany/.
    title: 'Termodynamika - wzory i zasady w tabeli (matura z fizyki)',
    description:
      'Termodynamika - wzory i zasady w tabelach: 4 zasady, praca, ciepło, energia wewnętrzna, przemiany gazu, sprawność. I zasada w zapisie CKE i zadania.',
  },
  // 326 wyśw., poz. 8,2. Pytania typu „przeciwdziała ruchowi pojęcie fizyczne” (tarcie).
  '/fizyka/dynamika/': {
    title: 'Dynamika - zasady Newtona, tarcie i wzory (matura z fizyki)',
    description:
      'Trzy zasady dynamiki Newtona, siła tarcia przeciwdziałająca ruchowi, równia pochyła i siła dośrodkowa. Wzory, definicje i zadania z rozwiązaniami do matury.',
  },
  // 303 wyśw., poz. 6,4, CTR 2,6% - dokładamy frazę „wzory”.
  '/fizyka/optyka-falowa/': {
    title: 'Optyka falowa - wzory: interferencja, dyfrakcja, polaryzacja',
    description:
      'Optyka falowa: interferencja, doświadczenie Younga, siatka dyfrakcyjna i polaryzacja (prawo Malusa). Wszystkie wzory + zadania z rozwiązaniami do matury.',
  },
  '/matura-z-fizyki/kinematyka/': {
    title: 'Kinematyka na maturze z fizyki rozszerzonej - zadania CKE',
  },
  '/matura-z-fizyki/optyka-falowa/': {
    title: 'Optyka falowa na maturze z fizyki - wzory i typowe zadania',
  },
  // Odświeżenie 2026-12-15 (strona traciła ruch): 6 zadań, ramka z prawem Malusa, FAQ.
  '/zadania-z-fizyki/optyka-falowa/polaryzacja-swiatla/': {
    title: 'Polaryzacja światła i prawo Malusa: zadania z rozwiązaniami',
    description:
      'Polaryzacja światła: 6 zadań z rozwiązaniami krok po kroku - prawo Malusa, trzy polaryzatory, kąt Brewstera. Wzory z oznaczeniami i pytania P/F do matury.',
  },
  // Odświeżenie 2026-12-22 (strona traciła ruch): lead z definicją, tabela wzorów, wykresy,
  // 5 zadań, blok kursu z ceną po zadaniu 1, FAQ.
  '/zadania-z-fizyki/kinematyka/ruch-jednostajny-prostoliniowy/': {
    title: 'Ruch jednostajny prostoliniowy - zadania, wzory, rozwiązania',
    description:
      'Ruch jednostajny prostoliniowy: wzory (s = v·t, x = x₀ + v·t), wykresy i 5 zadań z rozwiązaniami krok po kroku - spotkanie, pościg, prędkość średnia.',
  },
  '/zadania-z-fizyki/optyka-geometryczna/prawo-zalamania/': {
    title: 'Prawo Snelliusa (prawo załamania) - zadania z rozwiązaniami',
  },
  // 100 wyśw., poz. 5,9, 0 kliknięć.
  '/blog/fizyka-rozszerzona-czy-warto/': {
    title: 'Czy warto zdawać fizykę rozszerzoną? Szczera odpowiedź (2027)',
    description:
      'Czy fizyka rozszerzona się opłaca? Ile punktów daje w rekrutacji, ile pracy wymaga i dla kogo ma sens. Konkretne za i przeciw od nauczyciela fizyki.',
  },
  // „kurs przygotowawczy do matury z fizyki” - poz. 22. 29.12.2026: tytuł zaczyna się od
  // intencji „jak wybrać”, żeby nie konkurować z /kurs-maturalny-z-fizyki/ o frazy kursowe.
  '/blog/jak-wybrac-kurs-maturalny-z-fizyki/': {
    title: 'Jak wybrać kurs przygotowawczy do matury z fizyki?',
    description:
      'Jak wybrać kurs przygotowawczy do matury z fizyki? Zakres CKE, wideo, zadania, wsparcie, gwarancja i cena - lista kryteriów i czerwonych flag przed zakupem.',
  },
};

export function metaOverride(path: string): MetaOverride {
  return META_OVERRIDES[path] ?? {};
}
