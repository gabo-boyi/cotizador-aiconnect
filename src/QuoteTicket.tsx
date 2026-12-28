// The ticket under the answer that opens the quote just created. It reads the tool's result, so it appears only for a
// quote the server wrote, whatever the model says.

import type { ChatTurn } from '@tensorpass/aiconnect-react';
import { createdQuote } from './shopTools.ts';

export function QuoteTickets({ turn }: { turn: ChatTurn }) {
  return turn.tools
    .filter(({ call }) => call.name === 'create_quote')
    .map(({ call, result }) => {
      const quote = createdQuote(result);
      return quote && (
        <a key={call.id} className="ticket" href={quote.url} target="_blank" rel="noopener">
          <span className="ticket-number">{quote.number}</span>
          <span className="ticket-open">Abrir la cotización</span>
          <span className="ticket-stamp" aria-hidden="true">Aprobada</span>
        </a>
      );
    });
}
