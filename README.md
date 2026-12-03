# Fortnite Locker

Item shop, cosmetics browser, player stats, news, sprites, and your own locker imported from Epic Games.

- `web/`: Angular 22 + Tailwind 4 frontend. In production it's a static site on GitHub Pages.
- `server/`: small, stateless Node 24 + Express API (TypeScript run directly by Node, no build step). It holds the fortnite-api.com key, caches API responses and handles the Epic import. It stores nothing. In production it runs on Azure App Service.

What lives where:
- **The browser's localStorage:** your locker (owned cosmetic ids) and sprites (status, names, images). Each browser has its own copy, and clearing site data wipes it.
- **Not stored at all:** shop, cosmetics, news and stats. The API fetches them from fortnite-api.com and caches them in memory.

The API is still needed because Epic's login API can't be called from a browser (no CORS, and it needs a client secret), and the stats endpoint needs the fortnite-api key, which would be public if it were in the site.

## Run it locally

```sh
# 1. API (http://localhost:3000). Fill in server/.env first (see server/.env.example)
cd server
npm install
npm run dev

# 2. site (http://localhost:4200, proxies /api to the API)
cd web
npm install
npm start
```

In `server/`, `npm test` runs the profile-parsing tests and `npm run check` type-checks.

## Sprites

- **Mastered** is read from your Epic profile on every import. Each sprite variant of the current season has a mastery quest (`quest_s43_spritebackbling_<sprite>[_01|_02|_03]`), which is "Claimed" once that variant is mastered. Every quest exists from season start, so the import also brings in the full list of the season's sprites.
- **Found** isn't stored by Epic, so you tick it by hand. Mastered always counts as found.
- **Names and images** aren't in the profile either. Profiles only have codenames like `barreloffish`, so you set the names and upload the images in the Sprites page. Images are scaled down to 256 px WebP so they fit in localStorage (about 5 MB per site).
  - Variant labels default to Base / Fortune / Cursed / Gold. Gold for `_03` is a guess, so you can edit it.
  - The official sprite art is on fortnite-api.com as the styles of the "Sprite Mastery Strongbox" back bling (Cosmetics → search "Sprite Mastery").
- **Older seasons** aren't in the profile any more. Add their sprites by hand at the bottom of the Sprites page.

## Deploy

### 1. API (Azure App Service)
- Create a Linux Web App with runtime **Node 24 LTS**.
- Under Configuration > Environment variables, set:
  - `FORTNITE_API_KEY`
  - `CORS_ORIGINS=https://<your-github-user>.github.io`
- To deploy from GitHub Actions with a publish profile:
  1. Turn on Configuration > General settings > **SCM Basic Auth Publishing**.
  2. Download the publish profile from the app's Overview.
- In the GitHub repo:
  - Add a **secret** `AZURE_WEBAPP_PUBLISH_PROFILE` (the file contents).
  - Add a **variable** `AZURE_WEBAPP_NAME`.
- `.github/workflows/api.yml` type-checks, tests and deploys `server/` on every push to `main` that touches it.

### 2. Site (GitHub Pages)
- Repo Settings > Pages > Source: **GitHub Actions**. On a free plan the repo must be public. Secrets only ever go into App Service settings and GitHub secrets; `server/.env` is gitignored.
- Add a repository **variable** `API_URL=https://<your-app>.azurewebsites.net`.
- `.github/workflows/pages.yml` builds `web/` with that API URL and publishes it to `https://<user>.github.io/<repo>/`.

Both workflows run on pushes that touch `web/` or `server/`. For the first deploy, start them by hand: Actions > workflow > Run workflow.

## Locker import (how it works)

Epic doesn't offer a public OAuth scope for Fortnite inventories, so this uses the same unofficial flow as other community tools:

1. "Log in with Epic Games" opens Epic's login, then `epicgames.com/id/api/redirect` for Epic's Fortnite PC client, which shows an `authorizationCode`.
2. You paste the code. The API exchanges it for a token, calls the Fortnite MCP `QueryProfile` (`athena` profile), and **revokes the token right away**.
3. The API sends back the owned cosmetic ids and sprite mastery, and the site saves them in localStorage. Nothing is stored on the server, tokens included.

The code gives full access to the Epic account while the token is alive. This isn't an official API and may break, or go against Epic's terms, at any time. Only Battle Royale cosmetics (the `athena` profile) are imported.

### ⚠️ Use at your own risk

Sending your authorization code to this server is **entirely at your own risk**. Until the token is revoked, whoever runs the server could use it to act on your Epic account. Using Epic's unofficial login may go against Epic's terms of service and could get the account flagged or banned. This project comes with no warranty, and the author isn't responsible for anything that happens to your account. Only send a code to a server you run yourself or fully trust. The import form makes you tick a checkbox confirming this before it sends anything.
