# Fortnite Locker

Item shop, cosmetics browser, player stats, news, sprites, and your own locker imported from Epic Games.

- `web/`: Angular 22 + Tailwind 4 frontend. In production it's a static site on GitHub Pages.
- `server/`: Node 24 + Express API (TypeScript run directly by Node, no build step). It holds the fortnite-api.com key, caches API responses, handles the Epic import, and stores the locker and sprites in Azure SQL. In production it runs on Azure App Service.

What lives where:
- **Azure SQL:** your locker (owned cosmetic ids) and sprites (status, names, uploaded images).
- **Not in the database:** shop, cosmetics, news and stats. They're fetched from fortnite-api.com and cached in memory, since copying them would only go stale.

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

For a throwaway local database you can use Docker. Create the `fortnite` database once (with `sqlcmd` or Azure Data Studio); the tables are created automatically on first use.

```sh
docker run -d --name fortnite-sql -e ACCEPT_EULA=Y -e "MSSQL_SA_PASSWORD=Local_Dev_Pw_123!" -p 14333:1433 mcr.microsoft.com/mssql/server:2022-latest
# AZURE_SQL_CONNECTION_STRING=Server=localhost,14333;Database=fortnite;User Id=sa;Password=Local_Dev_Pw_123!;Encrypt=true;TrustServerCertificate=true
```

In `server/`, `npm test` runs the profile-parsing tests and `npm run check` type-checks.

## Admin

Visitors can only look. To import your locker or edit sprites:
1. Open **Admin** and enter `ADMIN_PASSWORD`. It's kept in that browser's localStorage.
2. The import form then appears on **My Locker**, and the edit controls on **Sprites**.

## Sprites

- **Mastered** is read from your Epic profile on every import. Each sprite variant of the current season has a mastery quest (`quest_s43_spritebackbling_<sprite>[_01|_02|_03]`), which is "Claimed" once that variant is mastered. Every quest exists from season start, so the import also brings in the full list of the season's sprites.
- **Found** isn't stored by Epic, so you tick it by hand. Mastered always counts as found.
- **Names and images** aren't in the profile either. Profiles only have codenames like `barreloffish`, so you set the names and upload the images in the Sprites page.
  - Variant labels default to Base / Fortune / Cursed / Gold. Gold for `_03` is a guess, so you can edit it.
  - The official sprite art is on fortnite-api.com as the styles of the "Sprite Mastery Strongbox" back bling (Cosmetics → search "Sprite Mastery").
- **Older seasons** aren't in the profile any more. Add their sprites by hand at the bottom of the Sprites page.

## Deploy

### 1. Database (Azure SQL)
- Create an Azure SQL Database. The serverless tier is fine; the API waits up to 60 s for it to wake up.
- Under the SQL **server**'s Networking, allow Azure services. Add your own IP too if you want to connect from your PC.
- Copy the ADO.NET connection string and fill in the password. It must contain `Encrypt=true`.

### 2. API (Azure App Service)
- Create a Linux Web App with runtime **Node 24 LTS**.
- Under Configuration > Environment variables, set:
  - `AZURE_SQL_CONNECTION_STRING`
  - `ADMIN_PASSWORD`: long and random
  - `FORTNITE_API_KEY`
  - `CORS_ORIGINS=https://<your-github-user>.github.io`
- To deploy from GitHub Actions with a publish profile:
  1. Turn on Configuration > General settings > **SCM Basic Auth Publishing**.
  2. Download the publish profile from the app's Overview.
- In the GitHub repo:
  - Add a **secret** `AZURE_WEBAPP_PUBLISH_PROFILE` (the file contents).
  - Add a **variable** `AZURE_WEBAPP_NAME`.
- `.github/workflows/api.yml` type-checks, tests and deploys `server/` on every push to `main` that touches it.

### 3. Site (GitHub Pages)
- Repo Settings > Pages > Source: **GitHub Actions**. On a free plan the repo must be public. Secrets only ever go into App Service settings and GitHub secrets; `server/.env` is gitignored.
- Add a repository **variable** `API_URL=https://<your-app>.azurewebsites.net`.
- `.github/workflows/pages.yml` builds `web/` with that API URL and publishes it to `https://<user>.github.io/<repo>/`.

Both workflows run on pushes that touch `web/` or `server/`. For the first deploy, start them by hand: Actions > workflow > Run workflow.

## Locker import (how it works)

Epic doesn't offer a public OAuth scope for Fortnite inventories, so this uses the same unofficial flow as other community tools:

1. "Log in with Epic Games" opens Epic's login, then `epicgames.com/id/api/redirect` for Epic's Fortnite PC client, which shows an `authorizationCode`.
2. You paste the code. The API exchanges it for a token, calls the Fortnite MCP `QueryProfile` (`athena` profile), and **revokes the token right away**.
3. The owned cosmetic ids and sprite mastery are saved to the database. Tokens are never stored.

The code gives full access to the Epic account, which is why only the admin can import. This isn't an official API and may break, or go against Epic's terms, at any time. Only Battle Royale cosmetics (the `athena` profile) are imported.

### ⚠️ Use at your own risk

Sending your authorization code to this server is **entirely at your own risk**. Until the token is revoked, whoever runs the server could use it to act on your Epic account. Using Epic's unofficial login may go against Epic's terms of service and could get the account flagged or banned. This project comes with no warranty, and the author isn't responsible for anything that happens to your account. Only send a code to a server you run yourself or fully trust. The import form makes you tick a checkbox confirming this before it sends anything.
