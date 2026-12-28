// The quote as a document the visitor prints or saves as a PDF from the browser.

import { formatBs } from '../shared/money.ts';
import { formatDay } from '../shared/day.ts';
import type { Quote } from './quoteStore.ts';

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

// The customer's name comes from the visitor through the model, so nothing reaches the page unescaped.
export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (character) => ESCAPES[character]!);
}

const STYLE = `
  @font-face { font-family: Unbounded; src: url(/fonts/unbounded.woff2) format('woff2'); font-weight: 200 900; }
  @font-face { font-family: 'Hanken Grotesk'; src: url(/fonts/hanken-grotesk.woff2) format('woff2'); font-weight: 100 900; }
  :root { color-scheme: light; font: 16px/1.5 'Hanken Grotesk', system-ui, sans-serif; color: #10233f; }
  body { margin: 0; background: #dfeaf4; }
  main { max-width: 760px; margin: 36px auto; background: #fffdf6; box-shadow: 0 18px 50px rgb(16 35 63 / 0.16); }
  header { position: relative; height: 230px; overflow: hidden; color: #fff; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
  header svg { position: absolute; inset: 0; width: 100%; height: 100%; }
  .shop { position: absolute; top: 24px; left: 40px; right: 40px; display: flex; justify-content: space-between; gap: 16px; margin: 0; }
  .shop strong { font: 700 18px Unbounded, sans-serif; letter-spacing: -0.02em; }
  h1 { position: absolute; left: 40px; top: 87px; margin: 0; font: 800 58px/1 Unbounded, sans-serif; letter-spacing: -0.045em; white-space: nowrap; }
  h1 span { position: absolute; left: 0; top: 78%; transform: scaleY(-1); opacity: 0.4; }
  .body { padding: 30px 40px 40px; }
  dl { display: flex; flex-wrap: wrap; gap: 14px 48px; margin: 0; }
  dt { color: #51637d; font-size: 14px; } dd { margin: 0; font-size: 18px; font-weight: 700; overflow-wrap: anywhere; }
  .scroll { overflow-x: auto; margin: 26px 0 22px; }
  table { width: 100%; border-collapse: collapse; }
  th, td { padding: 11px 0 11px 18px; text-align: right; border-bottom: 1px dashed #c9c3ae; font-variant-numeric: tabular-nums; white-space: nowrap; }
  th { color: #51637d; font-size: 14px; font-weight: 500; border-bottom: 1.5px solid #10233f; }
  th:first-child, td:first-child { padding-left: 0; text-align: left; }
  td:first-child { font-weight: 600; } small { display: block; color: #51637d; font-weight: 400; }
  .off { color: #b01551; font-weight: 700; }
  .sum { display: grid; grid-template-columns: 1fr auto; gap: 6px 24px; margin-left: auto; max-width: 400px; text-align: right; font-variant-numeric: tabular-nums; }
  .sum dt { text-align: left; font-size: 16px; white-space: nowrap; } .sum dd { font-size: 16px; font-weight: 500; }
  .sum .total { white-space: nowrap; align-self: baseline; margin-top: 6px; color: #10233f; font: 700 26px/1.2 Unbounded, sans-serif; letter-spacing: -0.04em; }
  .end { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 18px; margin-top: 34px; }
  .note { margin: 0; max-width: 38ch; color: #51637d; font-size: 14px; }
  button { padding: 12px 20px; border: 0; border-radius: 12px; background: #d01c62; color: #fff; font: inherit; font-weight: 700; cursor: pointer; }
  button:hover { background: #b01551; } button:focus-visible { outline: 3px solid #1558b8; outline-offset: 3px; }
  @media (max-width: 760px) {
    main { margin: 0; min-height: 100vh; } .body { padding: 24px 20px 32px; }
    .shop { left: 20px; right: 20px; } h1 { left: 20px; font-size: clamp(38px, 12vw, 58px); }
  }
  .narrow { display: none; }
  @media (max-width: 600px) {
    /* The peak would stand behind the number, and five columns do not fit: the first one takes in the middle three. */
    .peak, .tag, .wide { display: none; } .narrow { display: block; } .sum { column-gap: 12px; } .sum dt { white-space: normal; } .sum .total { font-size: 21px; }
  }
  @media print { @page { margin: 12mm; } body { background: #fff; } main { margin: 0; max-width: none; background: none; box-shadow: none; } .body { padding-inline: 0; } button { display: none; } }
`;

