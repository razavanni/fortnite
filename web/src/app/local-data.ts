import { Injectable, computed, signal } from '@angular/core';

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
  image: string | null; // data URL
}

/** What POST /api/locker returns. */
export interface LockerImport {
  displayName: string;
  owned: string[];
  sprites: Pick<Sprite, 'id' | 'season' | 'code' | 'variant' | 'variantName' | 'mastered'>[];
}

export type SpritePatch = Partial<
  Pick<Sprite, 'name' | 'variantName' | 'found' | 'mastered' | 'image'>
>;

/** A signal backed by a localStorage key. set() throws if the browser's storage is full. */
function persisted<T>(key: string, initial: T) {
  const value = signal<T>(read(key) ?? initial);
  return {
    value: value.asReadonly(),
    set(next: T) {
      localStorage.setItem(key, JSON.stringify(next));
      value.set(next);
    },
  };
}

function read<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

const bySeasonCodeVariant = (a: Sprite, b: Sprite) =>
  b.season - a.season || a.code.localeCompare(b.code) || a.variant.localeCompare(b.variant);

/** The locker and sprites, kept in this browser's localStorage. */
@Injectable({ providedIn: 'root' })
export class LocalData {
  private lockerStore = persisted<Locker | null>('locker', null);
  private spriteStore = persisted<Sprite[]>('sprites', []);

  readonly locker = this.lockerStore.value;
  readonly owned = computed(() => new Set(this.locker()?.owned ?? []));
  readonly sprites = this.spriteStore.value;

  saveImport({ displayName, owned, sprites }: LockerImport) {
    this.lockerStore.set({ displayName, owned, importedAt: new Date().toISOString() });
    // Epic only knows mastery; found stays a manual flag, but mastered implies found
    const byId = new Map(this.sprites().map((s) => [s.id, s]));
    for (const s of sprites) {
      const old = byId.get(s.id);
      byId.set(
        s.id,
        old
          ? { ...old, mastered: s.mastered, found: s.mastered || old.found }
          : { ...s, name: null, found: s.mastered, image: null },
      );
    }
    this.saveSprites([...byId.values()]);
  }

  createSprite(season: number, code: string, variant: string) {
    const id = `s${season}_${code}${variant && '_' + variant}`;
    if (this.sprites().some((s) => s.id === id)) throw new Error('Sprite already exists');
    const sprite: Sprite = {
      id,
      season,
      code,
      variant,
      name: null,
      variantName: null,
      found: false,
      mastered: false,
      image: null,
    };
    this.saveSprites([...this.sprites(), sprite]);
  }

  updateSprite(id: string, patch: SpritePatch) {
    const target = this.sprites().find((s) => s.id === id);
    if (!target) throw new Error('Sprite not found');
    this.saveSprites(
      this.sprites().map((s) => {
        // the name belongs to the sprite, so it's shared by all its variants
        const sameSprite = s.season === target.season && s.code === target.code;
        if (s.id !== id)
          return sameSprite && patch.name !== undefined ? { ...s, name: patch.name } : s;
        const next = { ...s, ...patch };
        return { ...next, found: next.mastered || next.found };
      }),
    );
  }

  deleteSprite(id: string) {
    this.saveSprites(this.sprites().filter((s) => s.id !== id));
  }

  private saveSprites(sprites: Sprite[]) {
    this.spriteStore.set(sprites.sort(bySeasonCodeVariant));
  }
}
