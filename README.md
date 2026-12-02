# Fortnite Locker

Item shop, cosmetics browser, player stats, news, and your own locker imported from Epic Games.

- `web/` — Angular 22 + Tailwind 4 frontend
- `server/` — Node 24 + Express backend (TypeScript run directly by Node, no build step). It holds the fortnite-api.com key, caches API responses, and handles the Epic locker import.

## Run it

```sh
# 1. backend (http://localhost:3000)
cd server
npm install
# put your key from https://dash.fortnite-api.com/ into server/.env (only needed for stats)
npm run dev

# 2. frontend (http://localhost:4200, proxies /api to the backend)
cd web
npm install
npm start
```

`npm test` in `server/` runs the locker id-matching test, and `npm run check` type-checks it.

## Locker import (how it works)

Epic doesn't offer a public OAuth scope for Fortnite inventories, so this uses the same unofficial flow as other community tools:

1. "Log in with Epic Games" opens `epicgames.com/id/api/redirect` for Epic's Fortnite PC client, which shows an `authorizationCode`.
2. You paste the code. The server exchanges it for a token, calls the Fortnite MCP `QueryProfile` (`athena` profile), and **revokes the token right away**.
3. Only the owned cosmetic ids (plus display name) go back to the browser, which keeps them in `localStorage`. Nothing is stored on the server.

This isn't an official API and may break, or go against Epic's terms, at any time. Only Battle Royale cosmetics (the `athena` profile) are imported.
