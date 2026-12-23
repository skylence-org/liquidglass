import { useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { createRoot, type Root } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeAll, describe, expect, it } from 'vite-plus/test'
import { userEvent } from 'vite-plus/test/browser'

import { GlassSelect, type GlassSelectProps } from './select.tsx'
import { frames } from './test-helpers.ts'

// The material and the select's look, as a page that imports glass.css has them.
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

async function render(node: ReactNode): Promise<void> {
  host = document.createElement('div')
  host.style.cssText = 'position:absolute;left:20px;top:60px'
  document.body.append(host)
  root = createRoot(host)
  flushSync(() => {
    root?.render(node)
  })
  await frames(2)
}

afterEach(() => {
  root?.unmount()
  host?.remove()
  root = null
  host = null
})

const get = (selector: string): HTMLElement => {
  const found = document.querySelector<HTMLElement>(selector)
  if (found === null) throw new Error(`nothing matches ${selector}`)
  return found
}
const trigger = (): HTMLElement => get('[data-glass-select-trigger]')
const native = (): HTMLSelectElement => {
  const found = document.querySelector('select')
  if (found === null) throw new Error('no select')
  return found
}
const option = (text: string): HTMLElement => {
  const found = [...document.querySelectorAll<HTMLElement>('[data-glass-select-option]')].find(
    (row) => row.textContent === text,
  )
  if (found === undefined) throw new Error(`no option ${text}`)
  return found
}

const rowTexts = (): string[] =>
  [...document.querySelectorAll('[data-glass-select-option]')].map((row) => row.textContent ?? '')

const OPTIONS: GlassSelectProps['options'] = [
  { value: 'admin', label: 'Admin' },
  { value: 'editor', label: 'Editor' },
  { value: 'viewer', label: 'Viewer', disabled: true },
  { label: 'Guests', options: [{ value: 'guest', label: 'Guest' }] },
]

async function gapBelow(sideOffset?: number): Promise<number> {
  root?.unmount()
  host?.remove()
  await render(<GlassSelect label="Role" options={OPTIONS} sideOffset={sideOffset} />)
  trigger().click()
  await frames(2)
  // (Once its opening spring has settled: until then the box is scaled.)
  const popup = get('[data-glass-popup]')
  await Promise.all(popup.getAnimations().map((animation) => animation.finished))
  return popup.getBoundingClientRect().top - trigger().getBoundingClientRect().bottom
}

const cities = [
  { value: 'ankara', label: 'Ankara', group: 'Türkiye' },
  { value: 'berlin', label: 'Berlin', group: 'Germany' },
  { value: 'izmir', label: 'İzmir', group: 'Türkiye' },
]
/** Types in the search field, as one change of its text. */
const search = (text: string): void => {
  const field = get('[data-glass-select-search] input')
  if (!(field instanceof HTMLInputElement)) throw new TypeError('no search field')
  field.value = text
  field.dispatchEvent(new InputEvent('input', { bubbles: true }))
}
const picker = (status?: GlassSelectProps['status']): ReactNode => (
  <GlassSelect label="City" options={cities} search="Search cities" empty="No city" status={status} />
)

