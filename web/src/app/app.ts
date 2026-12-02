import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

@Component({
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  selector: 'app-root',
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App {
  protected readonly links = [
    { path: '/shop', label: 'Item Shop' },
    { path: '/cosmetics', label: 'Cosmetics' },
    { path: '/locker', label: 'My Locker' },
    { path: '/sprites', label: 'Sprites' },
    { path: '/stats', label: 'Stats' },
    { path: '/news', label: 'News' },
    { path: '/admin', label: 'Admin' },
  ];
}
