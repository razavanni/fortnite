import compression from 'compression';
import express, { type ErrorRequestHandler } from 'express';
import { LOGIN_URL, importLocker } from './epic.ts';
import { HttpError, cached, fnApi } from './fortnite-api.ts';

const MIN = 60_000;
const app = express();

// first, so error responses are readable cross-origin too (the site is on GitHub Pages, the API elsewhere)
const ALLOWED_ORIGINS = (process.env.CORS_ORIGINS ?? '').split(',').map((o) => o.trim()).filter(Boolean);
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && ALLOWED_ORIGINS.includes(origin)) {
    res.set({
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Allow-Methods': 'GET, POST',
      Vary: 'Origin',
    });
  }
  if (req.method === 'OPTIONS') return void res.sendStatus(204);
  next();
});
app.use(compression());
app.use(express.json());

app.get('/api/cosmetics', async (_req, res) => {
  res.json(
    await cached('cosmetics', 360 * MIN, async () => {
      const all = await fnApi<any[]>('/v2/cosmetics/br');
      // per-item type.displayValue is noisy ("null", joke names), so label each type by its most common one
      const counts: Record<string, Record<string, number>> = {};
      for (const { type } of all) (counts[type.value] ??= {})[type.displayValue] = (counts[type.value][type.displayValue] ?? 0) + 1;
      const typeNames = Object.fromEntries(
        Object.entries(counts).map(([type, names]) => [type, Object.entries(names).sort((a, b) => b[1] - a[1])[0][0]]),
      );
      return all
        .map((c) => ({
          id: c.id.toLowerCase(),
          name: c.name,
          description: c.description,
          type: c.type.value,
          typeName: typeNames[c.type.value],
          rarity: c.rarity.value,
          rarityName: c.rarity.displayValue,
          set: c.set?.value ?? null,
          image: c.images.smallIcon ?? c.images.icon,
          added: c.added,
        }))
        .sort((a, b) => b.added.localeCompare(a.added));
    }),
  );
});

app.get('/api/shop', async (_req, res) => {
  res.json(
    await cached('shop', 5 * MIN, async () => {
      const shop = await fnApi('/v2/shop');
      return {
        date: shop.date,
        vbuckIcon: shop.vbuckIcon,
        // layout.index is the in-game section order
        entries: shop.entries.sort((a: any, b: any) => (a.layout?.index ?? 999) - (b.layout?.index ?? 999)).map((e: any) => {
          const items = [...(e.brItems ?? []), ...(e.tracks ?? []), ...(e.instruments ?? []), ...(e.cars ?? [])];
          const first = items[0] ?? {};
          return {
            offerId: e.offerId,
            section: e.layout?.name ?? 'Other',
            name: e.bundle?.name ?? first.name ?? first.title ?? e.devName,
            image:
              e.newDisplayAsset?.renderImages?.[0]?.image ??
              e.bundle?.image ??
              first.images?.featured ??
              first.images?.icon ??
              first.images?.large ??
              first.albumArt,
            rarity: first.rarity?.value ?? null,
            price: e.finalPrice,
            regularPrice: e.regularPrice,
            banner: e.banner?.value ?? null,
            outDate: e.outDate,
            itemIds: (e.brItems ?? []).map((i: any) => i.id.toLowerCase()),
          };
        }),
      };
    }),
  );
});

app.get('/api/news', async (_req, res) => {
  res.json(await cached('news', 10 * MIN, () => fnApi('/v2/news/br')));
});

const ACCOUNT_TYPES = ['epic', 'psn', 'xbl'];
const TIME_WINDOWS = ['lifetime', 'season'];
app.get('/api/stats', async (req, res) => {
  const name = String(req.query.name ?? '').trim();
  const accountType = String(req.query.accountType ?? 'epic');
  const timeWindow = String(req.query.timeWindow ?? 'lifetime');
  if (!name || name.length > 64 || !ACCOUNT_TYPES.includes(accountType) || !TIME_WINDOWS.includes(timeWindow)) {
    throw new HttpError(400, 'Invalid name, accountType or timeWindow');
  }
  if (!process.env.FORTNITE_API_KEY) throw new HttpError(500, 'FORTNITE_API_KEY is not set in server/.env');
  const params = { name, accountType, timeWindow };
  res.json(await cached(`stats:${JSON.stringify(params)}`, 2 * MIN, () => fnApi('/v2/stats/br/v2', params)));
});

app.get('/api/locker/login', (_req, res) => res.redirect(LOGIN_URL));

// stateless: the site keeps the result in the browser's localStorage
app.post('/api/locker', async (req, res) => {
  const code = String(req.body?.code ?? '').trim();
  if (!/^[A-Za-z0-9]{16,64}$/.test(code)) throw new HttpError(400, 'That does not look like an authorization code');
  res.json(await importLocker(code));
});

app.use(((err, _req, res, _next) => {
  const status = err instanceof HttpError ? err.status : 500;
  if (status >= 500) console.error(err.message);
  res.status(status).json({ error: err.message });
}) satisfies ErrorRequestHandler);

const port = Number(process.env.PORT ?? 3000);
app.listen(port, () => console.log(`API on http://localhost:${port}`));
