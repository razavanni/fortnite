import compression from 'compression';
import express, { type ErrorRequestHandler, type RequestHandler } from 'express';
import { createHash, timingSafeEqual } from 'node:crypto';
import * as db from './db.ts';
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
      'Access-Control-Allow-Headers': 'Authorization, Content-Type',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE',
      Vary: 'Origin',
    });
  }
  if (req.method === 'OPTIONS') return void res.sendStatus(204);
  next();
});
app.use(compression());
app.use(express.json());

const sha256 = (s: string) => createHash('sha256').update(s).digest();
const requireAdmin: RequestHandler = (req, _res, next) => {
  const password = process.env.ADMIN_PASSWORD;
  if (!password) throw new HttpError(503, 'ADMIN_PASSWORD is not set on the server');
  const given = req.headers.authorization?.replace(/^Bearer /, '') ?? '';
  if (!timingSafeEqual(sha256(given), sha256(password))) throw new HttpError(401, 'Wrong admin password');
  next();
};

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

app.get('/api/locker', async (_req, res) => {
  res.json(await db.getLocker());
});

app.post('/api/locker', requireAdmin, async (req, res) => {
  const code = String(req.body?.code ?? '').trim();
  if (!/^[A-Za-z0-9]{16,64}$/.test(code)) throw new HttpError(400, 'That does not look like an authorization code');
  const { accountId, displayName, owned, sprites } = await importLocker(code);
  await db.saveImport(accountId, displayName, owned, sprites);
  res.json(await db.getLocker());
});

app.get('/api/admin', requireAdmin, (_req, res) => {
  res.json({ ok: true });
});

app.get('/api/sprites', async (_req, res) => {
  res.json(await db.listSprites());
});

const optionalText = (v: unknown, max: number) => {
  if (v === undefined || v === null) return v;
  if (typeof v !== 'string' || v.length > max) throw new HttpError(400, `Expected text up to ${max} characters`);
  return v.trim() || null;
};
const optionalBool = (v: unknown) => {
  if (v !== undefined && typeof v !== 'boolean') throw new HttpError(400, 'Expected true or false');
  return v;
};

app.post('/api/sprites', requireAdmin, async (req, res) => {
  const season = Number(req.body?.season);
  const code = String(req.body?.code ?? '').trim().toLowerCase();
  const variant = String(req.body?.variant ?? '').trim();
  if (!Number.isInteger(season) || season < 1 || !/^[a-z0-9]{1,60}$/.test(code) || !/^\d{0,2}$/.test(variant)) {
    throw new HttpError(400, 'Need a season number, a code (a-z, 0-9) and an optional 2-digit variant');
  }
  const id = `s${season}_${code}${variant && '_' + variant}`;
  await db.createSprite({ id, season, code, variant });
  res.status(201).json({ id });
});

app.patch('/api/sprites/:id', requireAdmin, async (req, res) => {
  const b = req.body ?? {};
  await db.updateSprite(String(req.params.id), {
    name: optionalText(b.name, 200),
    variantName: optionalText(b.variantName, 50),
    found: optionalBool(b.found),
    mastered: optionalBool(b.mastered),
  });
  res.sendStatus(204);
});

app.delete('/api/sprites/:id', requireAdmin, async (req, res) => {
  await db.deleteSprite(String(req.params.id));
  res.sendStatus(204);
});

// no SVG: it can carry scripts
const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
app.put('/api/sprites/:id/image', requireAdmin, express.raw({ type: IMAGE_TYPES, limit: '2mb' }), async (req, res) => {
  if (!Buffer.isBuffer(req.body) || !req.body.length) throw new HttpError(400, 'Send a PNG, JPEG, WebP or GIF up to 2 MB');
  await db.setSpriteImage(String(req.params.id), req.body, req.headers['content-type']!);
  res.sendStatus(204);
});

app.get('/api/sprites/:id/image', async (req, res) => {
  const img = await db.getSpriteImage(String(req.params.id));
  if (!img) throw new HttpError(404, 'No image');
  // the page links images with ?v=<upload time>, so they can be cached forever
  res.set({ 'Content-Type': img.image_type, 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' });
  res.send(img.image);
});

app.use(((err, _req, res, _next) => {
  const status = err instanceof HttpError ? err.status : 500;
  if (status >= 500) console.error(err.message);
  res.status(status).json({ error: err.message });
}) satisfies ErrorRequestHandler);

const port = Number(process.env.PORT ?? 3000);
app.listen(port, () => console.log(`API on http://localhost:${port}`));
