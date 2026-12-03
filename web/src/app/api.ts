import {
  HttpClient,
  HttpErrorResponse,
  type HttpInterceptorFn,
  httpResource,
} from '@angular/common/http';
import { Injectable, computed, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { LocalData, type LockerImport } from './local-data';

export interface Cosmetic {
  id: string; // lowercased, matches Locker.owned in local-data.ts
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

// Set at build time for GitHub Pages (ng build --define "API_URL='https://…'"); empty in dev, where the proxy serves /api.
declare const API_URL: string | undefined;
export const API_BASE = typeof API_URL === 'string' ? API_URL.replace(/\/$/, '') : '';

/** Points /api calls at the API host. */
export const apiInterceptor: HttpInterceptorFn = (req, next) =>
  next(req.url.startsWith('/api/') ? req.clone({ url: API_BASE + req.url }) : req);

@Injectable({ providedIn: 'root' })
export class Api {
  private http = inject(HttpClient);
  private data = inject(LocalData);

  // Root service, so the 5 MB cosmetics list is fetched once per page load and shared.
  readonly cosmetics = httpResource<Cosmetic[]>(() => '/api/cosmetics', { defaultValue: [] });
  /** value() throws while the resource is in an error state, so read this instead */
  readonly cosmeticList = computed(() => (this.cosmetics.hasValue() ? this.cosmetics.value() : []));

  /** The API reads the Epic profile and returns it; nothing is stored server-side. */
  async importLocker(code: string) {
    this.data.saveImport(
      await firstValueFrom(this.http.post<LockerImport>('/api/locker', { code })),
    );
  }
}

export function errorMessage(err: unknown): string {
  if (err instanceof HttpErrorResponse) return err.error?.error ?? err.message;
  if (err instanceof DOMException && err.name === 'QuotaExceededError') {
    return "This browser's storage is full. Try a smaller image or delete some.";
  }
  if (err instanceof Error) return err.message;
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
