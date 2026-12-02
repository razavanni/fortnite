import {
  HttpClient,
  HttpErrorResponse,
  type HttpInterceptorFn,
  httpResource,
} from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

export interface Cosmetic {
  id: string; // lowercased, matches Locker.owned
  name: string;
  description: string;
  type: string;
  typeName: string;
  rarity: string;
  rarityName: string;
  set: string | null;
  image: string;
  added: string;
}

export interface ShopEntry {
  offerId: string;
  section: string;
  name: string;
  image: string;
  rarity: string | null;
  price: number;
  regularPrice: number;
  banner: string | null;
  outDate: string;
  itemIds: string[];
}

export interface Shop {
  date: string;
  vbuckIcon: string;
  entries: ShopEntry[];
}

export interface Locker {
  displayName: string;
  owned: string[];
  importedAt: string;
}

export interface Sprite {
  id: string;
  season: number;
  code: string;
  variant: string;
  name: string | null;
  variantName: string | null;
  found: boolean;
  mastered: boolean;
  imageVersion: number | null;
}

// Set at build time for GitHub Pages (ng build --define "API_URL='https://…'"); empty in dev, where the proxy serves /api.
declare const API_URL: string | undefined;
export const API_BASE = typeof API_URL === 'string' ? API_URL.replace(/\/$/, '') : '';

const ADMIN_KEY = 'adminPassword';

/** Points /api calls at the API host and sends the admin password when logged in. */
export const apiInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith('/api/')) return next(req);
  const password = inject(Api).adminPassword();
  return next(
    req.clone({
      url: API_BASE + req.url,
      setHeaders: password ? { Authorization: `Bearer ${password}` } : {},
    }),
  );
};

@Injectable({ providedIn: 'root' })
export class Api {
  private http = inject(HttpClient);

  // Root service, so the 5 MB cosmetics list is fetched once per page load and shared.
  readonly cosmetics = httpResource<Cosmetic[]>(() => '/api/cosmetics', { defaultValue: [] });
  /** value() throws while the resource is in an error state, so read this instead */
  readonly cosmeticList = computed(() => (this.cosmetics.hasValue() ? this.cosmetics.value() : []));

  readonly lockerResource = httpResource<Locker | null>(() => '/api/locker');
  readonly locker = computed(() =>
    this.lockerResource.hasValue() ? this.lockerResource.value() : null,
  );
  readonly owned = computed(() => new Set(this.locker()?.owned ?? []));

  readonly adminPassword = signal(readStorage(ADMIN_KEY));

  async importLocker(code: string) {
    await firstValueFrom(this.http.post<Locker>('/api/locker', { code }));
    this.lockerResource.reload();
  }

  async login(password: string) {
    this.adminPassword.set(password);
    try {
      await firstValueFrom(this.http.get('/api/admin'));
      writeStorage(ADMIN_KEY, password);
    } catch (err) {
      this.adminPassword.set('');
      throw err;
    }
  }

  logout() {
    this.adminPassword.set('');
    writeStorage(ADMIN_KEY, '');
  }
}

function readStorage(key: string) {
  try {
    return localStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
}

function writeStorage(key: string, value: string) {
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch {}
}

export function errorMessage(err: unknown): string {
  if (err instanceof HttpErrorResponse) return err.error?.error ?? err.message;
  return String(err ?? 'Something went wrong');
}

const RARITY: Record<string, string> = {
  common: 'from-slate-400 to-slate-600',
  uncommon: 'from-green-500 to-green-800',
  rare: 'from-sky-500 to-blue-800',
  epic: 'from-purple-500 to-purple-900',
  legendary: 'from-orange-400 to-orange-800',
  mythic: 'from-yellow-400 to-amber-700',
  exotic: 'from-cyan-300 to-teal-700',
  marvel: 'from-red-500 to-red-900',
  dc: 'from-blue-600 to-indigo-950',
  icon: 'from-teal-400 to-cyan-800',
  gaminglegends: 'from-indigo-500 to-violet-950',
  starwars: 'from-zinc-600 to-black',
  dark: 'from-fuchsia-600 to-purple-950',
  frozen: 'from-sky-200 to-sky-600',
  lava: 'from-orange-500 to-rose-900',
  shadow: 'from-neutral-500 to-neutral-900',
  slurp: 'from-cyan-400 to-blue-700',
};

export const rarityClass = (rarity: string | null) =>
  RARITY[rarity ?? ''] ?? 'from-slate-600 to-slate-800';
