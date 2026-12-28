# Cotizador: a shop chat that writes a quote only after you approve it

A demo built with [TensorPass AI Connect](https://github.com/tensorpass/aiconnect) and MCP. The visitor of a fictional
office shop in Bolivia writes *"Necesito 10 sillas y 10 lámparas"*. The chat, running on the visitor's own AI account,
searches the catalog, prices the list and asks for a name. Before anything is written, a card shows the lines and the
total. Approve it, and the shop creates a numbered quote to print or save as a PDF.

The office appears as you ask for it: each piece falls from the sky onto an island of dry salt in the mirror of the Salar
de Uyuni, and the total stands behind it. At night the lamps turn on under the Milky Way.

![Desks, chairs, lamps and shelves on the salt flat at night, under a total of Bs 29.701,30](docs/night.jpg)

![The quote COT-0001 just approved, by day, with its ticket in the chat](docs/approved.jpg)

The shop, its products and its prices are invented. This is a personal project, not affiliated with TensorPass.

## Run it

You need Node.js 22.18 or later.

```bash
npm install
npm run scripted   # the whole flow with a stand-in for the model, no AI account needed
npm run dev        # the real thing: connect AI Wallet or OpenRouter in the chat
```

Both open on http://localhost:4310. For production, `npm run build` and then `npm start` (`PORT` sets the port).

A TensorPass site key is optional. With one, visitors with no AI account get a few free answers. Copy `.env.example` to
`.env.local` and paste the key.

## What it shows

**The model never sets a price.** It names products and quantities. The server computes prices, volume discounts and
stock, in whole centavos ([server/pricing.ts](server/pricing.ts)).

**The approval card shows the server's numbers, not the model's.** The card asks the shop to price the exact call that
is waiting, and warns when the model asked for another total ([src/ApprovalDetails.tsx](src/ApprovalDetails.tsx)).

**The server checks the total again.** An approval happens in the page, where a server cannot see it. `create_quote`
carries the total the visitor read, and the shop writes nothing if its own total differs
([server/quoteStore.ts](server/quoteStore.ts)). This catches a price that moved or a wrong total. It does not prove that
a person clicked: for that, AI Connect has `verify` rules with a signed token.

**A request the browser sends twice creates one quote.** The store uses AI Connect's idempotency key when the client
sends one. Version 0.1.27 does not send it yet, so an identical request within a minute also counts as a copy.

**The chat and the catalog share one list.** The chat's MCP client passes each call to the shop on unchanged and tells
the page which list was priced, so the scene, the shelf and the total follow the conversation. The page adds three tools
of its own, `read_list`, `change_list` and `clear_list` ([src/shopTools.ts](src/shopTools.ts)), so *"agrega 9
escritorios"* keeps what the visitor had put on the shelf by hand.

**A forgetful model does not cost the visitor their list.** Small models send only what changed and drop the rest.
`change_list` takes just that and keeps the rest, and a price for another list, from a model that has not read this one,
is held back once. Each answer that changes the list can be taken back with *Deshacer*. The totals reach the model as finished text,
because one of them took the discount off twice when it wrote them itself.

**The scene is an extra.** It is made with three.js, with no downloaded models: the furniture is built in code
([src/scene](src/scene)). It loads after the page. With no WebGL the total is plain text and everything else works, and
a visitor who prefers less motion gets a still picture. The pieces stand in as many rows as let them show largest in the
room the panels leave ([src/scene/layout.ts](src/scene/layout.ts)), and the camera stops at the nearest place from which
all of them fit.

**The whole chat is in Spanish.** AI Connect ships five languages, and Spanish is not among them. All of its texts are
translated in [src/spanish.ts](src/spanish.ts), and a test compares them with the installed SDK, so an update that adds
a text or changes a placeholder is noticed. The question guard also gets Spanish patterns.

## The tools

| Tool | What it does | Needs approval |
| --- | --- | --- |
| `search_products` | Finds products by words, category or highest price | No, it only reads |
| `preview_quote` | Prices a list and checks the stock | No, it only reads |
| `create_quote` | Writes the quote | Yes, each time |
| `read_list` | Reads the list on the page | No, it only reads |
| `change_list` | Changes some products of that list and prices it again | No, and *Deshacer* takes it back |
| `clear_list` | Empties the list on the page | No, and *Deshacer* takes it back |

The first three belong to the MCP server, the last three to the page.

## Tests

```bash
npm test
```

They cover the pricing, the store, the server over real HTTP, the places of the furniture, and the Spanish texts.
`test/approval.test.ts` and `test/conversation.test.ts` run AI Connect's own tool loop and approval gate against the real
MCP server. In them, and in `npm run scripted`, rules take the place of the model
([src/dev/understand.ts](src/dev/understand.ts)): they read plain orders such as *"cambia las sillas a 12"* and ask when
they do not understand. `test/shopTools.test.ts` plays a model that forgets the list. None of them measures how well a
real model follows the instructions. For that, sign in and talk to it, with the smallest model you mean to support.

## Limits

- Quotes live in memory: a restart empties them, and only the last 1,000 are kept.
- There is no sign in and no rate limit. Add both before using this for a real shop.
- Whoever has the address of a quote can read it. The address holds a random ID.

## AI models used

- Claude Opus 5.6: wrote the code, the tests, the Spanish texts and this README.

## Licence

MIT. The fonts in `public/fonts`, Unbounded and Hanken Grotesk, have their own licence, the SIL Open Font License, next
to each file.