describe('GlassSelect', () => {
  it('shows the placeholder, then the value chosen from the list (uncontrolled)', async () => {
    const seen: string[] = []
    await render(
      <GlassSelect
        label="Role"
        placeholder="Pick a role"
        name="role"
        options={OPTIONS}
        onValueChange={(next) => {
          seen.push(next)
        }}
      />,
    )
    expect(trigger().textContent).toBe('Pick a role')
    expect(trigger().getAttribute('aria-labelledby')).not.toBeNull()
    trigger().click()
    await frames(2)
    expect(option('Admin').getAttribute('aria-selected')).toBe('false')
    option('Editor').click()
    await frames(2)
    expect(trigger().textContent).toBe('Editor')
    expect(native().value).toBe('editor')
    expect(seen).toEqual(['editor'])
    expect(get('[data-glass-popup]').matches(':popover-open')).toBe(false)
  })

  it('starts on defaultValue, and a group is a group in the list', async () => {
    await render(<GlassSelect label="Role" options={OPTIONS} defaultValue="guest" />)
    expect(trigger().textContent).toBe('Guest')
    trigger().click()
    await frames(2)
    expect(option('Guest').getAttribute('aria-selected')).toBe('true')
    expect(get('[role="group"]').textContent).toContain('Guests')
    expect(document.activeElement).toBe(option('Guest'))
  })

  it('is controlled by value: a choice only asks, and the owner sets the value', async () => {
    const asked: string[] = []
    function Owner(): ReactNode {
      const [value, setValue] = useState('admin')
      return (
        <>
          <button
            id="owner"
            type="button"
            onClick={() => {
              setValue('guest')
            }}
          >
            owner
          </button>
          <GlassSelect
            label="Role"
            options={OPTIONS}
            value={value}
            onValueChange={(next) => {
              asked.push(next)
            }}
          />
        </>
      )
    }
    await render(<Owner />)
    expect(trigger().textContent).toBe('Admin')
    trigger().click()
    await frames(2)
    option('Editor').click()
    await frames(2)
    expect(asked).toEqual(['editor'])
    expect(trigger().textContent).toBe('Admin')
    expect(native().value).toBe('admin')
    get('#owner').click()
    await frames(2)
    expect(trigger().textContent).toBe('Guest')
    expect(native().value).toBe('guest')
  })

  it('gathers options under their group, in the native select too, and narrows them as you type', async () => {
    await render(picker())
    expect([...native().querySelectorAll('optgroup')].map((group) => [group.label, group.children.length])).toEqual([
      ['Türkiye', 2],
      ['Germany', 1],
    ])
    trigger().click()
    await frames(2)
    const field = get('[data-glass-select-search] input')
    expect(field.getAttribute('aria-label')).toBe('Search cities')
    search('tur')
    expect(rowTexts()).toEqual(['Ankara', 'İzmir'])
    search('zz')
    expect([get('[data-glass-select-empty]').textContent, get('[role="status"]').textContent]).toEqual([
      'No city',
      'No city',
    ])
    flushSync(() => {
      root?.render(picker((results) => `${results} gevonden`))
    })
    search('ber')
    expect(get('[role="status"]').textContent).toBe('1 gevonden')
    expect(get('[data-glass-select-search] input')).toBe(field)
    option('Berlin').click()
    await frames(2)
    expect([trigger().textContent, native().value]).toEqual(['Berlin', 'berlin'])
  })

  it('lists the options and leaves the placeholder out of the list', async () => {
    await render(<GlassSelect label="Role" placeholder="Pick a role" options={OPTIONS} />)
    trigger().click()
    await frames(2)
    expect(rowTexts()).toEqual(['Admin', 'Editor', 'Viewer', 'Guest'])
    // (The native select keeps it: nothing chosen is the value '', and a form sends that.)
    expect(native().value).toBe('')
    expect(trigger().textContent).toBe('Pick a role')
  })

  it('opens on its first option when there is no placeholder, not on an empty row', async () => {
    await render(<GlassSelect label="Role" options={OPTIONS} />)
    trigger().click()
    await frames(2)
    expect(rowTexts()).toEqual(['Admin', 'Editor', 'Viewer', 'Guest'])
    expect(document.activeElement).toBe(option('Admin'))
  })

  it('is as tall as its options: four options, four rows of height, placeholder or not', async () => {
    const four = [
      { value: 'a', label: 'A' },
      { value: 'b', label: 'B' },
      { value: 'c', label: 'C' },
      { value: 'd', label: 'D' },
    ]
    const rowsHigh = async (placeholder?: string): Promise<number> => {
      root?.unmount()
      host?.remove()
      await render(<GlassSelect label="Role" placeholder={placeholder} options={four} />)
      trigger().click()
      await frames(2)
      const row = option('A').getBoundingClientRect().height
      return Math.round(get('[data-glass-select-list]').getBoundingClientRect().height / row)
    }
    expect(await rowsHigh('Pick one')).toBe(4)
    expect(await rowsHigh()).toBe(4)
  })

  it('lies 12px below the button, as the original does, and sideOffset moves it', async () => {
    expect(await gapBelow()).toBeCloseTo(12, 0)
    expect(await gapBelow(20)).toBeCloseTo(20, 0)
  })

  it('typing on the shut button skips disabled options and the placeholder', async () => {
    await render(
      <GlassSelect
        label="Fruit"
        placeholder="Pick a fruit"
        options={[
          { value: 'apricot', label: 'Apricot', disabled: true },
          { value: 'avocado', label: 'Avocado' },
          { value: 'banana', label: 'Banana' },
        ]}
      />,
    )
    trigger().focus()
    await userEvent.keyboard('a')
    await frames(2)
    expect(native().value).toBe('avocado')
    expect(trigger().textContent).toBe('Avocado')
    // (The placeholder is not found by typing its own words either.)
    await userEvent.keyboard('{Backspace}')
    await userEvent.keyboard('p')
    await frames(2)
    expect(native().value).toBe('avocado')
  })

  it('disabled turns the button off and keeps the list shut', async () => {
    await render(<GlassSelect label="Role" options={OPTIONS} disabled />)
    expect((trigger() as HTMLButtonElement).disabled).toBe(true)
    trigger().click()
    await frames(2)
    expect(get('[data-glass-popup]').matches(':popover-open')).toBe(false)
  })

  it('takes its button and list away when unmounted', async () => {
    await render(<GlassSelect label="Role" options={OPTIONS} />)
    root?.unmount()
    root = null
    expect(document.querySelector('[data-glass-select-trigger]')).toBeNull()
    expect(document.querySelector('[data-glass-popup]')).toBeNull()
  })

  it('renders on the server as a plain select', () => {
    const html = renderToString(<GlassSelect label="Role" options={OPTIONS} name="role" />)
    expect(html).toContain('<select')
    expect(html).toContain('name="role"')
    expect(html).toContain('Admin')
  })
})

