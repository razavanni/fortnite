import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { API_BASE, Api, errorMessage } from '../api';

@Component({
  imports: [RouterLink, DatePipe],
  template: `
    <h1 class="mb-6 text-2xl font-black">My Locker</h1>

    @if (api.locker(); as locker) {
      <div class="mb-6 flex flex-wrap items-center gap-3">
        <p class="mr-auto">
          Imported locker of <strong>{{ locker.displayName }}</strong> ·
          {{ ownedCount() }} cosmetics · updated {{ locker.importedAt | date: 'medium' }}
        </p>
        <a
          routerLink="/cosmetics"
          [queryParams]="{ owned: 'yes' }"
          class="rounded-md bg-green-600 px-3 py-2 text-sm font-semibold"
        >
          Browse owned
        </a>
        <a
          routerLink="/cosmetics"
          [queryParams]="{ owned: 'no' }"
          class="rounded-md bg-white/10 px-3 py-2 text-sm"
        >
          Browse missing
        </a>
      </div>
      <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        @for (t of progress(); track t.type) {
          <div class="rounded-lg bg-white/5 p-4">
            <div class="flex justify-between text-sm">
              <span class="font-semibold">{{ t.type }}</span>
              <span class="text-slate-400">{{ t.owned }} / {{ t.total }}</span>
            </div>
            <div class="mt-2 h-2 overflow-hidden rounded bg-white/10">
              <div class="h-full bg-green-500" [style.width.%]="(t.owned / t.total) * 100"></div>
            </div>
          </div>
        }
      </div>
    } @else if (!api.lockerResource.isLoading()) {
      <p class="text-slate-400">No locker imported yet.</p>
    }

    @if (api.adminPassword()) {
      <section class="mt-8 max-w-2xl rounded-lg bg-white/5 p-5">
        <h2 class="mb-3 font-bold">{{ api.locker() ? 'Re-import' : 'Import' }} from Epic Games</h2>
        <ol class="mb-4 list-decimal space-y-1 pl-5 text-sm text-slate-300">
          <li>
            <a [href]="loginUrl" target="_blank" rel="noopener" class="text-yellow-300 underline"
              >Log in with Epic Games</a
            >
            — a page with some JSON opens.
          </li>
          <li>
            Copy the <code>authorizationCode</code> value (or just the whole page) and paste it
            here.
          </li>
        </ol>
        <form
          class="flex flex-wrap gap-2"
          (submit)="$event.preventDefault(); submit(code.value); code.value = ''"
        >
          <label
            class="mb-2 flex w-full gap-2 rounded-md border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-200"
          >
            <!-- required: the browser blocks the submit until it's ticked -->
            <input type="checkbox" required class="mt-0.5 shrink-0" />
            <span>
              <strong>Use at your own risk.</strong> The code gives this server full access to your
              Epic account until the token is revoked. This uses Epic's unofficial login, which may
              break or go against Epic's terms of service, and could get your account flagged. No
              warranty; I'm not responsible for anything that happens to your account.
            </span>
          </label>
          <input
            #code
            class="flex-1 rounded-md bg-white/10 px-3 py-2 text-sm"
            placeholder="Authorization code"
            aria-label="Authorization code"
            autocomplete="off"
          />
          <button
            class="rounded-md bg-yellow-300 px-4 py-2 text-sm font-bold text-black disabled:opacity-50"
            [disabled]="busy()"
          >
            {{ busy() ? 'Importing…' : 'Import' }}
          </button>
        </form>
        @if (error()) {
          <p class="mt-3 text-sm text-red-400">{{ error() }}</p>
        }
        <p class="mt-4 text-xs text-slate-500">
          The code is single-use and expires after a few minutes. The server swaps it for a token,
          reads your Battle Royale locker and sprite mastery, saves them to the database and revokes
          the token right away. This uses Epic's unofficial Fortnite login, not a public API.
        </p>
      </section>
    }
  `,
})
export default class LockerPage {
  protected api = inject(Api);
  protected busy = signal(false);
  protected error = signal('');
  protected loginUrl = API_BASE + '/api/locker/login';

  /** Owned / total per cosmetic type, for the ids fortnite-api knows about. */
  protected progress = computed(() => {
    const owned = this.api.owned();
    const byType = new Map<string, { type: string; owned: number; total: number }>();
    for (const c of this.api.cosmeticList()) {
      const t = byType.get(c.typeName) ?? { type: c.typeName, owned: 0, total: 0 };
      t.total++;
      if (owned.has(c.id)) t.owned++;
      byType.set(c.typeName, t);
    }
    return [...byType.values()].sort((a, b) => b.total - a.total);
  });
  protected ownedCount = computed(() => this.progress().reduce((n, t) => n + t.owned, 0));

  protected async submit(input: string) {
    // accept the raw code or the whole JSON page Epic shows
    const code = input.match(/"authorizationCode"\s*:\s*"(\w+)"/)?.[1] ?? input.trim();
    if (!code) return;
    this.busy.set(true);
    this.error.set('');
    try {
      await this.api.importLocker(code);
    } catch (err) {
      this.error.set(errorMessage(err));
    } finally {
      this.busy.set(false);
    }
  }
}
