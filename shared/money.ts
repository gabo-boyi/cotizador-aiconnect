// Amounts travel as whole centavos and are written the way Bolivia writes them: Bs 1.234,50.
// The space does not break, so an amount never splits over two lines.
// Done by hand because the grouping of Intl for es-BO differs between browsers and Node versions.

export function formatBs(cents: number): string {
  const [whole, fraction] = (Math.abs(cents) / 100).toFixed(2).split('.') as [string, string];
  return `${cents < 0 ? '-' : ''}Bs\u00a0${whole.replace(/\B(?=(\d{3})+$)/g, '.')},${fraction}`;
}
