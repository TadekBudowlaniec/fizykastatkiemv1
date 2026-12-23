/** Polska odmiana po liczbie: 1 krok, 2 kroki, 5 kroków, 12 kroków, 22 kroki. */
export function plural(n: number, one: string, few: string, many: string): string {
  if (n === 1) return one;
  const d = n % 10;
  const h = n % 100;
  return d >= 2 && d <= 4 && (h < 12 || h > 14) ? few : many;
}
