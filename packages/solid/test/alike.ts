import type { ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { hydrate } from 'solid-js/web'
import { commands } from 'vite-plus/test/browser'
import { describe, expect, it, vi } from 'vite-plus/test'

import type { Case } from './same.ts'
import { cleanup, frames, mount, must } from './helpers.ts'
import { parse, shapes, type Shape } from './shape.ts'

type Server = { renderCases: (file: string) => Promise<string[]> }

/** The DOM React makes, or makes of its own server's markup, at the end of the page and gone again: a popup says where it lies, and opening a second one closes the first. */
async function made(react: () => ReactNode, from: 'nothing' | 'server'): Promise<Shape[]> {
  const host = document.createElement('div')
  if (from === 'server') host.innerHTML = renderToString(react())
  document.body.append(host)
  const root = from === 'server' ? hydrateRoot(host, react()) : createRoot(host)
  try {
    if (from === 'nothing')
      flushSync(() => {
        root.render(react())
      })
    await frames(3)
    return shapes(host)
  } finally {
    root.unmount()
    host.remove()
  }
}

/** Hydrates `html` as a server-rendered page does, and gives the page's elements that were kept and what it made. */
async function hydrated(html: string, solid: Case['solid']): Promise<{ lost: string[]; made: Shape[] }> {
  // What the hydration script of a server-rendered page sets up before the client script runs.
  Object.assign(window, { _$HY: { events: [], completed: new WeakSet(), r: {} } })
  const host = document.createElement('div')
  host.innerHTML = html
  document.body.append(host)
  const sent = [...host.querySelectorAll('*')]
  const dispose = hydrate(solid, host)
  try {
    await frames(3)
    return { lost: sent.filter((node) => !host.contains(node)).map((node) => node.outerHTML), made: shapes(host) }
  } finally {
    dispose()
    host.remove()
  }
}

/**
 * Three tests for each case of `cases`, which the file `file` of this folder exports: React's component and Solid's render
 * the same on the server, they make the same DOM once mounted, and the same of the server's markup once hydrated, with every
 * element it sent kept and nothing said in the console.
 */
export function alike(file: string, cases: readonly Case[]): void {
  let pages: Promise<string[]> | undefined
  describe.each(cases.map((page, index) => ({ ...page, index })))('$name', ({ react, solid, index }) => {
    const served = async (): Promise<string> => {
      // The command vite.config.ts registers.
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion
      pages ??= (commands as unknown as Server).renderCases(file)
      return must((await pages)[index])
    }

    it('renders the same markup on the server', async () => {
      expect(parse(await served())).toEqual(parse(renderToString(react())))
    })

    it('makes the same DOM once mounted', async () => {
      const expected = await made(react, 'nothing')
      try {
        const host = await mount(solid)
        await frames(2)
        expect(shapes(host)).toEqual(expected)
      } finally {
        cleanup()
      }
    })

    it('hydrates what the server rendered', async () => {
      const html = await served()
      const expected = await made(react, 'server')
      const said = [vi.spyOn(console, 'warn'), vi.spyOn(console, 'error')]
      try {
        const page = await hydrated(html, solid)
        expect(page.lost).toEqual([])
        expect(page.made).toEqual(expected)
        for (const spy of said) expect(spy).not.toHaveBeenCalled()
      } finally {
        for (const spy of said) spy.mockRestore()
      }
    })
  })
}
