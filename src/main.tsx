import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { AiConnect } from '@tensorpass/aiconnect';
import { AiConnectProvider } from '@tensorpass/aiconnect-react';
import '@tensorpass/aiconnect-react/styles.css';
import { App } from './App.tsx';
import { failureMessages, moduleMessages, pickerMessages, webMessages } from './spanish.ts';
import './styles.css';

// `npm run scripted` answers by rules, to see the whole flow with no AI account. The condition is a constant
// at build time, so none of it reaches the published page.
if (import.meta.env.MODE === 'scripted') {
  const { installScriptedWallet } = await import('./dev/scriptedWallet.ts');
  installScriptedWallet();
}

const client = new AiConnect({
  siteKey: import.meta.env.VITE_TENSORPASS_SITE_KEY || undefined,
  openRouterModel: import.meta.env.VITE_OPENROUTER_MODEL || undefined,
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* The SDK ships no Spanish, so the locale stays `en` and every text comes from spanish.ts. */}
    <AiConnectProvider
      client={client}
      locale="en"
      messages={pickerMessages}
      moduleMessages={moduleMessages}
      webMessages={webMessages}
      failureMessages={failureMessages}
    >
      <App />
    </AiConnectProvider>
  </StrictMode>,
);
