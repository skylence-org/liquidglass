import { Component } from '@angular/core'
import { RouterLink, RouterOutlet } from '@angular/router'
import { turnTheme } from '@skylence-ai/liquidglass/page-effects'

@Component({
  selector: 'app-root',
  imports: [RouterLink, RouterOutlet],
  template: `
    <header class="bar">
      <a routerLink="/" class="brand">liquidglass</a>
      <nav aria-label="Demos">
        @for (page of pages; track page.path) {
          <a [routerLink]="page.path">{{ page.label }}</a>
        }
      </nav>
      <button #control type="button" class="theme-toggle" (click)="toggle(control)">Toggle theme</button>
    </header>
    <main><router-outlet /></main>
  `,
})
export class App {
  protected readonly pages = [
    { path: '/glass', label: 'Glass' },
    { path: '/button', label: 'Button' },
    { path: '/card', label: 'Card' },
    { path: '/switch', label: 'Switch' },
    { path: '/components', label: 'Components' },
    { path: '/lean', label: 'Lean' },
    { path: '/sweep', label: 'Sweep' },
  ]

  /** Turns the page into the other theme behind a wave (page-effects, turnTheme): the theme is on <html data-theme>. */
  protected toggle(control: HTMLElement): void {
    const to = document.documentElement.dataset['theme'] === 'dark' ? 'light' : 'dark'
    turnTheme(to, control, (theme) => {
      document.documentElement.dataset['theme'] = theme
      try {
        localStorage.setItem('liquidglass-theme', theme)
      } catch {
        // Private mode or blocked storage: the theme still turns, it just is not kept.
      }
    })
  }
}
