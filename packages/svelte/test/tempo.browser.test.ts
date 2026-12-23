import type { Component } from 'svelte'
import { afterEach, beforeAll, describe, expect, it } from 'vite-plus/test'

import { glassTempo, GlassSelect, setGlassTempo, type GlassTempo } from '../src/index.ts'
import Dropdown from './fixtures/Dropdown.svelte'
import Edit from './fixtures/Edit.svelte'
import Popover from './fixtures/Popover.svelte'
import Tempo from './fixtures/Tempo.svelte'
import { cleanup, frames, must, render, styled } from './helpers.ts'
import { reactive } from './reactive.svelte.ts'

beforeAll(async () => {
  await styled()
})
afterEach(async () => {
  setGlassTempo('default')
  await cleanup()
})

const get = (selector: string): HTMLElement => must(document.querySelector<HTMLElement>(selector))
/** The marks of the accordion and of the search field. */
const marks = (): (string | undefined)[] =>
  ['[data-glass-accordion]', '[data-glass-field]'].map((selector) => get(selector).dataset['glassTempo'])
type Own = { tempo: GlassTempo | undefined }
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
  it('is read as pageTempo.current, marks an accordion and a search field, and their own tempo is over it', async () => {
    const props = reactive<Own>({ tempo: undefined })
    render(Tempo, props)
    await frames(2)
    expect([get('output').textContent, ...marks()]).toEqual(['default', undefined, undefined])
    await page('quick')
    expect([glassTempo(), get('output').textContent, ...marks()]).toEqual(['quick', 'quick', 'quick', 'quick'])
    props.tempo = 'default'
    await frames(2)
    expect([get('output').textContent, ...marks()]).toEqual(['quick', undefined, undefined])
  })
})

// The list renders each with its own props only.
// oxlint-disable-next-line typescript/no-unsafe-type-assertion
const any = (component: unknown): Component<Record<string, unknown>> => component as Component<Record<string, unknown>>
const POPUPS = [
  { name: 'GlassMenu', component: any(Edit), props: { defaultOpen: true } },
  { name: 'GlassDropdownMenu', component: any(Dropdown), props: { defaultOpen: true } },
  { name: 'GlassPopover', component: any(Popover), props: { defaultOpen: true } },
  {
    name: 'GlassSelect',
    component: any(GlassSelect),
    props: { tier: 'css', label: 'Role', options: [{ value: 'a', label: 'Admin' }] },
  },
]

describe.each(POPUPS)('$name and the tempo', ({ component, props }) => {
  it('opens in the page tempo or its own, and an open one takes another without shutting', async () => {
    const all = reactive<Record<string, unknown> & Own>({ ...props, tempo: undefined })
    render(component, all)
    await frames(2)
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
    all.tempo = 'default'
    await frames(2)
    expect(opensIn()).toBe(400)
    await page('default')
    all.tempo = 'quick'
    await frames(2)
    expect(opensIn()).toBe(250)
    expect(toggles).toEqual([])
    expect(popup.matches(':popover-open')).toBe(true)
  })
})
