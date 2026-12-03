import { Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { Api, rarityClass } from '../api';
import { LocalData } from '../local-data';

const PAGE = 120;

@Component({
  template: `
    <div class="mb-4 flex flex-wrap gap-2">
      <input
        class="min-w-48 flex-1 rounded-md bg-white/10 px-3 py-2 text-sm"
        placeholder="Search cosmetics…"
        aria-label="Search cosmetics"
        [value]="search()"
        (input)="search.set($any($event.target).value); limit.set(PAGE)"
      />
      <select
        class="rounded-md bg-slate-800 px-3 py-2 text-sm"
        aria-label="Type"
        (change)="type.set($any($event.target).value); limit.set(PAGE)"
      >
        <option value="">All types</option>
        @for (t of types(); track t) {
          <option [value]="t">{{ t }}</option>
        }
      </select>
      <select
        class="rounded-md bg-slate-800 px-3 py-2 text-sm"
        aria-label="Rarity"
        (change)="rarity.set($any($event.target).value); limit.set(PAGE)"
      >
        <option value="">All rarities</option>
        @for (r of rarities(); track r) {
          <option [value]="r">{{ r }}</option>
        }
      </select>
      @if (data.locker()) {
        <select
          class="rounded-md bg-slate-800 px-3 py-2 text-sm"
          aria-label="Owned"
          [value]="ownedFilter()"
          (change)="ownedFilter.set($any($event.target).value); limit.set(PAGE)"
        >
          <option value="all">Owned &amp; missing</option>
          <option value="yes">Owned</option>
          <option value="no">Missing</option>
        </select>
      }
    </div>

    @if (api.cosmetics.isLoading()) {
      <p class="text-slate-400">Loading cosmetics…</p>
    } @else if (api.cosmetics.error()) {
      <p class="text-red-400">Could not load cosmetics.</p>
    } @else {
      <p class="mb-3 text-sm text-slate-400">{{ filtered().length }} items</p>
      <div class="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-8">
        @for (c of filtered().slice(0, limit()); track c.id) {
          @let missing = !!data.locker() && !owned().has(c.id);
          <div
            class="relative overflow-hidden rounded-lg bg-linear-to-b {{ rarityClass(c.rarity) }}"
            [class.grayscale]="missing"
            [class.opacity-50]="missing"
            [title]="
              c.name + ' · ' + c.rarityName + ' ' + c.typeName + (c.set ? ' · ' + c.set : '')
            "
          >
            <img
              [src]="c.image"
              [alt]="c.name"
              loading="lazy"
              class="aspect-square w-full object-contain"
            />
            @if (owned().has(c.id)) {
              <span
                class="absolute top-1 right-1 rounded bg-green-500 px-1.5 text-xs font-bold text-black"
                >✓</span
              >
            }
            <div class="truncate bg-black/60 px-2 py-1 text-xs font-semibold">{{ c.name }}</div>
          </div>
        }
      </div>
      @if (filtered().length > limit()) {
        <button
          class="mx-auto mt-6 block rounded-md bg-white/10 px-4 py-2 text-sm hover:bg-white/20"
          (click)="limit.set(limit() + PAGE)"
        >
          Load more
        </button>
      }
    }
  `,
})
export default class Cosmetics {
  protected api = inject(Api);
  protected data = inject(LocalData);
  protected rarityClass = rarityClass;
  protected PAGE = PAGE;

  /** ?owned=yes|no, set by the locker page links */
  readonly ownedParam = input<string>(undefined, { alias: 'owned' });

  protected search = signal('');
  protected type = signal('');
  protected rarity = signal('');
  protected ownedFilter = linkedSignal(() => this.ownedParam() ?? 'all');
  protected limit = signal(PAGE);
  protected owned = this.data.owned;

  protected types = computed(() =>
    [...new Set(this.api.cosmeticList().map((c) => c.typeName))].sort(),
  );
  protected rarities = computed(() =>
    [...new Set(this.api.cosmeticList().map((c) => c.rarityName))].sort(),
  );

  protected filtered = computed(() => {
    const q = this.search().trim().toLowerCase();
    const [type, rarity, ownedFilter, mine] = [
      this.type(),
      this.rarity(),
      this.ownedFilter(),
      this.owned(),
    ];
    const byOwned = !!this.data.locker() && ownedFilter !== 'all';
    return this.api
      .cosmeticList()
      .filter(
        (c) =>
          (!q || c.name.toLowerCase().includes(q)) &&
          (!type || c.typeName === type) &&
          (!rarity || c.rarityName === rarity) &&
          (!byOwned || mine.has(c.id) === (ownedFilter === 'yes')),
      );
  });
}
