import { createElement, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, describe, expect, it } from 'vite-plus/test'
import { createMenu, setGlassTempo } from '@skylence-ai/liquidglass'

import {
  GlassAccordion,
  GlassAccordionContent,
  GlassAccordionItem,
  GlassAccordionList,
  GlassAccordionTrigger,
  GlassButton,
  GlassButtonGroup,
  GlassButtonGroupItem,
  GlassDropdownMenu,
  GlassDropdownMenuContent,
  GlassDropdownMenuItem,
  GlassDropdownMenuTrigger,
  GlassMenu,
  GlassMenuContent,
  GlassMenuItem,
  GlassMenuSub,
  GlassMenuSubContent,
  GlassMenuSubTrigger,
  GlassMenuTrigger,
  GlassPopover,
  GlassPopoverContent,
  GlassPopoverTrigger,
  GlassSearch,
  GlassSelect,
  type GlassAccordionProps,
  type GlassTempo,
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

/** How long the popup takes to open, in ms: the duration of the `scale` of its open transition. */
function opensIn(popup: HTMLElement): number {
  const style = getComputedStyle(popup)
  const at = style.transitionProperty
    .split(',')
    .map((name) => name.trim())
    .indexOf('scale')
  const time = style.transitionDuration.split(',').map((value) => value.trim())[at] ?? ''
  return time.endsWith('ms') ? Number(time.slice(0, -2)) : Number(time.slice(0, -1)) * 1000
}

const get = (selector: string): HTMLElement => {
  const found = document.querySelector<HTMLElement>(selector)
  if (found === null) throw new Error(`nothing matches ${selector}`)
  return found
}
const popup = (): HTMLElement => get('[data-glass-popup]')

const OPTIONS = [
  { value: 'admin', label: 'Admin' },
  { value: 'editor', label: 'Editor' },
]

/** Each popup control, open (a select by its button), with the tempo given or none. */
const POPUPS: { name: string; make: (tempo?: GlassTempo) => ReactNode; open: () => Promise<void> }[] = [
  {
    name: 'GlassSelect',
    make: (tempo) => <GlassSelect label="Role" options={OPTIONS} tempo={tempo} />,
    open: async () => {
      document.querySelector<HTMLElement>('[data-glass-select-trigger]')?.click()
      await frames(2)
    },
  },
  {
    name: 'GlassMenu',
    make: (tempo) => (
      <GlassMenu defaultOpen tempo={tempo}>
        <GlassMenuTrigger>Edit</GlassMenuTrigger>
        <GlassMenuContent>
          <GlassMenuItem>Copy</GlassMenuItem>
        </GlassMenuContent>
      </GlassMenu>
    ),
    open: () => frames(2),
  },
  {
    name: 'GlassDropdownMenu',
    make: (tempo) => (
      <GlassDropdownMenu defaultOpen tempo={tempo}>
        <GlassDropdownMenuTrigger>Options</GlassDropdownMenuTrigger>
        <GlassDropdownMenuContent>
          <GlassDropdownMenuItem>Rename</GlassDropdownMenuItem>
        </GlassDropdownMenuContent>
      </GlassDropdownMenu>
    ),
    open: () => frames(2),
  },
  {
    name: 'GlassPopover',
    make: (tempo) => (
      <GlassPopover defaultOpen tempo={tempo}>
        <GlassPopoverTrigger>Share</GlassPopoverTrigger>
        <GlassPopoverContent>
          <p>Anyone with the link can view.</p>
        </GlassPopoverContent>
      </GlassPopover>
    ),
    open: () => frames(2),
  },
]

describe.each(POPUPS)('$name and the tempo', ({ make, open }) => {
  it('opens in 400 ms by default', async () => {
    await render(make())
    await open()
    expect(opensIn(popup())).toBe(400)
  })

  it('opens in 250 ms with tempo="quick"', async () => {
    await render(make('quick'))
    await open()
    expect(opensIn(popup())).toBe(250)
  })

  it('opens in 250 ms when the page is quick and it has no tempo of its own', async () => {
    await setPageTempo('quick')
    await render(make())
    await open()
    expect(opensIn(popup())).toBe(250)
  })

  it('keeps its own default over a quick page', async () => {
    await setPageTempo('quick')
    await render(make('default'))
    await open()
    expect(opensIn(popup())).toBe(400)
  })

  it('goes quick when the page does, after it was made, and back', async () => {
    await render(make())
    await open()
    expect(opensIn(popup())).toBe(400)
    await setPageTempo('quick')
    expect(opensIn(popup())).toBe(250)
    await setPageTempo('default')
    expect(opensIn(popup())).toBe(400)
  })
})

describe('a popup inside other glass', () => {
  it("opens in the page's tempo inside a popover that has its own", async () => {
    await render(
      <GlassPopover defaultOpen tempo="quick">
        <GlassPopoverTrigger>Share</GlassPopoverTrigger>
        <GlassPopoverContent>
          <GlassSelect label="Role" options={OPTIONS} />
        </GlassPopoverContent>
      </GlassPopover>,
    )
    get('[data-glass-select-trigger]').click()
    await frames(2)
    expect(opensIn(get('[data-glass-popup="popover"]'))).toBe(250)
    expect(opensIn(get('[data-glass-popup="select"]'))).toBe(400)
  })

  it("opens in the page's tempo inside a button group that has its own", async () => {
    await setPageTempo('quick')
    await render(
      <GlassButtonGroup tempo="default">
        <GlassMenu defaultOpen>
          <GlassMenuTrigger>Edit</GlassMenuTrigger>
          <GlassMenuContent>
            <GlassMenuItem>Copy</GlassMenuItem>
          </GlassMenuContent>
        </GlassMenu>
      </GlassButtonGroup>,
    )
    expect(opensIn(popup())).toBe(250)
  })
})

describe.each(POPUPS)('$name, open, given another tempo of its own', ({ make, open }) => {
  it('takes it without shutting', async () => {
    await render(make('default'))
    await open()
    const shown = popup()
    const toggles: string[] = []
    shown.addEventListener('beforetoggle', (event) => {
      toggles.push(event.newState)
    })
    flushSync(() => {
      root?.render(make('quick'))
    })
    await frames(2)
    expect(popup()).toBe(shown)
    expect(shown.matches(':popover-open')).toBe(true)
    expect(toggles).toEqual([])
    expect(opensIn(shown)).toBe(250)
    // Without one it is the page's again.
    flushSync(() => {
      root?.render(make())
    })
    await frames(2)
    expect(toggles).toEqual([])
    expect(opensIn(shown)).toBe(400)
  })
})

describe('a submenu and the tempo', () => {
  it("opens in its menu's own tempo", async () => {
    await render(
      <GlassMenu defaultOpen tempo="quick">
        <GlassMenuTrigger>More</GlassMenuTrigger>
        <GlassMenuContent>
          <GlassMenuSub>
            <GlassMenuSubTrigger id="row">Share</GlassMenuSubTrigger>
            <GlassMenuSubContent id="sub">
              <GlassMenuItem>Mail</GlassMenuItem>
            </GlassMenuSubContent>
          </GlassMenuSub>
        </GlassMenuContent>
      </GlassMenu>,
    )
    await frames(2)
    const row = get('#row')
    row.focus()
    row.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }))
    await frames(2)
    const sub = get('#sub')
    expect(sub.matches(':popover-open')).toBe(true)
    expect(opensIn(sub)).toBe(250)
  })
})

