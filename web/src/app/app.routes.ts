import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', redirectTo: 'shop', pathMatch: 'full' },
  { path: 'shop', title: 'Item Shop', loadComponent: () => import('./pages/shop') },
  { path: 'cosmetics', title: 'Cosmetics', loadComponent: () => import('./pages/cosmetics') },
  { path: 'locker', title: 'My Locker', loadComponent: () => import('./pages/locker') },
  { path: 'sprites', title: 'Sprites', loadComponent: () => import('./pages/sprites') },
  { path: 'stats', title: 'Player Stats', loadComponent: () => import('./pages/stats') },
  { path: 'news', title: 'News', loadComponent: () => import('./pages/news') },
  { path: 'admin', title: 'Admin', loadComponent: () => import('./pages/admin') },
  { path: '**', redirectTo: 'shop' },
];
