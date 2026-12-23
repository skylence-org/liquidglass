import { createElement, useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { createRoot, type Root } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeAll, describe, expect, it } from 'vite-plus/test'

import {
  GlassAccordion,
  GlassAccordionClose,
  GlassAccordionContent,
  GlassAccordionItem,
  GlassAccordionList,
  GlassAccordionNext,
  GlassAccordionPrevious,
  GlassAccordionTrigger,
  type GlassAccordionProps,
} from './index.ts'
import { frames, onClock } from './test-helpers.ts'

// The accordion's look, as a page that imports glass.css has it.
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

const trigger = (name: string): HTMLButtonElement => {
  const found = [...document.querySelectorAll<HTMLButtonElement>('[data-glass-accordion-trigger]')].find(
    (el) => el.textContent === name,
  )
  if (found === undefined) throw new Error(`no trigger ${name}`)
  return found
}
const item = (name: string): HTMLElement => {
  const found = trigger(name).closest<HTMLElement>('[data-glass-accordion-item]')
  if (found === null) throw new Error(`no item ${name}`)
  return found
}
const opened = (): string[] =>
  [...document.querySelectorAll('[data-glass-accordion-trigger][aria-expanded="true"]')].map((el) => el.textContent)

const WORDS = ['One', 'Two', 'Three']

const key = (to: HTMLElement, name: string): void => {
  to.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }))
}
const control = (label: string): HTMLButtonElement => {
  const found = document.querySelector<HTMLButtonElement>(`[data-glass-accordion-control] [aria-label="${label}"]`)
  if (found === null) throw new Error(label)
  return found
}
const panelOf = (name: string): HTMLElement => {
  const found = item(name).querySelector<HTMLElement>('[data-glass-accordion-panel]')
  if (found === null) throw new Error(`no panel ${name}`)
  return found
}

function Pills(props: Partial<GlassAccordionProps> & { disabled?: string; plain?: boolean; children?: ReactNode }) {
  const { disabled, plain, children, ...rest } = props
  return (
    <GlassAccordion {...rest}>
      <GlassAccordionPrevious />
      <GlassAccordionNext />
      <GlassAccordionList>
        {WORDS.map((word) => (
          <GlassAccordionItem
            key={word}
            {...(plain === true ? {} : { value: word.toLowerCase() })}
            disabled={disabled === word}
          >
            <GlassAccordionTrigger>{word}</GlassAccordionTrigger>
            <GlassAccordionContent>
              <p>{word} content, long enough to be wider than its label and to wrap over a few lines.</p>
            </GlassAccordionContent>
          </GlassAccordionItem>
        ))}
      </GlassAccordionList>
      <GlassAccordionClose />
      {children}
    </GlassAccordion>
  )
}

function Tiles(props: Partial<GlassAccordionProps>) {
  return (
    <GlassAccordion variant="tiles" {...props}>
      {WORDS.map((word) => (
        <GlassAccordionItem key={word} value={word.toLowerCase()}>
          <GlassAccordionTrigger>{word}</GlassAccordionTrigger>
          <GlassAccordionContent>
            <p>{word} answer</p>
          </GlassAccordionContent>
        </GlassAccordionItem>
      ))}
    </GlassAccordion>
  )
}

/** Pills over a picture given as a ref. */
function Pictured(): ReactNode {
  const canvas = useRef<HTMLCanvasElement>(null)
  return (
    <div style={{ position: 'relative' }}>
      <canvas ref={canvas} width={600} height={400} style={{ position: 'absolute', left: 0, top: 0 }} />
      <Pills backdrop={canvas} />
    </div>
  )
}

describe('markup and ARIA', () => {
  it('is a heading with a button that controls a labelled region', async () => {
    await render(<Pills />)
    const button = trigger('One')
    expect(button.closest('h3')).not.toBeNull()
    expect(button.getAttribute('aria-expanded')).toBe('false')
    const region = panelOf('One')
    expect(button.getAttribute('aria-controls')).toBe(region.id)
    expect(region.getAttribute('role')).toBe('region')
    expect(region.getAttribute('aria-labelledby')).toBe(button.id)
    // Closed content is out of the page: not seen, not in the tab order.
    expect(getComputedStyle(region).visibility).toBe('hidden')
  })

  it('renders its state on the server: closed and every item with a value', () => {
    const html = renderToString(<Pills plain />)
    expect(html).toContain('aria-expanded="false"')
    expect(html).toContain('data-closed=""')
    expect(html.split('data-value="').length - 1).toBe(3)
  })
})

