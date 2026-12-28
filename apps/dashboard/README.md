# Dashboard

What the center's staff work with: bookings, work orders, customers and cars,
stock, invoices, complaints, reports, and all settings. Everyone sees only the
pages and buttons that their roles allow in their branches. The API checks every
request again, so the menu is a convenience, not the protection.

In Arabic only for now. Next.js, React, SWR.

## Run it

```
cp .env.example .env.local
npm install
npm run dev
```

It opens on http://localhost:3001 and needs the [API](../api) running.

| Setting | Meaning |
| --- | --- |
| `API_URL` | The API as this server reaches it, with `/v1` |
| `BRAND_DIR` | The buyer's folder, with `brand.json` and `logo.png` |
| `FONTS_DIR` | The folder with the fonts of the app |

They are read when the server starts, so one build serves every buyer. The
[`Dockerfile`](Dockerfile) expects the two folders mounted at `/brand` and
`/fonts`.

In front of a real center it must run behind HTTPS, with a proxy that sets
`x-forwarded-proto` and `x-forwarded-for` and drops what the browser sent in
them. The API's `TRUSTED_PROXIES` is then 1.

## How it is put together

- `src/app/session`, `src/app/api`: the browser talks only to this server. The
  tokens stay in cookies that scripts cannot read, and are renewed here.
- `src/app/(app)`: one folder per page.
- `src/lib/texts.ts`: every status and every refusal of the API in Arabic. A test
  fails when the API gains a refusal that has no text here.
- `src/ui`: dialogs, forms and other shared pieces.

## Check it

```
npm run typecheck && npm run lint && npm test
npm run format
```
