import { Component, inject, signal } from '@angular/core';
import { Api, errorMessage } from '../api';

@Component({
  template: `
    <h1 class="mb-6 text-2xl font-black">Admin</h1>
    @if (api.adminPassword()) {
      <p class="mb-4">
        You're logged in. The locker import is on My Locker, and sprite editing is on Sprites.
      </p>
      <button class="rounded-md bg-white/10 px-4 py-2 text-sm" (click)="api.logout()">
        Log out
      </button>
    } @else {
      <form class="flex max-w-md gap-2" (submit)="$event.preventDefault(); login(pw.value)">
        <input
          #pw
          type="password"
          class="flex-1 rounded-md bg-white/10 px-3 py-2 text-sm"
          placeholder="Admin password"
          aria-label="Admin password"
          autocomplete="current-password"
          required
        />
        <button class="rounded-md bg-yellow-300 px-4 py-2 text-sm font-bold text-black">
          Log in
        </button>
      </form>
      @if (error()) {
        <p class="mt-3 text-sm text-red-400">{{ error() }}</p>
      }
    }
  `,
})
export default class AdminPage {
  protected api = inject(Api);
  protected error = signal('');

  protected async login(password: string) {
    this.error.set('');
    try {
      await this.api.login(password);
    } catch (err) {
      this.error.set(errorMessage(err));
    }
  }
}
