import { Component } from '@angular/core'
import { RouterLink } from '@angular/router'

@Component({
  selector: 'app-home',
  imports: [RouterLink],
  template: `
    <h1>liquidglass in Angular</h1>
    <p class="lede">
      The Angular components from <code>@skylence-ai/liquidglass-angular</code>, in an app with server rendering. The
      server renders the CSS material; the glass is drawn in the browser once the page has hydrated.
    </p>
    <ul>
      <li><a routerLink="/glass">Glass</a></li>
      <li><a routerLink="/button">Button</a></li>
      <li><a routerLink="/card">Card</a></li>
      <li><a routerLink="/switch">Switch</a></li>
      <li><a routerLink="/components">Components</a></li>
      <li><a routerLink="/lean">Lean</a></li>
      <li><a routerLink="/sweep">Sweep</a></li>
    </ul>
  `,
})
export class Home {}
