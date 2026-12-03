import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { errorMessage } from '../api';
import { LocalData, Sprite, SpritePatch } from '../local-data';

type Status = 'mastered' | 'found' | 'missing';
const statusOf = (s: Sprite): Status => (s.mastered ? 'mastered' : s.found ? 'found' : 'missing');

@Component({
  template: `
    <h1 class="mb-2 text-2xl font-black">Sprites</h1>
    <p class="mb-6 text-sm text-slate-400">
      Mastered comes from the Epic import. Found is set by hand, since Epic only records mastery.
    </p>

    @if (list().length) {
      <div class="mb-4 flex flex-wrap items-center gap-2">
        <select
          class="rounded-md bg-slate-800 px-3 py-2 text-sm"
          aria-label="Season"
          (change)="season.set(+$any($event.target).value)"
        >
          @for (s of seasons(); track s) {
            <!-- [selected] per option: a [value] on the select can land before new options render -->
            <option [value]="s" [selected]="s === season()">Season {{ s }}</option>
          }
        </select>
        <select
          class="rounded-md bg-slate-800 px-3 py-2 text-sm"
          aria-label="Status"
          (change)="status.set($any($event.target).value)"
        >
          <option value="">All</option>
          <option value="mastered">Mastered</option>
          <option value="found">Found, not mastered</option>
          <option value="missing">Not found</option>
        </select>
        <p class="ml-auto text-sm">
          <span class="font-bold text-amber-300">{{ counts().mastered }} mastered</span> ·
          <span class="font-bold text-green-400">{{ counts().found }} found</span> ·
          <span class="text-slate-400">{{ counts().missing }} not found</span> ·
          {{ counts().total }} total
        </p>
      </div>
      <div class="grid gap-4 lg:grid-cols-2">
        @for (group of groups(); track group.code) {
          <section class="rounded-lg bg-white/5 p-4">
            <input
              class="mb-3 rounded-md bg-white/10 px-2 py-1 font-bold"
              [value]="group.name ?? ''"
              [placeholder]="group.code"
              aria-label="Sprite name"
              (change)="patch(group.variants[0], { name: $any($event.target).value })"
            />
            <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
              @for (s of group.variants; track s.id) {
                @let st = statusOf(s);
                <div
                  class="overflow-hidden rounded-lg border-2"
                  [class.border-amber-300]="st === 'mastered'"
                  [class.border-green-500]="st === 'found'"
                  [class.border-transparent]="st === 'missing'"
                >
                  <div
                    class="relative aspect-square bg-slate-800"
                    [class.grayscale]="st === 'missing'"
                    [class.opacity-50]="st === 'missing'"
                  >
                    @if (s.image) {
                      <img
                        [src]="s.image"
                        [alt]="(group.name ?? group.code) + ' ' + (s.variantName ?? '')"
                        loading="lazy"
                        class="size-full object-contain"
                      />
                    } @else {
                      <span class="absolute inset-0 grid place-items-center text-xs text-slate-500">
                        No image
                      </span>
                    }
                    <span
                      class="absolute top-1 right-1 rounded px-1.5 text-xs font-bold"
                      [class]="BADGE[st]"
                    >
                      {{ LABEL[st] }}
                    </span>
                  </div>
                  <div class="space-y-1 bg-black/40 p-2 text-sm">
                    <input
                      class="w-full rounded bg-white/10 px-2 py-0.5"
                      [value]="s.variantName ?? ''"
                      [placeholder]="s.variant || 'base'"
                      aria-label="Variant name"
                      (change)="patch(s, { variantName: $any($event.target).value })"
                    />
                    <label class="flex items-center gap-2">
                      <input
                        type="checkbox"
                        [checked]="s.found"
                        [disabled]="s.mastered"
                        (change)="patch(s, { found: $any($event.target).checked })"
                      />
                      Found
                    </label>
                    <label class="flex items-center gap-2">
                      <input
                        type="checkbox"
                        [checked]="s.mastered"
                        (change)="patch(s, { mastered: $any($event.target).checked })"
                      />
                      Mastered
                    </label>
                    <label class="block cursor-pointer text-xs text-yellow-300 underline">
                      {{ s.image ? 'Replace image' : 'Upload image' }}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        class="sr-only"
                        (change)="upload(s, $any($event.target))"
                      />
                    </label>
                    <button class="text-xs text-red-400 underline" (click)="remove(s)">
                      Delete
                    </button>
                  </div>
                </div>
              }
            </div>
          </section>
        }
      </div>
    } @else {
      <p class="text-slate-400">No sprites yet — import your locker or add one below.</p>
    }
    @if (error()) {
      <p class="mt-4 text-sm text-red-400">{{ error() }}</p>
    }

    <form
      class="mt-8 flex flex-wrap items-end gap-2 rounded-lg bg-white/5 p-4"
      (submit)="$event.preventDefault(); create(newSeason.value, newCode.value, newVariant.value)"
    >
      <h2 class="w-full font-bold">Add a sprite by hand</h2>
      <input
        #newSeason
        type="number"
        min="1"
        class="w-28 rounded-md bg-white/10 px-3 py-2 text-sm"
        placeholder="Season"
        aria-label="Season"
        required
      />
      <input
        #newCode
        class="flex-1 rounded-md bg-white/10 px-3 py-2 text-sm"
        placeholder="Code, e.g. water"
        aria-label="Code"
        required
      />
      <input
        #newVariant
        class="w-36 rounded-md bg-white/10 px-3 py-2 text-sm"
        placeholder="Variant, e.g. 01"
        aria-label="Variant"
      />
      <button class="rounded-md bg-yellow-300 px-4 py-2 text-sm font-bold text-black">Add</button>
    </form>
  `,
})
export default class SpritesPage {
  private data = inject(LocalData);
  protected statusOf = statusOf;
  protected error = signal('');
  protected BADGE = {
    mastered: 'bg-amber-300 text-black',
    found: 'bg-green-500 text-black',
    missing: 'bg-slate-600 text-white',
  };
  protected LABEL = { mastered: 'Mastered', found: 'Found', missing: 'Not found' };