// The salt flat of the shop's page: sky, the snowed peak with its reflection, and the salt's hexagons near the reader.
const BANNER = `<svg viewBox="0 0 760 230" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
        <defs>
          <linearGradient id="sky" x2="0" y2="1"><stop stop-color="#0e58bd"/><stop offset="1" stop-color="#6db0ea"/></linearGradient>
          <linearGradient id="salt" x2="0" y2="1"><stop stop-color="#5a9fe2"/><stop offset="1" stop-color="#2c6fc6"/></linearGradient>
        </defs>
        <path fill="url(#sky)" d="M0 0h760v138H0z"/><path fill="url(#salt)" d="M0 138h760v92H0z"/>
        <path id="hills" fill="#3f7cc4" d="M0 138v-7l90-6 120 5 130-7 90 5 70-12 260-3v25z"/>
        <path id="snow" class="peak" fill="#fff" fill-opacity=".97" d="m500 126 38-22 18 5 34-33 16 9 18-19 26 24 15-4 40 27 22-3 33 18-60-6-32 8-40-9-36 8-44-7z"/>
        <use href="#hills" transform="matrix(1 0 0 -.8 0 248.400)" opacity=".5"/><use href="#snow" class="peak" transform="matrix(1 0 0 -.8 0 248.400)" opacity=".34"/>
        <path fill="none" stroke="#fff" stroke-opacity=".34" stroke-width="2" d="m-20 190 70-14 82 12 74-13 86 12 78-12 84 13 76-13 82 12 74-13 90 14M50 176l-14-12M132 188l10 42M206 175l-6-11M292 187l4 43M370 175l2-11M454 188l-6 42M530 175l8-11M612 187l-14 43M686 174l14-10"/>
      </svg>`;

export function quotePage(quote: Quote, nonce: string): string {
  const off = ({ discountPercent }: Quote['lines'][number]) => (
    discountPercent ? `<span class="off">−${discountPercent}%</span>` : ''
  );
  const rows = quote.lines.map((line) => `
          <tr>
            <td>${escapeHtml(line.name)}<small>${escapeHtml(line.sku)}</small><small class="narrow">${line.quantity} × ${formatBs(line.unitCents)} ${off(line)}</small></td>
            <td class="wide">${line.quantity}</td>
            <td class="wide">${formatBs(line.unitCents)}</td>
            <td class="wide">${off(line)}</td>
            <td>${formatBs(line.totalCents)}</td>
          </tr>`).join('');
  return `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex">
  <title>${quote.number} · Nube Alta</title>
  <style nonce="${nonce}">${STYLE}</style>
</head>
<body>
  <main>
    <header>
      ${BANNER}
      <p class="shop"><strong>Nube Alta</strong> <span class="tag">Muebles y artículos de oficina</span></p>
      <h1>${quote.number}<span aria-hidden="true">${quote.number}</span></h1>
    </header>
    <div class="body">
      <dl>
        <div><dt>Cliente</dt><dd>${escapeHtml(quote.customerName)}</dd></div>
        <div><dt>Fecha</dt><dd>${formatDay(quote.createdAt)}</dd></div>
        <div><dt>Válida hasta</dt><dd>${formatDay(quote.validUntil)}</dd></div>
      </dl>
      <div class="scroll"><table>
        <thead><tr><th>Producto</th><th class="wide">Cantidad</th><th class="wide">Precio</th><th class="wide">Descuento</th><th>Total</th></tr></thead>
        <tbody>${rows}
        </tbody>
      </table></div>
      <dl class="sum">
        <dt>Subtotal</dt><dd>${formatBs(quote.subtotalCents)}</dd>
        <dt>Descuento por volumen</dt><dd>${formatBs(-quote.discountCents)}</dd>
        <dt class="total">Total</dt><dd class="total">${formatBs(quote.totalCents)}</dd>
      </dl>
      <div class="end">
        <p class="note">Tienda ficticia de demostración. Este documento no tiene valor comercial ni fiscal.</p>
        <button type="button" id="print">Imprimir o guardar en PDF</button>
      </div>
    </div>
  </main>
  <script nonce="${nonce}">document.getElementById('print').addEventListener('click', () => window.print());</script>
</body>
</html>`;
}