/** A green canvas at the top left of the page, for the glass to draw from. */
let scene: HTMLCanvasElement | null = null
function backdrop(): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = 400
  canvas.height = 300
  canvas.style.cssText = 'position:absolute;left:0;top:0;width:400px;height:300px'
  const ctx = canvas.getContext('2d')
  if (ctx !== null) {
    ctx.fillStyle = '#3a7d44'
    ctx.fillRect(0, 0, 400, 300)
    ctx.fillStyle = '#f5d142'
    ctx.fillRect(0, 60, 400, 24)
  }
  document.body.append(canvas)
  scene = canvas
  return canvas
}

/** A select over a picture given as a ref. */
function Pictured(): ReactNode {
  const canvas = useRef<HTMLCanvasElement>(null)
  return (
    <div>
      <canvas ref={canvas} width={400} height={300} style={{ position: 'absolute', left: 0, top: 0 }} />
      <GlassSelect label="Role" options={OPTIONS} backdrop={canvas} />
    </div>
  )
}

const LONG: GlassSelectProps['options'] = Array.from({ length: 40 }, (_, i) => ({
  value: `v${i}`,
  label: `Option ${i}`,
}))

describe('GlassSelect trigger glass (#114, #116)', () => {
  afterEach(() => {
    scene?.remove()
    scene = null
  })

  it('the button is a glass host as GlassButton is: data-glass, data-glass-button, a tier of its own', async () => {
    await render(<GlassSelect label="Role" options={OPTIONS} />)
    const b = trigger()
    expect(Object.hasOwn(b.dataset, 'glass')).toBe(true)
    expect(Object.hasOwn(b.dataset, 'glassButton')).toBe(true)
    // No backdrop: the svg tier in Chromium, as a GlassButton without one.
    await expect.poll(() => b.dataset['glassTier']).toBe('svg')
    // Role, name and state are the button's own, as before.
    expect(b.getAttribute('role')).toBe('combobox')
    expect(b.getAttribute('aria-expanded')).toBe('false')
  })

  it('with a backdrop it draws on the webgl2 tier: the glass is the look, and the popup still opens from it', async () => {
    await render(<GlassSelect label="Role" options={OPTIONS} backdrop={backdrop()} />)
    const b = trigger()
    await expect.poll(() => b.dataset['glassTier']).toBe('webgl2')
    expect(b.querySelector(':scope > canvas')).not.toBeNull()
    const s = getComputedStyle(b)
    expect(s.backgroundColor).toBe('rgba(0, 0, 0, 0)')
    expect(s.boxShadow).toBe('none')
    expect(s.borderRadius).toMatch(/^(9999px|3\.35544e\+07px)$/u)
    b.click()
    await frames(2)
    expect(b.getAttribute('aria-expanded')).toBe('true')
    expect(get('[data-glass-popup]').matches(':popover-open')).toBe(true)
  })

  it('draws its list from a backdrop given as a ref too, the first time it opens', async () => {
    await render(<Pictured />)
    await expect.poll(() => trigger().dataset['glassTier']).toBe('webgl2')
    trigger().click()
    await expect.poll(() => get('[data-glass-popup]').dataset['glassTier']).toBe('webgl2')
  })

  it('shows the keyboard its focus ring once the glass has drawn: an outline, which drawn glass does not hide', async () => {
    await render(<GlassSelect label="Role" options={OPTIONS} backdrop={backdrop()} />)
    await expect.poll(() => trigger().dataset['glassTier']).toBe('webgl2')
    await userEvent.keyboard('{Tab}')
    expect(trigger().matches(':focus-visible')).toBe(true)
    const s = getComputedStyle(trigger())
    expect([s.outlineStyle, s.outlineWidth, s.outlineColor]).toEqual(['solid', '2px', 'rgb(50, 145, 255)'])
  })

  it('a long list scrolls as soon as it is open: by scrolling and by the keys (their #113)', async () => {
    await render(<GlassSelect label="Role" options={LONG} />)
    trigger().click()
    await frames(1)
    const list = get('[data-glass-select-list]')
    // Nothing between the list and the page locks it: no ancestor clips scrolling with overflow hidden in the way of the list itself.
    expect(getComputedStyle(list).overflowY).toMatch(/^(auto|scroll)$/u)
    expect(list.scrollHeight).toBeGreaterThan(list.clientHeight)
    // A real wheel over the list, as the visitor turns it: the browser's own scroll, which nothing may hold back.
    await userEvent.wheel(list, { delta: { y: 120 } })
    await expect.poll(() => list.scrollTop).toBeGreaterThan(0)
    // The keys: End goes to the last option and brings it into view.
    await userEvent.keyboard('{End}')
    await frames(1)
    expect(document.activeElement?.textContent).toBe('Option 39')
    expect(list.scrollTop + list.clientHeight).toBeGreaterThanOrEqual(list.scrollHeight - 2)
  })
})

