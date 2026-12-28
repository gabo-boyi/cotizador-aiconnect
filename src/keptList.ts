// The list survives a reload as long as the chat does: AI Connect keeps the conversation in the tab's sessionStorage, and
// a chat that talks about chairs needs the chairs on the page.

import type { Quantities } from './scene/layout.ts';
import { quantitiesOf } from './shopTools.ts';

const KEY = 'nube-alta:list';

export function keptList(): Quantities {
  try {
    return quantitiesOf(JSON.parse(sessionStorage.getItem(KEY) ?? '[]'));
  } catch {
    // Storage is blocked, or holds something else. The page then starts empty.
    return {};
  }
}

export function keepList(quantities: Quantities): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(Object.entries(quantities).map(([sku, quantity]) => ({ sku, quantity }))));
  } catch {
    // The list lasts until the page closes.
  }
}