describe('opening and closing', () => {
  it('opens one at a time, and a press on the open one closes it', async () => {
    await render(<Pills />)
    trigger('One').click()
    await frames(2)
    expect(opened()).toEqual(['One'])
    trigger('Two').click()
    await frames(2)
    expect(opened()).toEqual(['Two'])
    expect(item('Two').dataset['open']).toBe('')
    expect(item('One').dataset['closed']).toBe('')
    // (The label of an open pill is out of the way: its card's own trigger is the pill itself.)
    document.querySelector<HTMLElement>('[data-glass-accordion-panel][data-open]')?.focus()
    trigger('Two').click()
    await frames(2)
    expect(opened()).toEqual([])
  })

  it('keeps one open with collapsible false', async () => {
    await render(<Pills collapsible={false} defaultValue={['one']} />)
    expect(opened()).toEqual(['One'])
    trigger('One').click()
    await frames(2)
    expect(opened()).toEqual(['One'])
    trigger('Two').click()
    await frames(2)
    expect(opened()).toEqual(['Two'])
  })

  it('opens several with multiple', async () => {
    await render(<Pills multiple />)
    trigger('One').click()
    await frames(2)
    trigger('Three').click()
    await frames(2)
    expect(opened()).toEqual(['One', 'Three'])
    trigger('One').click()
    await frames(2)
    expect(opened()).toEqual(['Three'])
  })

  it('begins with defaultValue open and nothing moving', async () => {
    await render(<Tiles defaultValue={['two']} />)
    expect(opened()).toEqual(['Two'])
    expect(item('Two').style.cssText).toBe('')
    expect(item('Two').querySelector<HTMLElement>('[data-glass-accordion-panel]')?.style.height).toBe('')
  })

  it('controlled: asks, and opens only once its owner has answered', async () => {
    const asked: string[][] = []
    function Owner() {
      const [value, setValue] = useState<string[]>([])
      return (
        <>
          <button
            type="button"
            data-answer=""
            onClick={() => {
              setValue(['three'])
            }}
          />
          <Pills
            value={value}
            onValueChange={(next) => {
              asked.push(next)
            }}
          />
        </>
      )
    }
    await render(<Owner />)
    trigger('Two').click()
    await frames(2)
    expect(asked).toEqual([['two']])
    expect(opened()).toEqual([])
    document.querySelector<HTMLElement>('[data-answer]')?.click()
    await frames(2)
    expect(opened()).toEqual(['Three'])
  })

  it('does not open a disabled item', async () => {
    await render(<Pills disabled="Two" />)
    expect(trigger('Two').disabled).toBe(true)
    trigger('Two').click()
    await frames(2)
    expect(opened()).toEqual([])
  })
})

describe('keyboard', () => {
  it('moves between the triggers with the arrows, Home and End, and wraps; skips a disabled one', async () => {
    await render(<Pills disabled="Two" />)
    trigger('One').focus()
    key(trigger('One'), 'ArrowDown')
    expect(document.activeElement).toBe(trigger('Three'))
    key(trigger('Three'), 'ArrowDown')
    expect(document.activeElement).toBe(trigger('One'))
    key(trigger('One'), 'ArrowUp')
    expect(document.activeElement).toBe(trigger('Three'))
    key(trigger('Three'), 'Home')
    expect(document.activeElement).toBe(trigger('One'))
    key(trigger('One'), 'End')
    expect(document.activeElement).toBe(trigger('Three'))
  })

  it('Enter and Space are the button: a press opens it', async () => {
    await render(<Pills />)
    trigger('Two').focus()
    // A native button turns Enter and Space into a click; here is the click.
    trigger('Two').click()
    await frames(2)
    expect(opened()).toEqual(['Two'])
  })

  it('a card takes focus as it opens; Escape closes it and gives focus back to its pill', async () => {
    await render(<Pills />)
    trigger('Two').focus()
    trigger('Two').click()
    await frames(2)
    const panel = panelOf('Two')
    expect(document.activeElement).toBe(panel)
    key(panel, 'Escape')
    await frames(2)
    expect(opened()).toEqual([])
    expect(document.activeElement).toBe(trigger('Two'))
  })

  it('the arrows pass over an open pill: its label is hidden while its card shows', async () => {
    await render(<Pills />)
    trigger('Two').click()
    // The label of an open pill goes 150 ms in (glass.css): waited for, not guessed at.
    await expect.poll(() => getComputedStyle(trigger('Two')).visibility).toBe('hidden')
    trigger('One').focus()
    key(trigger('One'), 'ArrowDown')
    expect(document.activeElement).toBe(trigger('Three'))
    key(trigger('Three'), 'ArrowUp')
    expect(document.activeElement).toBe(trigger('One'))
  })
})

