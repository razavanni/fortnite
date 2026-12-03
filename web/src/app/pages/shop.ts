import { DatePipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, computed, inject } from '@angular/core';
import { Shop as ShopData, ShopEntry, rarityClass } from '../api';
import { LocalData } from '../local-data';

@Component({
  imports: [DatePipe],
  template: `
    @if (shop.isLoading()) {
      <p class="text-slate-400">Loading item shop…</p>
    } @else if (shop.error()) {
      <p class="text-red-400">Could not load the item shop.</p>
    } @else if (shop.value(); as data) {
      <h1 class="mb-6 text-2xl font-black">Item Shop · {{ data.date | date: 'mediumDate' }}</h1>
      @for (section of sections(); track section[0]) {
        <h2 class="mt-8 mb-3 text-lg font-bold">{{ section[0] }}</h2>
        <div class="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
          @for (e of section[1]; track e.offerId) {
            <div
              class="relative overflow-hidden rounded-lg bg-linear-to-b {{ rarityClass(e.rarity) }}"
            >
              <img
                [src]="e.image"
                [alt]="e.name"
                loading="lazy"
                class="aspect-square w-full object-cover"
              />
              @if (e.banner) {
                <span
                  class="absolute top-1 left-1 rounded bg-yellow-300 px-1.5 text-xs font-bold text-black"
                >
                  {{ e.banner }}
                </span>
              }
              @if (isOwned(e)) {
                <span
                  class="absolute top-1 right-1 rounded bg-green-500 px-1.5 text-xs font-bold text-black"
                >
                  Owned
                </span>
              }
              <div class="bg-black/70 px-2 py-1.5">
                <div class="truncate text-sm font-semibold">{{ e.name }}</div>
                <div class="flex items-center gap-1 text-sm">
                  <img [src]="data.vbuckIcon" alt="V-Bucks" class="size-4" />
                  {{ e.price }}
                  @if (e.regularPrice > e.price) {
                    <span class="text-xs text-slate-400 line-through">{{ e.regularPrice }}</span>
                  }
                </div>
              </div>
            </div>
          }
        </div>
      }
    }
  `,
})
export default class Shop {
  private localData = inject(LocalData);
  protected rarityClass = rarityClass;
  protected shop = httpResource<ShopData>(() => '/api/shop');

  /** Entries grouped by section, in the order the API returns them. */
  protected sections = computed(() => {
    const groups = new Map<string, ShopEntry[]>();
    for (const e of this.shop.value()?.entries ?? [])
      groups.set(e.section, [...(groups.get(e.section) ?? []), e]);
    return [...groups];
  });

  protected isOwned(e: ShopEntry) {
    const owned = this.localData.owned();
    return e.itemIds.length > 0 && e.itemIds.every((id) => owned.has(id));
  }
}
