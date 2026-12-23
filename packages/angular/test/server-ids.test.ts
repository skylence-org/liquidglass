import { Component } from '@angular/core'
import {
  GlassDialog,
  GlassDialogContent,
  GlassDialogTrigger,
  GlassPopover,
  GlassPopoverContent,
  GlassPopoverTrigger,
  GlassTabs,
} from '@skylence-ai/liquidglass-angular'
import { expect, it } from 'vite-plus/test'

import { serverRender } from './server.ts'

/** A page of parts that name each other by id. */
@Component({
  selector: 'app-root',
  imports: [
    GlassDialog,
    GlassDialogContent,
    GlassDialogTrigger,
    GlassPopover,
    GlassPopoverContent,
    GlassPopoverTrigger,
    GlassTabs,
  ],
  template: `<div lgGlassTabs [options]="options"></div>
    <ng-container lgGlassPopover>
      <button lgGlassPopoverTrigger>Open</button>
      <div lgGlassPopoverContent>In it</div>
    </ng-container>
    <ng-container lgGlassDialog>
      <button lgGlassDialogTrigger id="t">Open</button>
      <dialog lgGlassDialogContent id="mine">In it</dialog>
    </ng-container>`,
})
class Named {
  readonly options = [{ value: 'day', label: 'Day' }]
}

it('renders the same markup for every request, ids too', async () => {
  const first = (await serverRender(Named)).querySelector('app-root')
  const second = (await serverRender(Named)).querySelector('app-root')
  expect(first?.querySelector('[role=tab]')?.id).toMatch(/^glass-tabs-\d+-tab-day$/u)
  expect(second?.innerHTML).toBe(first?.innerHTML)
})

it('names a dialog by the id it was given', async () => {
  const page = await serverRender(Named)
  expect(page.querySelector('dialog')?.id).toBe('mine')
  expect(page.querySelector('#t')?.getAttribute('aria-controls')).toBe('mine')
})
