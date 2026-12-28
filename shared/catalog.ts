// The catalog of Nube Alta, a fictional office shop. Every product, price and stock count is invented.
// Prices are whole centavos of a boliviano, so no sum ever passes through a decimal fraction.

export interface Product {
  sku: string;
  name: string;
  category: Category;
  description: string;
  priceCents: number;
  stock: number;
}

export const CATEGORIES = ['sillas', 'escritorios', 'iluminación', 'organización', 'papelería'] as const;
export type Category = (typeof CATEGORIES)[number];

export const PRODUCTS: readonly Product[] = [
  { sku: 'SIL-01', name: 'Silla Brisa', category: 'sillas', description: 'Silla operativa con respaldo de malla y altura regulable.', priceCents: 78_000, stock: 40 },
  { sku: 'SIL-02', name: 'Silla Cumbre', category: 'sillas', description: 'Silla ergonómica con apoyo lumbar, cabecera y brazos regulables.', priceCents: 145_000, stock: 12 },
  { sku: 'SIL-03', name: 'Silla Visita', category: 'sillas', description: 'Silla fija y apilable para salas de reunión.', priceCents: 32_000, stock: 60 },
  { sku: 'ESC-01', name: 'Escritorio Llano', category: 'escritorios', description: 'Escritorio recto de 120 cm con pasacables.', priceCents: 96_000, stock: 18 },
  { sku: 'ESC-02', name: 'Escritorio Mirador', category: 'escritorios', description: 'Escritorio de altura regulable, de 140 cm, para trabajar sentado o de pie.', priceCents: 289_000, stock: 5 },
  { sku: 'ILU-01', name: 'Lámpara Faro', category: 'iluminación', description: 'Lámpara LED de escritorio con tres tonos de luz.', priceCents: 18_500, stock: 35 },
  { sku: 'ORG-01', name: 'Cajonera Nido', category: 'organización', description: 'Cajonera con ruedas, tres cajones y llave.', priceCents: 54_000, stock: 14 },
  { sku: 'ORG-02', name: 'Estante Terraza', category: 'organización', description: 'Estante abierto de cinco niveles.', priceCents: 67_000, stock: 9 },
  { sku: 'PAP-01', name: 'Resma Papel Nieve', category: 'papelería', description: 'Paquete de 500 hojas tamaño carta de 75 g.', priceCents: 3_800, stock: 300 },
  { sku: 'PAP-02', name: 'Cuaderno Sendero', category: 'papelería', description: 'Cuaderno cuadriculado de 100 hojas con tapa dura.', priceCents: 2_450, stock: 180 },
];

export interface ProductSearch {
  query?: string;
  category?: Category;
  maxPriceBs?: number;
}

// The category a text names, with or without its accent. Anything else comes back as it was, for the caller to refuse.
export function categoryNamed(text: unknown): unknown {
  return CATEGORIES.find((category) => typeof text === 'string' && plain(category) === plain(text.trim())) ?? text;
}

// Lower case without accents, so "iluminacion" finds "iluminación" and "lampara" finds "Lámpara".
function plain(text: string): string {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

// "sillas" has to find "Silla Brisa", and "escritorios" "Escritorio Llano".
function stem(word: string): string {
  return word.length > 3 ? word.replace(/s$/, '') : word;
}

// Words that say nothing about the product. Without them, "sillas para oficina" would need "para" in the text.
const FILLER = new Set(['para', 'con', 'de', 'del', 'la', 'el', 'las', 'los', 'un', 'una', 'y', 'o', 'oficina']);

export function searchProducts({ query, category, maxPriceBs }: ProductSearch): Product[] {
  const words = plain(query ?? '').split(/[^\p{Letter}\p{Number}-]+/u)
    .filter((word) => word && !FILLER.has(word))
    .map(stem);
  const matches = PRODUCTS
    .filter((product) => (!category || product.category === category)
      && (maxPriceBs === undefined || product.priceCents <= Math.round(maxPriceBs * 100)))
    .map((product) => {
      const text = plain(`${product.sku} ${product.name} ${product.category} ${product.description}`);
      return { product, found: words.filter((word) => text.includes(word)).length };
    });
  // "silla ergonómica" names one thing and "sillas y lámparas" names two. When nothing holds every word, the products
  // that hold any of them answer.
  const whole = matches.filter(({ found }) => found === words.length);
  return (whole.length ? whole : matches.filter(({ found }) => found > 0)).map(({ product }) => product);
}
