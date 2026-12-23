import type { Routes } from '@angular/router'

const title = (name: string): string => `${name} · liquidglass`

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'liquidglass in Angular',
    loadComponent: () => import('./pages/home').then((m) => m.Home),
  },
  { path: 'glass', title: title('Glass'), loadComponent: () => import('./pages/glass').then((m) => m.GlassPage) },
  { path: 'button', title: title('Button'), loadComponent: () => import('./pages/button').then((m) => m.ButtonPage) },
  { path: 'card', title: title('Card'), loadComponent: () => import('./pages/card').then((m) => m.CardPage) },
  { path: 'switch', title: title('Switch'), loadComponent: () => import('./pages/switch').then((m) => m.SwitchPage) },
  {
    path: 'components',
    title: title('Components'),
    loadComponent: () => import('./pages/components').then((m) => m.ComponentsPage),
  },
  { path: 'lean', title: title('Lean'), loadComponent: () => import('./pages/lean').then((m) => m.LeanPage) },
  { path: 'sweep', title: title('Sweep'), loadComponent: () => import('./pages/sweep').then((m) => m.SweepPage) },
]
