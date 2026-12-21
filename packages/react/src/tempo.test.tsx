import { createElement, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, describe, expect, it } from 'vite-plus/test'
import { setGlassTempo } from '@skylence-ai/liquidglass'

import {
  GlassAccordion,
  GlassAccordionContent,
  GlassAccordionItem,
  GlassAccordionList,
  GlassAccordionTrigger,
  GlassSearch,
  type GlassAccordionProps,
} from './index.ts'
import { byHand, frames } from './test-helpers.ts'

// The page's look, as a page that imports glass.css has it.
beforeAll(async () => {
  const link = document.createElement('link')
  link.rel = 'stylesheet'
  link.href = new URL('../../core/glass.css', import.meta.url).href
  const loaded = new Promise((resolve, reject) => {
    link.addEventListener('load', resolve)
    link.addEventListener('error', reject)
  })
  document.head.append(link)
  await loaded
})

let root: Root | null = null
let host: HTMLElement | null = null

afterEach(() => {
  setGlassTempo('default')
  flushSync(() => {
    root?.unmount()
  })
  host?.remove()
  root = null
  host = null
})

async function render(node: ReactNode): Promise<void> {
  host = document.createElement('div')
  host.style.width = '600px'
  document.body.append(host)
  root = createRoot(host)
  flushSync(() => {
    root?.render(node)
  })
  await frames(2)
}

/** What changing the page's tempo does to what is already on the page. */
async function setPageTempo(tempo: 'default' | 'quick'): Promise<void> {
  flushSync(() => {
    setGlassTempo(tempo)
  })
  await frames(2)
}

const marked = (element: HTMLElement): string | undefined => element.dataset['glassTempo']

describe('setGlassTempo', () => {
  it('marks the page quick, and unmarks it when it is default again', async () => {
    await setPageTempo('quick')
    expect(marked(document.documentElement)).toBe('quick')
    await setPageTempo('default')
    expect(marked(document.documentElement)).toBeUndefined()
  })
})

function Pills(props: Partial<GlassAccordionProps>): ReactNode {
  return createElement(
    GlassAccordion,
    { tier: 'css', ...props },
    createElement(
      GlassAccordionList,
      null,
      ['one', 'two'].map((word) =>
        createElement(
          GlassAccordionItem,
          { key: word, value: word },
          createElement(GlassAccordionTrigger, null, word),
          createElement(
            GlassAccordionContent,
            null,
            createElement('p', null, `${word} content, long enough to wrap over a few lines.`),
          ),
        ),
      ),
    ),
  )
}

const accordion = (): HTMLElement => {
  const found = host?.querySelector<HTMLElement>('[data-glass-accordion]')
  if (found === null || found === undefined) throw new Error('no accordion')
  return found
}

/** The frames the first pill takes to open into its card (or to shut again), stepped by hand. */
function framesToToggle(): number {
  const by = byHand()
  try {
    by.step()
    flushSync(() => {
      host?.querySelector<HTMLElement>('[data-glass-accordion-trigger]')?.click()
    })
    return by.step(200)
  } finally {
    by.stop()
  }
}

describe('the accordion and the page tempo', () => {
  it('opens in fewer frames at the quick page tempo than at the default, with no tempo prop', async () => {
    await render(createElement(Pills))
    const slow = framesToToggle()
    await setPageTempo('quick')
    const quick = framesToToggle()
    expect(quick).toBeGreaterThan(0)
    expect(quick).toBeLessThan(slow)
  })

  it('marks itself quick when the page goes quick after it was made, and unmarks itself when the page does', async () => {
    await render(createElement(Pills))
    expect(marked(accordion())).toBeUndefined()
    await setPageTempo('quick')
    expect(marked(accordion())).toBe('quick')
    await setPageTempo('default')
    expect(marked(accordion())).toBeUndefined()
  })

  it("keeps its own tempo over the page's", async () => {
    await render(createElement(Pills, { tempo: 'default' }))
    await setPageTempo('quick')
    expect(marked(accordion())).toBeUndefined()
  })
})

const field = (): HTMLElement => {
  const found = host?.querySelector<HTMLElement>('[data-glass-field]')
  if (found === null || found === undefined) throw new Error('no field')
  return found
}
const search = (props: { tempo?: 'default' | 'quick' } = {}): ReactNode =>
  createElement(GlassSearch, { tier: 'css', label: 'Search', layers: [], ...props })

describe('the search field and the page tempo', () => {
  it('marks its field quick when the page goes quick, and unmarks it when the page does', async () => {
    await render(search())
    expect(marked(field())).toBeUndefined()
    await setPageTempo('quick')
    expect(marked(field())).toBe('quick')
    await setPageTempo('default')
    expect(marked(field())).toBeUndefined()
  })

  it("keeps its own tempo over the page's", async () => {
    await render(search({ tempo: 'default' }))
    await setPageTempo('quick')
    expect(marked(field())).toBeUndefined()
  })
})