describe('up, down and close', () => {
  it('step from card to card without closing, and close hands the card back', async () => {
    await render(<Pills />)
    trigger('One').click()
    await frames(2)
    expect(control('Previous').getAttribute('aria-disabled')).toBe('true')
    expect(control('Next').getAttribute('aria-disabled')).toBeNull()
    control('Next').click()
    await frames(2)
    expect(opened()).toEqual(['Two'])
    control('Next').click()
    await frames(2)
    expect(opened()).toEqual(['Three'])
    expect(control('Next').getAttribute('aria-disabled')).toBe('true')
    control('Close').click()
    await frames(2)
    expect(opened()).toEqual([])
  })

  it('step through items that were given no value (their review 21: the buttons stayed disabled)', async () => {
    await render(<Pills plain />)
    trigger('One').click()
    await frames(2)
    expect(control('Next').getAttribute('aria-disabled')).toBeNull()
    control('Next').click()
    await frames(2)
    expect(opened()).toEqual(['Two'])
  })

  it('skips a disabled item', async () => {
    await render(<Pills disabled="Two" />)
    trigger('One').click()
    await frames(2)
    control('Next').click()
    await frames(2)
    expect(opened()).toEqual(['Three'])
  })
})

describe('motion', () => {
  // The springs run on frames of a clock run by hand: how many they take to rest does not depend on the page's pace.
  it('grows a pill into its card on the frame, writing its size until it rests', async () => {
    await render(<Pills />)
    const pill = item('One')
    const closed = pill.getBoundingClientRect()
    const by = onClock()
    try {
      trigger('One').click()
      // On the frame: its size is written within three of them, as it was within three of the page's own.
      await by.until(() => pill.style.width.endsWith('px'), 3)
      // On its way: its size is written on it, between the label's and the card's.
      expect(pill.style.width).toMatch(/px$/u)
      const mid = pill.getBoundingClientRect()
      expect(mid.width).toBeGreaterThan(closed.width)
      await by.until(() => pill.style.width === '')
      expect(pill.style.height).toBe('')
      expect(pill.getBoundingClientRect().height).toBeGreaterThan(closed.height)
    } finally {
      by.stop()
    }
  })

  it('parts the tiles on a spring: space and corners written, then given back to CSS', async () => {
    await render(<Tiles />)
    const tile = item('Two')
    const by = onClock()
    try {
      trigger('Two').click()
      await by.until(() => tile.style.marginTop.endsWith('px'))
      expect(tile.style.marginTop).toMatch(/px$/u)
      const panel = tile.querySelector<HTMLElement>('[data-glass-accordion-panel]')
      expect(panel?.style.height).toMatch(/px$/u)
      // The height is the last to rest: it is a spring that goes past its size and comes back.
      await by.until(() => panel?.style.height === '')
      expect(tile.style.marginTop).toBe('')
      expect(getComputedStyle(tile).marginTop).toBe('10px')
      expect(getComputedStyle(tile).borderTopLeftRadius).toBe('18px')
    } finally {
      by.stop()
    }
  })
})

describe('glass', () => {
  it('puts card glass on every item, and takes it off when it unmounts', async () => {
    await render(<Pills />)
    for (const word of WORDS) {
      expect(Object.hasOwn(item(word).dataset, 'glass')).toBe(true)
      // (No backdrop: the css tier.)
      expect(item(word).dataset['glassTier']).toBe('css')
    }
    const one = item('One')
    flushSync(() => {
      root?.render(createElement('div'))
    })
    await frames(1)
    expect(one.isConnected).toBe(false)
    expect(Object.hasOwn(one.dataset, 'glass')).toBe(false)
  })

  it('draws from a backdrop given as a ref (webgl2 tier)', async () => {
    await render(<Pictured />)
    await expect
      .poll(() => WORDS.map((word) => item(word).dataset['glassTier']))
      .toEqual(['webgl2', 'webgl2', 'webgl2'])
  })

  it('frosts in CSS before and without the glass: your tint and frost, else the accordion own', async () => {
    await render(<Tiles tint={0.4} blur={6} />)
    const style = getComputedStyle(item('One'))
    expect(style.backdropFilter).toContain('blur(6px)')
    expect(style.backgroundColor).toBe('rgba(255, 255, 255, 0.4)')
  })
})

describe('control placement', () => {
  it('puts className and style on the span that places a control, not on the button inside', async () => {
    await render(
      <GlassAccordion>
        <GlassAccordionList>
          <GlassAccordionItem value="one">
            <GlassAccordionTrigger>One</GlassAccordionTrigger>
            <GlassAccordionContent>
              <p>One</p>
            </GlassAccordionContent>
          </GlassAccordionItem>
        </GlassAccordionList>
        <GlassAccordionClose className="placed" style={{ position: 'absolute', top: 7 }} />
        <GlassAccordionNext className="next-placed" />
      </GlassAccordion>,
    )
    // (The span is what the button sits in.)
    const close = control('Close').parentElement
    const next = control('Next').parentElement
    expect(close?.dataset['glassAccordionControl']).toBe('')
    expect(close?.classList.contains('placed')).toBe(true)
    expect(close?.style.position).toBe('absolute')
    expect(control('Close').classList.contains('placed')).toBe(false)
    expect(control('Close').style.position).toBe('')
    expect(next?.classList.contains('next-placed')).toBe(true)
    expect(control('Next').classList.contains('next-placed')).toBe(false)
  })
})