describe('GlassSelect look against the original (#114)', () => {
  it('lays the label out on 20px of line and the button on 22.5px (15px at 1.5), as the original does', async () => {
    await render(<GlassSelect label="Role" options={OPTIONS} />)
    expect(getComputedStyle(get('[data-glass-select-name]')).lineHeight).toBe('20px')
    expect(getComputedStyle(trigger()).lineHeight).toBe('22.5px')
  })

  it('turns the label white for a dark page by its class or data-theme, as the trigger does, not only for a dark system (#115)', async () => {
    await render(<GlassSelect label="Role" options={OPTIONS} />)
    const label = get('[data-glass-select-name]')
    // The test browser is light: no media query is in play.
    expect(getComputedStyle(label).color).toBe('rgb(23, 23, 23)')
    const page = document.documentElement
    try {
      page.classList.add('dark')
      expect(getComputedStyle(label).color).toBe('rgb(255, 255, 255)')
      page.classList.remove('dark')
      page.dataset['theme'] = 'dark'
      expect(getComputedStyle(label).color).toBe('rgb(255, 255, 255)')
    } finally {
      page.classList.remove('dark')
      delete page.dataset['theme']
    }
    expect(getComputedStyle(label).color).toBe('rgb(23, 23, 23)')
  })

  it('shows the placeholder in the full text colour, as the original does', async () => {
    await render(<GlassSelect label="Role" options={OPTIONS} placeholder="Pick a role" />)
    const value = get('[data-glass-select-value]')
    expect(Object.hasOwn(value.dataset, 'placeholder')).toBe(true)
    expect(getComputedStyle(value).opacity).toBe('1')
  })

  it.each(['css', 'svg'] as const)(
    'where the glass does not draw (%s tier) the button is the original plain pill: its border and fill, no shadow, no blur',
    async (tier) => {
      // Theirs (glass-select.tsx SelectTrigger): border-black/10 bg-white/60 and nothing else; the shadow-sm and the
      // backdrop-blur-md are their GlassButton fallback's, not the select's.
      await render(<GlassSelect label="Role" options={OPTIONS} tier={tier} />)
      await expect.poll(() => trigger().dataset['glassTier']).toBe(tier)
      const s = getComputedStyle(trigger())
      expect([s.backgroundColor, s.borderColor, s.borderWidth]).toEqual([
        'rgba(255, 255, 255, 0.6)',
        'rgba(0, 0, 0, 0.1)',
        '1px',
      ])
      expect(s.boxShadow).toBe('none')
      expect(s.backdropFilter).toBe('none')
    },
  )

  it('stays open when its look changes while its list is open, and tells its owner nothing', async () => {
    const told: boolean[] = []
    const select = (tint: number): ReactNode => (
      <GlassSelect
        label="Role"
        options={OPTIONS}
        tint={tint}
        onOpenChange={(open) => {
          told.push(open)
        }}
      />
    )
    await render(select(0.5))
    trigger().click()
    await frames(2)
    root?.render(select(0.7))
    await frames(3)
    expect(trigger().getAttribute('aria-expanded')).toBe('true')
    expect(document.activeElement).toBe(option('Admin'))
    expect(told).toEqual([true])
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await frames(2)
    expect(told).toEqual([true, false])
    expect(document.activeElement).toBe(trigger())
  })

  it("highlights the option under focus as the original's select does: black at 8% in the light, white at 12% in the dark", async () => {
    // Theirs (glass-select.tsx SelectItem): data-[highlighted]:bg-black/8 dark:data-[highlighted]:bg-white/12, a colour of
    // its own where their menus take bg-current/10.
    await render(<GlassSelect label="Role" options={OPTIONS} />)
    trigger().click()
    await frames(2)
    const row = document.activeElement as HTMLElement
    expect(row.textContent).toBe('Admin')
    expect(getComputedStyle(row).backgroundColor).toBe('rgba(0, 0, 0, 0.08)')
    document.documentElement.classList.add('dark')
    try {
      expect(getComputedStyle(row).backgroundColor).toBe('rgba(255, 255, 255, 0.12)')
    } finally {
      document.documentElement.classList.remove('dark')
    }
  })
})
