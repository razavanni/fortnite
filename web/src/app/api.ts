import { HttpClient, HttpErrorResponse, httpResource } from '@angular/common/http';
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
}

const LOCKER_KEY = 'locker';

@Injectable({ providedIn: 'root' })
export class Api {
  private http = inject(HttpClient);

  // Root service, so the 5 MB cosmetics list is fetched once per page load and shared.
  readonly cosmetics = httpResource<Cosmetic[]>(() => '/api/cosmetics', { defaultValue: [] });

  readonly locker = signal<Locker | null>(readLocker());
  readonly owned = computed(() => new Set(this.locker()?.owned ?? []));

  async importLocker(code: string) {
    const locker = await firstValueFrom(this.http.post<Locker>('/api/locker', { code }));
    this.locker.set(locker);
    try {
      localStorage.setItem(LOCKER_KEY, JSON.stringify(locker));
    } catch {}
  }

  forgetLocker() {
    this.locker.set(null);
    try {
      localStorage.removeItem(LOCKER_KEY);
    } catch {}
  }
}

function readLocker(): Locker | null {
  try {
    return JSON.parse(localStorage.getItem(LOCKER_KEY) ?? 'null');
  } catch {
    return null;
  }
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

export const rarityClass = (rarity: string | null) => RARITY[rarity ?? ''] ?? 'from-slate-600 to-slate-800';
