const cache = new Map<string, { expires: number; value: Promise<unknown> }>();

// shortcut: in-memory cache, lost on restart; swap for Redis if you run several instances.
export function cached<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && hit.expires > Date.now()) return hit.value as Promise<T>;
  const value = load();
  cache.set(key, { expires: Date.now() + ttlMs, value });
  value.catch(() => cache.delete(key)); // don't cache failures
  return value;
}

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function fnApi<T = any>(path: string, params: Record<string, string> = {}): Promise<T> {
  const url = `https://fortnite-api.com${path}?${new URLSearchParams(params)}`;
  const key = process.env.FORTNITE_API_KEY;
  const res = await fetch(url, { headers: key ? { Authorization: key } : {} });
  const body = await res.json().catch(() => ({}));
  if (body.status !== 200) throw new HttpError(body.status ?? res.status, body.error ?? res.statusText);
  return body.data;
}