  protected list = this.data.sprites;

  protected seasons = computed(() =>
    [...new Set(this.list().map((s) => s.season))].sort((a, b) => b - a),
  );
  // keep the chosen season across edits, falling back to the newest
  protected season = linkedSignal<number[], number>({
    source: this.seasons,
    computation: (seasons, prev) =>
      prev && seasons.includes(prev.value) ? prev.value : (seasons[0] ?? 0),
  });
  protected status = signal<Status | ''>('');

  private inSeason = computed(() => this.list().filter((s) => s.season === this.season()));

  protected counts = computed(() => {
    const c = { mastered: 0, found: 0, missing: 0, total: this.inSeason().length };
    for (const s of this.inSeason()) c[statusOf(s)]++;
    return c;
  });

  protected groups = computed(() => {
    const groups = new Map<string, { code: string; name: string | null; variants: Sprite[] }>();
    for (const s of this.inSeason()) {
      if (this.status() && statusOf(s) !== this.status()) continue;
      const g = groups.get(s.code) ?? { code: s.code, name: s.name, variants: [] };
      g.variants.push(s);
      groups.set(s.code, g);
    }
    return [...groups.values()].sort((a, b) => (a.name ?? a.code).localeCompare(b.name ?? b.code));
  });

  protected patch(s: Sprite, patch: SpritePatch) {
    if (patch.name !== undefined) patch.name = patch.name?.trim() || null;
    if (patch.variantName !== undefined) patch.variantName = patch.variantName?.trim() || null;
    this.run(() => this.data.updateSprite(s.id, patch));
  }

  protected async upload(s: Sprite, input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      const image = await thumbnail(file);
      this.run(() => this.data.updateSprite(s.id, { image }));
    } catch (err) {
      this.error.set(errorMessage(err));
    }
  }

  protected remove(s: Sprite) {
    if (!confirm(`Delete ${s.name ?? s.code} ${s.variantName ?? s.variant}?`)) return;
    this.run(() => this.data.deleteSprite(s.id));
  }

  protected create(season: string, code: string, variant: string) {
    const n = Number(season);
    code = code.trim().toLowerCase();
    variant = variant.trim();
    if (
      !Number.isInteger(n) ||
      n < 1 ||
      !/^[a-z0-9]{1,60}$/.test(code) ||
      !/^\d{0,2}$/.test(variant)
    ) {
      return this.error.set(
        'Need a season number, a code (a-z, 0-9) and an optional 2-digit variant',
      );
    }
    if (this.run(() => this.data.createSprite(n, code, variant))) this.season.set(n);
  }

  private run(change: () => void) {
    this.error.set('');
    try {
      change();
      return true;
    } catch (err) {
      this.error.set(errorMessage(err));
      return false;
    }
  }
}

const THUMBNAIL_PX = 256;

/** Scales an image down to a small WebP data URL, so many fit in localStorage (~5 MB). */
async function thumbnail(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error('That file is not an image this browser can read');
  });
  const scale = Math.min(1, THUMBNAIL_PX / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/webp', 0.85);
}