describe('a core menu and the tempo', () => {
  it('takes it as an option, its submenu too, and leaves no mark once destroyed', async () => {
    await render(
      <>
        <button type="button" id="trigger">
          More
        </button>
        <div id="menu">
          <div data-glass-menu-sub="">
            <button type="button" id="row" data-glass-menu-sub-trigger="">
              Share
            </button>
            <div id="sub" data-glass-menu-sub-content="" data-glass-menu="">
              <button type="button" data-glass-menu-item="">
                Mail
              </button>
            </div>
          </div>
        </div>
      </>,
    )
    const menu = createMenu(get('#menu'), { trigger: get('#trigger'), tier: 'css', tempo: 'quick' })
    menu.show('first')
    get('#row').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }))
    await frames(2)
    expect(get('#sub').matches(':popover-open')).toBe(true)
    expect(opensIn(get('#menu'))).toBe(250)
    expect(opensIn(get('#sub'))).toBe(250)
    menu.destroy()
    expect(marked(get('#menu'))).toBeUndefined()
    expect(marked(get('#sub'))).toBeUndefined()
  })
})

describe('a button and a button group and the tempo', () => {
  it('marks a GlassButton with its own tempo, and a bare one with none', async () => {
    await render(
      <>
        <GlassButton id="own" tempo="quick">
          Save
        </GlassButton>
        <GlassButton id="bare">Cancel</GlassButton>
      </>,
    )
    expect(get('#own').dataset['glassTempo']).toBe('quick')
    expect(Object.hasOwn(get('#bare').dataset, 'glassTempo')).toBe(false)
  })

  it('marks a GlassButtonGroup with its own tempo, and leaves no tempo attribute on the element', async () => {
    await render(
      <GlassButtonGroup id="group" tempo="quick">
        <GlassButtonGroupItem>Bold</GlassButtonGroupItem>
      </GlassButtonGroup>,
    )
    expect(get('#group').dataset['glassTempo']).toBe('quick')
    expect(get('#group').hasAttribute('tempo')).toBe(false)
  })
})
