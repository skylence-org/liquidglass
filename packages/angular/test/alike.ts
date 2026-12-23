import { Component, provideZonelessChangeDetection, type ApplicationRef, type Type } from '@angular/core'
import { bootstrapApplication, provideClientHydration } from '@angular/platform-browser'
import { provideServerRendering, renderApplication } from '@angular/platform-server'
import type { ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { describe, expect, it, vi } from 'vite-plus/test'

import { frames, must } from './helpers.ts'
import { parse, shapes, type Shape } from './shape.ts'

/** One component with the same props in both frameworks: React's element, and the template that reads `fields`. */
export type Case = {
  name: string
  react: () => ReactNode
  template: string
  fields: Record<string, unknown>
  /** An element Angular has in the page where React has none: a difference, looked for and then left out. */
  besides?: string
}

/** The props as bindings of a template: `[size]="p['size']"`. */
export const bind = (props: object): string =>
  Object.keys(props)
    .map((name) => `[${name}]="p['${name}']"`)
    .join(' ')

/** A list of cases, and what adds one to it. The template reads the props as `p`, and `more` by name. */
export function list(): {
  cases: Case[]
  same: (name: string, p: object, react: () => ReactNode, template: string, more?: Record<string, unknown>) => void
} {
  const cases: Case[] = []
  return {
    cases,
    same(name, p, react, template, more = {}) {
      cases.push({ name: `${name} ${JSON.stringify(p)}`, react, template, fields: { p, ...more } })
    },
  }
}

/** What Angular made, without the one element the case says it has besides, which has to be there. */
function without(made: Shape[], besides: string | undefined): Shape[] {
  if (besides === undefined) return made
  const at = made.findIndex((shape) => typeof shape !== 'string' && shape.name === besides)
  expect(at).toBeGreaterThanOrEqual(0)
  return made.toSpliced(at, 1)
}

/** The page of a case: an app whose template is the case's. */
function page({ template, fields }: Case, imports: Type<unknown>[]): Type<unknown> {
  class App {
    [name: string]: unknown

    constructor() {
      Object.assign(this, fields)
    }
  }
  return Component({ selector: 'app-root', imports, template })(App)
}

/** The DOM React makes, at the end of the page and gone again. */
async function mounted(react: () => ReactNode): Promise<Shape[]> {
  const host = document.createElement('div')
  // Where Angular's page stands too: what lies against a trigger says where that is.
  document.body.prepend(host)
  const root = createRoot(host)
  try {
    flushSync(() => {
      root.render(react())
    })
    await frames(3)
    const made = shapes(host)
    // Two empty pages are alike too.
    expect(made).not.toEqual([])
    return made
  } finally {
    root.unmount()
    host.remove()
  }
}

/**
 * The page Angular renders on the server (platform-server, in this browser), parsed. Angular's server puts the DOM
 * classes of its own (`Element`, `HTMLInputElement`) in the place of the page's: the page gets its own back.
 */
async function served(app: Type<unknown>): Promise<Document> {
  const own = Object.getOwnPropertyDescriptors(globalThis)
  try {
    const html = await renderApplication(
      (context) =>
        bootstrapApplication(
          app,
          { providers: [provideServerRendering(), provideClientHydration(), provideZonelessChangeDetection()] },
          context,
        ),
      { document: '<!doctype html><html><head></head><body><app-root></app-root></body></html>', url: '/' },
    )
    return new DOMParser().parseFromString(html, 'text/html')
  } finally {
    for (const [name, was] of Object.entries(own)) {
      const now = Object.getOwnPropertyDescriptor(globalThis, name)
      if (was.configurable === true && now?.value !== was.value) Object.defineProperty(globalThis, name, was)
    }
  }
}

/** Starts the app on the page, on what is there of it, and gives what it made. */
async function started(
  app: Type<unknown>,
  nodes: ChildNode[],
  providers: ReturnType<typeof provideClientHydration>[],
): Promise<{ lost: string[]; made: Shape[] }> {
  document.body.prepend(...nodes)
  const root = must(document.querySelector('app-root'))
  const sent = [...root.querySelectorAll('*')]
  let ref: ApplicationRef | undefined
  try {
    ref = await bootstrapApplication(app, { providers: [...providers, provideZonelessChangeDetection()] })
    await ref.whenStable()
    await frames(3)
    return { lost: sent.filter((node) => !root.contains(node)).map((node) => node.outerHTML), made: shapes(root) }
  } finally {
    ref?.destroy()
    for (const node of nodes) node.remove()
  }
}

/**
 * Three tests for each case: React's component and Angular's render the same on the server, they make the same DOM once
 * mounted, and so does the server's markup once hydrated, with every element it sent kept and nothing said in the
 * console. shape.ts says what Angular leaves on its elements besides.
 */
export function alike(cases: readonly Case[], imports: Type<unknown>[]): void {
  describe.each(cases)('$name', (one) => {
    it('renders the same markup on the server', async () => {
      const root = must((await served(page(one, imports))).querySelector('app-root'))
      const made = parse(root.innerHTML)
      expect(made).not.toEqual([])
      expect(without(made, one.besides)).toEqual(parse(renderToString(one.react())))
    })

    it('makes the same DOM once mounted', async () => {
      const expected = await mounted(one.react)
      const { made } = await started(page(one, imports), [document.createElement('app-root')], [])
      expect(without(made, one.besides)).toEqual(expected)
    })

    it('hydrates what the server rendered', async () => {
      const app = page(one, imports)
      const doc = await served(app)
      const expected = await mounted(one.react)
      const said = [vi.spyOn(console, 'warn'), vi.spyOn(console, 'error')]
      try {
        // The page's body as the server sent it, its first comment (Angular's mark that the markup is whole) included.
        const nodes = [...doc.body.childNodes].map((node) => document.importNode(node, true))
        const { lost, made } = await started(app, nodes, [provideClientHydration()])
        expect(lost).toEqual([])
        expect(without(made, one.besides)).toEqual(expected)
        for (const spy of said) expect(spy).not.toHaveBeenCalled()
      } finally {
        for (const spy of said) spy.mockRestore()
      }
    })
  })
}
