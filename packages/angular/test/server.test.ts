import { Component, provideZonelessChangeDetection } from '@angular/core'
import { bootstrapApplication, provideClientHydration } from '@angular/platform-browser'
import { provideServerRendering, renderApplication } from '@angular/platform-server'
import { Glass, GlassButton } from '@skylence-ai/liquidglass-angular'
import { expect, it } from 'vite-plus/test'

import { button, children } from './helpers.ts'

@Component({
  selector: 'app-root',
  imports: [Glass, GlassButton],
  template: `<button lgGlassButton id="b" [size]="'xl'" [iconPosition]="'start'"><svg lgIcon></svg>Play</button>
    <lg-glass id="g">Hello</lg-glass>`,
})
class App {
  readonly label = 'Play'
}

/** The page Angular renders on the server (platform-server, in this browser), parsed. */
async function serverRender(): Promise<Document> {
  const html = await renderApplication(
    (context) =>
      bootstrapApplication(
        App,
        { providers: [provideServerRendering(), provideClientHydration(), provideZonelessChangeDetection()] },
        context,
      ),
    { document: '<!doctype html><html><head></head><body><app-root></app-root></body></html>', url: '/' },
  )
  return new DOMParser().parseFromString(html, 'text/html')
}

it('renders a button of type button that is the glass on the server, and never with a tier', async () => {
  const doc = await serverRender()
  const b = doc.querySelector<HTMLElement>('#b')
  expect(b?.tagName).toBe('BUTTON')
  expect(b?.getAttribute('type')).toBe('button')
  expect(b?.dataset['glass']).toBe('')
  expect(b?.dataset['glassButton']).toBe('')
  expect(b?.dataset['glassSize']).toBe('xl')
  expect(children(b)).toEqual(['svg', '#text'])
  expect(doc.querySelector<HTMLElement>('#g')?.dataset['glass']).toBe('')
  expect(doc.querySelectorAll('[data-glass-tier], [data-glass-canvas]')).toHaveLength(0)
})

it('hydrates the server markup without a mismatch, then adds the tier', async () => {
  const doc = await serverRender()
  expect(doc.querySelector('script#ng-state')).not.toBeNull()
  // The page's body as the server sent it, its first comment (Angular's mark that the markup is whole) included.
  document.body.prepend(...[...doc.body.childNodes].map((node) => document.importNode(node, true)))
  const served = button()
  const errors: unknown[] = []
  const log = console.error
  console.error = (...args: unknown[]): void => {
    errors.push(args)
  }
  const app = await bootstrapApplication(App, {
    providers: [provideClientHydration(), provideZonelessChangeDetection()],
  }).finally(() => {
    console.error = log
  })
  await app.whenStable()
  await expect.poll(() => button().dataset['glassTier']).toBe('svg')
  expect(errors).toEqual([])
  // Hydrated: the button the server rendered is the one Angular kept, and it has its glass now.
  expect(button()).toBe(served)
  expect(served.dataset['glassTier']).toBe('svg')
  expect(children(served)).toEqual(['svg', '#text'])
  expect(document.querySelector<HTMLElement>('#g')?.dataset['glassTier']).toBe('svg')
  app.destroy()
})
