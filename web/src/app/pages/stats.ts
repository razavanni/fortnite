import { DecimalPipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, signal } from '@angular/core';
import { errorMessage } from '../api';

interface ModeStats {
  matches: number;
  wins: number;
  winRate: number;
  kills: number;
  kd: number;
  top10?: number;
}

interface Stats {
  account: { id: string; name: string };
  battlePass: { level: number; progress: number } | null;
  stats: { all: Record<'overall' | 'solo' | 'duo' | 'trio' | 'squad' | 'ltm', ModeStats | null> };
}

@Component({
  imports: [DecimalPipe],
  template: `
    <h1 class="mb-6 text-2xl font-black">Player Stats</h1>
    <form
      class="mb-6 flex flex-wrap gap-2"
      (submit)="
        $event.preventDefault();
        query.set({ name: name.value.trim(), accountType: type.value, timeWindow: window.value })
      "
    >
      <input
        #name
        class="min-w-48 flex-1 rounded-md bg-white/10 px-3 py-2 text-sm"
        placeholder="Epic display name"
        aria-label="Player name"
        required
      />
      <select #type class="rounded-md bg-slate-800 px-3 py-2 text-sm" aria-label="Platform">
        <option value="epic">Epic</option>
        <option value="psn">PlayStation</option>
        <option value="xbl">Xbox</option>
      </select>
      <select #window class="rounded-md bg-slate-800 px-3 py-2 text-sm" aria-label="Time window">
        <option value="lifetime">Lifetime</option>
        <option value="season">This season</option>
      </select>
      <button class="rounded-md bg-yellow-300 px-4 py-2 text-sm font-bold text-black">
        Search
      </button>
    </form>

    @if (stats.isLoading()) {
      <p class="text-slate-400">Loading…</p>
    } @else if (stats.error()) {
      <p class="text-red-400">{{ errorMessage(stats.error()) }}</p>
    } @else if (stats.value(); as s) {
      <p class="mb-4">
        <strong>{{ s.account.name }}</strong>
        @if (s.battlePass) {
          · Battle Pass level {{ s.battlePass.level }}
        }
      </p>
      <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        @for (mode of modes; track mode) {
          @if (s.stats.all[mode]; as m) {
            <div class="rounded-lg bg-white/5 p-4">
              <h2 class="mb-2 font-bold capitalize">{{ mode }}</h2>
              <dl class="grid grid-cols-2 gap-y-1 text-sm">
                <dt class="text-slate-400">Matches</dt>
                <dd>{{ m.matches | number }}</dd>
                <dt class="text-slate-400">Wins</dt>
                <dd>{{ m.wins | number }}</dd>
                <dt class="text-slate-400">Win rate</dt>
                <dd>{{ m.winRate | number: '1.0-2' }}%</dd>
                <dt class="text-slate-400">Kills</dt>
                <dd>{{ m.kills | number }}</dd>
                <dt class="text-slate-400">K/D</dt>
                <dd>{{ m.kd | number: '1.0-2' }}</dd>
              </dl>
            </div>
          }
        }
      </div>
    }
  `,
})
export default class StatsPage {
  protected errorMessage = errorMessage;
  protected modes = ['overall', 'solo', 'duo', 'trio', 'squad', 'ltm'] as const;
  protected query = signal<{ name: string; accountType: string; timeWindow: string } | null>(null);
  protected stats = httpResource<Stats>(() => {
    const params = this.query();
    return params?.name ? { url: '/api/stats', params } : undefined;
  });
}
