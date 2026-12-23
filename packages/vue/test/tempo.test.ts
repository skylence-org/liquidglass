import { defineComponent, h, shallowRef, type VNode } from 'vue'
import { afterEach, beforeAll, describe, expect, it } from 'vite-plus/test'

import {
  glassTempo,
  GlassAccordion,
  GlassButton,
  GlassDropdownMenu,
  GlassDropdownMenuContent,
  GlassDropdownMenuTrigger,
  GlassMenu,
  GlassMenuContent,
  GlassMenuItem,
  GlassMenuTrigger,
  GlassPopover,
  GlassPopoverContent,
  GlassPopoverTrigger,
  GlassSearch,
  GlassSelect,
  setGlassTempo,
  useGlassTempo,
  type GlassTempo,
} from '../src/index.ts'
import { cleanup, frames, mount, must, styled } from './support.ts'

beforeAll(async () => {
  await styled()
})
afterEach(() => {
  setGlassTempo('default')
  cleanup()
})

const get = (selector: string): HTMLElement => must(document.querySelector<HTMLElement>(selector))
const mark = (selector: string): string | undefined => get(selector).dataset['glassTempo']
/** The marks of the accordion and of the search field. */
const marks = (): (string | undefined)[] => [mark('[data-glass-accordion]'), mark('[data-glass-field]')]
type Own = { tempo?: GlassTempo }
const page = async (tempo: GlassTempo): Promise<void> => {
  setGlassTempo(tempo)
  await frames(2)
}
/** How long the popup takes to open, in ms: the duration of the `scale` of its open transition. */
const opensIn = (): number => {
  const { transitionProperty, transitionDuration } = getComputedStyle(get('[data-glass-popup]'))
  const at = transitionProperty.split(', ').indexOf('scale')
  return Number(must(transitionDuration.split(', ')[at]).replace(/s$/u, '')) * 1000
}

describe('the page tempo', () => {
  it('is read by useGlassTempo, which follows it unless it is given one', async () => {
    const own = shallowRef<GlassTempo | undefined>()
    const Reader = defineComponent(() => {
      const tempo = useGlassTempo(() => own.value)
      return () => h('output', tempo.value)
    })
    await mount(() => h(Reader))
    expect(get('output').textContent).toBe('default')
    await page('quick')
    expect([get('output').textContent, glassTempo()]).toEqual(['quick', 'quick'])
    own.value = 'default'
    await frames(2)
    expect(get('output').textContent).toBe('default')
  })

  it('marks an accordion and a search field, and their own tempo is over it', async () => {
    const own = shallowRef<Own>({})
    await mount(() => [
      h(GlassAccordion, { tier: 'css', ...own.value }),
      h(GlassSearch, { tier: 'css', label: 'Search', layers: [], ...own.value }),
    ])
    expect(marks()).toEqual([undefined, undefined])
    await page('quick')
    expect(marks()).toEqual(['quick', 'quick'])
    own.value = { tempo: 'default' }
    await frames(2)
    expect(marks()).toEqual([undefined, undefined])
  })

  it('a button carries its own', async () => {
    await mount(() => h(GlassButton, { id: 'b', tier: 'css', tempo: 'quick' }, () => 'Save'))
    expect(mark('#b')).toBe('quick')
  })
})

const tier = 'css'
const open = { defaultOpen: true }
const POPUPS: { name: string; make: (tempo: Own) => VNode }[] = [
  {
    name: 'GlassMenu',
    make: (own) =>
      h(GlassMenu, { ...open, ...own }, () => [
        h(GlassMenuTrigger, { tier }, () => 'Edit'),
        h(GlassMenuContent, { tier }, () => h(GlassMenuItem, () => 'Copy')),
      ]),
  },
  {
    name: 'GlassDropdownMenu',
    make: (own) =>
      h(GlassDropdownMenu, { ...open, ...own }, () => [
        h(GlassDropdownMenuTrigger, { tier }, () => 'Options'),
        h(GlassDropdownMenuContent, { tier }, () => h(GlassMenuItem, () => 'Rename')),
      ]),
  },
  {
    name: 'GlassPopover',
    make: (own) =>
      h(GlassPopover, { ...open, ...own }, () => [
        h(GlassPopoverTrigger, { tier }, () => 'Share'),
        h(GlassPopoverContent, { tier }, () => 'Anyone with the link can view.'),
      ]),
  },
  {
    name: 'GlassSelect',
    make: (own) => h(GlassSelect, { tier, ...own, label: 'Role', options: [{ value: 'a', label: 'Admin' }] }),
  },
]

describe.each(POPUPS)('$name and the tempo', ({ make }) => {
  it('opens in the page tempo or its own, and an open one takes another without shutting', async () => {
    const own = shallowRef<Own>({})
    await mount(() => make(own.value))
    document.querySelector<HTMLElement>('[data-glass-select-trigger]')?.click()
    await frames(2)
    const popup = get('[data-glass-popup]')
    const toggles: string[] = []
    popup.addEventListener('beforetoggle', (event) => {
      toggles.push(event.newState)
    })
    expect(opensIn()).toBe(400)
    await page('quick')
    expect(opensIn()).toBe(250)
    own.value = { tempo: 'default' }
    await frames(2)
    expect(opensIn()).toBe(400)
    await page('default')
    own.value = { tempo: 'quick' }
    await frames(2)
    expect(opensIn()).toBe(250)
    expect(toggles).toEqual([])
    expect(popup.matches(':popover-open')).toBe(true)
  })
})
