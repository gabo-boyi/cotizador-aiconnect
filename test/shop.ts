// A shop on a free port and a visitor who writes to it: AI Connect's own tool loop and approval gate, this shop's policy,
// its page tools and its real MCP server. Only the model is scripted.

import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { finalAnswer, runConversation } from '@tensorpass/aiconnect';
import type { ApprovalAnswer, ChatMessage, ProviderSession, ToolCall } from '@tensorpass/aiconnect';
import { createApp } from '../server/app.ts';
import { QuoteStore } from '../server/quoteStore.ts';
import { approval, system } from '../src/chatPolicy.ts';
import { scriptedAnswer } from '../src/dev/scriptedModel.ts';
import { ShopTools } from '../src/shopTools.ts';

const session: ProviderSession = {
  providerId: 'scripted',
  model: 'scripted',
  chat: async ({ messages }) => {
    const message = scriptedAnswer(messages);
    return { message, finishReason: message.toolCalls ? 'toolCalls' : 'stop', model: 'scripted' };
  },
};

export async function openShop() {
  const store = new QuoteStore();
  const server = createServer(createApp({ store, dist: '.' }));
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/mcp`;
  return {
    store,
    url,
    visit: (answer: ApprovalAnswer = 'approve') => new Visitor(url, store, answer),
    close: () => {
      server.closeAllConnections();
      server.close();
    },
  };
}

export class Visitor {
  // The list on the page. A test changes it the way the visitor does on the shelf.
  list: Record<string, number> = {};
  readonly asked: ToolCall[] = [];
  // How many quotes the shop held as each card appeared. The SDK reads an error thrown in `ask` as a decline, so the
  // tests check these numbers outside it.
  readonly heldAtCard: number[] = [];
  readonly #messages: ChatMessage[] = [{ role: 'system', content: system }];
  readonly #tools: ShopTools;
  readonly #store: QuoteStore;
  readonly #answer: ApprovalAnswer;

  constructor(url: string, store: QuoteStore, answer: ApprovalAnswer) {
    this.#store = store;
    this.#answer = answer;
    this.#tools = new ShopTools({
      current: () => this.list,
      onPriced: (list) => {
        this.list = list;
      },
      onCreated: () => {},
    }, url);
  }

  // Sends one message and returns the assistant's last words, with plain spaces.
  async say(content: string): Promise<string> {
    this.#messages.push({ role: 'user', content });
    this.#messages.push(...await runConversation({
      session,
      messages: this.#messages,
      tools: this.#tools,
      // The chat makes one for each answer, and the page tells its answers apart by it.
      signal: new AbortController().signal,
      approval: {
        policy: approval,
        ask: async ({ call }) => {
          this.heldAtCard.push(this.#store.size);
          this.asked.push(call);
          return this.#answer;
        },
      },
    }));
    return (finalAnswer(this.#messages)?.content ?? '').replace(/\u00a0/g, ' ');
  }
}
