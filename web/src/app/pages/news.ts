import { httpResource } from '@angular/common/http';
import { Component } from '@angular/core';

interface News {
  motds: { id: string; title: string; body: string; image: string; tileImage: string }[];
}

@Component({
  template: `
    <h1 class="mb-6 text-2xl font-black">News</h1>
    @if (news.isLoading()) {
      <p class="text-slate-400">Loading news…</p>
    } @else if (news.error()) {
      <p class="text-red-400">Could not load news.</p>
    } @else {
      <div class="grid gap-4 md:grid-cols-2">
        @for (m of news.value()?.motds ?? []; track m.id) {
          <article class="overflow-hidden rounded-lg bg-white/5">
            <img
              [src]="m.image || m.tileImage"
              [alt]="m.title"
              loading="lazy"
              class="aspect-video w-full object-cover"
            />
            <div class="p-4">
              <h2 class="font-bold">{{ m.title }}</h2>
              <p class="mt-1 text-sm text-slate-300">{{ m.body }}</p>
            </div>
          </article>
        } @empty {
          <p class="text-slate-400">No news right now.</p>
        }
      </div>
    }
  `,
})
export default class NewsPage {
  protected news = httpResource<News>(() => '/api/news');
}
