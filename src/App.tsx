import { useEffect, useMemo, useRef, useState } from 'react';
import { AiChatInline } from '@tensorpass/aiconnect-react';
import type { AiModuleHandle } from '@tensorpass/aiconnect-react';
import { PRODUCTS } from '../shared/catalog.ts';
import { formatBs } from '../shared/money.ts';
import { ApprovalDetails } from './ApprovalDetails.tsx';
import { approval, guards, suggestions, system, toolLabels } from './chatPolicy.ts';
import { QuoteTickets } from './QuoteTicket.tsx';
import { Shelf } from './Shelf.tsx';
import { keepList, keptList } from './keptList.ts';
import { sameList, ShopTools } from './shopTools.ts';
import type { CreatedQuote } from './shopTools.ts';
import { Stage } from './Stage.tsx';
import type { Quantities } from './scene/layout.ts';
import { itemsOf, usePrice } from './usePrice.ts';

// What stands on the salt before the visitor chooses anything. It is a picture, not an order.
const SAMPLE: Quantities = { 'ESC-01': 1, 'SIL-02': 1, 'ILU-01': 1, 'ORG-01': 1, 'PAP-02': 2 };
const NOTHING: Quantities = {};

const nameOf = (sku: string) => PRODUCTS.find((product) => product.sku === sku)?.name ?? sku;

function describe(quantities: Quantities): string {
  return itemsOf(quantities).map(({ sku, quantity }) => `${quantity}\u00a0×\u00a0${nameOf(sku)}`).join(', ');
}

export function App() {
  const ask = useRef<AiModuleHandle>(null);
  const chat = useRef<HTMLElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const dock = useRef<HTMLElement>(null);
  const [quantities, setQuantities] = useState<Quantities>(keptList);
  // The list as it was before the last answer of the chat, or before "Vaciar", for the visitor to go back to.
  const [before, setBefore] = useState<Quantities | null>(null);
  const [created, setCreated] = useState<CreatedQuote | null>(null);
  const [laps, setLaps] = useState(0);
  const [pictures, setPictures] = useState<Record<string, string>>({});
  const [night, setNight] = useState(() => matchMedia('(prefers-color-scheme: dark)').matches);
  const priced = usePrice(quantities);

  const shown = useRef(quantities);
  const lastAnswer = useRef<AbortSignal>(undefined);
  useEffect(() => {
    shown.current = quantities;
    keepList(quantities);
  }, [quantities]);

  const tools = useMemo(() => new ShopTools({
    current: () => shown.current,
    onPriced: (list, answer) => {
      const past = shown.current;
      // An answer may change the list in several steps, and going back undoes them all.
      if (!sameList(past, list) && (!answer || answer !== lastAnswer.current)) {
        lastAnswer.current = answer;
        setBefore(itemsOf(past).length ? past : null);
      }
      shown.current = list;
      setCreated(null);
      setQuantities(list);
    },
    onCreated: (quote) => {
      setBefore(null);
      setCreated(quote);
      setLaps((count) => count + 1);
    },
  }), []);

  useEffect(() => {
    document.documentElement.dataset.aicTheme = night ? 'dark' : 'light';
  }, [night]);

  const items = itemsOf(quantities);
  const units = items.reduce((sum, { quantity }) => sum + quantity, 0);
  const quote = priced?.status === 'ready' && units ? priced.quote : null;
  const sign = created?.number ?? (quote ? formatBs(quote.totalCents) : '');

  function set(list: Quantities, past: Quantities | null) {
    lastAnswer.current = undefined;
    setBefore(past);
    setCreated(null);
    setQuantities(list);
  }

  function change(sku: string, quantity: number) {
    lastAnswer.current = undefined;
    setBefore(null);
    setCreated(null);
    setQuantities(({ [sku]: _, ...rest }) => (quantity ? { ...rest, [sku]: quantity } : rest));
  }

  function request() {
    chat.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    const list = items.map(({ sku, quantity }) => `${quantity}\u00a0×\u00a0${nameOf(sku)} (${sku})`).join(', ');
    ask.current?.ask(`Quiero una cotización de: ${list}`);
  }

  return (
    <main>
      <section className="stage" aria-label="Tu oficina">
        <Stage
          quantities={units ? quantities : SAMPLE}
          sign={sign}
          night={night}
          laps={laps}
          description={units ? `Tu oficina sobre el salar: ${describe(quantities)}` : 'Un escritorio de muestra sobre el Salar de Uyuni'}
          title={title}
          dock={dock}
          chat={chat}
          onPictures={setPictures}
        />
        <header>
          <p className="brand">Nube Alta <small>Tienda ficticia de demostración</small></p>
          <button type="button" className="sky" data-night={night} aria-label={night ? 'Ver de día' : 'Ver de noche'} onClick={() => setNight(!night)}>
            <span aria-hidden="true" />
            {night ? 'Día' : 'Noche'}
          </button>
          <h1 ref={title}>Arma tu oficina conversando</h1>
        </header>
        <section className="dock" ref={dock} aria-label="Catálogo">
          <div className="summary">
            <p aria-live="polite">
              {priced?.status === 'failed' && units > 0 && <span className="trouble">{priced.message}</span>}
              {quote && (
                <>
                  <strong>{formatBs(quote.totalCents)}</strong>
                  <span>
                    {units === 1 ? '1 unidad' : `${units} unidades`}
                    {quote.discountCents > 0 && `, ahorras ${formatBs(quote.discountCents)}`}
                  </span>
                </>
              )}
              {!units && <span>Pide los muebles en el chat o elígelos aquí. Desde 10 iguales, 5% menos; desde 25, 10%.</span>}
            </p>
            {(units > 0 || before) && (
              <div className="actions">
                {before && <button type="button" className="quiet" onClick={() => set(before, null)}>Deshacer</button>}
                {units > 0 && (
                  <>
                    <button type="button" className="quiet" onClick={() => set(NOTHING, quantities)}>Vaciar</button>
                    <button type="button" className="primary" onClick={request}>Pedir cotización</button>
                  </>
                )}
              </div>
            )}
          </div>
          <Shelf quantities={quantities} pictures={pictures} onChange={change} />
        </section>
      </section>
      <section className="chat" ref={chat} aria-label="Chat de cotizaciones">
        <AiChatInline
          ref={ask}
          title="Asistente de Nube Alta"
          intro="¿Qué necesitas para tu oficina?"
          placeholder="Ej.: 10 sillas y 2 estantes"
          suggestions={suggestions}
          system={system}
          tools={tools}
          guards={guards}
          toolLabels={toolLabels}
          approval={approval}
          approvalDetails={(call) => (call.name === 'create_quote' ? <ApprovalDetails call={call} /> : undefined)}
          renderToolResults={(turn) => <QuoteTickets turn={turn} />}
          footer={<span className="chat-note">Demo: no escribas datos personales.</span>}
          credit
        />
      </section>
    </main>
  );
}
