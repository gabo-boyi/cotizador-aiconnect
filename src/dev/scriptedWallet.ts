// Puts the scripted model where AI Wallet would be, so the page runs its real chat, tools and approval card.

import type { ChatMessage, ChatResponse } from '@tensorpass/aiconnect';
import { scriptedAnswer } from './scriptedModel.ts';

const LINK = { connected: true, providerName: 'Asistente de práctica', model: 'sin-ia' };

interface TextEvent {
  kind: 'text';
  delta: string;
}

async function chat(messages: ChatMessage[], onEvent?: (event: TextEvent) => void): Promise<ChatResponse> {
  const message = scriptedAnswer(messages);
  for (const word of message.content.split(/(?<= )/)) {
    await new Promise((resolve) => setTimeout(resolve, 25));
    onEvent?.({ kind: 'text', delta: word });
  }
  return { message, finishReason: message.toolCalls ? 'toolCalls' : 'stop', model: LINK.model };
}

export function installScriptedWallet(): void {
  Object.assign(window, {
    aiwallet: {
      isAIWallet: true,
      host: 'extension',
      onLink: () => () => {},
      request: async (method: string, params?: { messages: ChatMessage[] }, onEvent?: (event: TextEvent) => void) => (
        method === 'chat' ? chat(params!.messages, onEvent) : LINK
      ),
    },
  });
}
