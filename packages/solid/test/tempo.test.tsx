import { createSignal, type JSX } from 'solid-js'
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
import { cleanup, frames, loadGlassCss, mount, must } from './helpers.ts'

beforeAll(async () => {
  await loadGlassCss()
})
afterEach(() => {
  setGlassTempo('default')
  cleanup()
})

const get = (selector: string): HTMLElement => must(document.querySelector<HTMLElement>(selector))
const mark = (selector: string): string | undefined => get(selector).dataset['glassTempo']
/** The marks of the accordion and of the search field. */
const marks = (): (string | undefined)[] => [mark('[data-glass-accordion]'), mark('[data-glass-field]')]
/** How long the popup takes to open, in ms: the duration of the `scale` of its open transition. */
const opensIn = (): number => {
  const { transitionProperty, transitionDuration } = getComputedStyle(get('[data-glass-popup]'))
  const at = transitionProperty.split(', ').indexOf('scale')
  return Number(must(transitionDuration.split(', ')[at]).replace(/s$/u, '')) * 1000
}

describe('the page tempo', () => {
  it('is read by useGlassTempo, which follows it unless it is given one', async () => {
    const [own, setOwn] = createSignal<GlassTempo>()
    const Reader = (): JSX.Element => {
      const tempo = useGlassTempo(own)
      return <output>{tempo()}</output>
    }
    await mount(() => <Reader />)
    expect(get('output').textContent).toBe('default')
    setGlassTempo('quick')
    expect([get('output').textContent, glassTempo()]).toEqual(['quick', 'quick'])
    setOwn('default')
    expect(get('output').textContent).toBe('default')
  })

  it('marks an accordion and a search field, and their own tempo is over it', async () => {
    const [own, setOwn] = createSignal<GlassTempo>()
    await mount(() => (
      <>
        <GlassAccordion tier="css" tempo={own()} />
        <GlassSearch tier="css" label="Search" layers={[]} tempo={own()} />
      </>
    ))
    expect(marks()).toEqual([undefined, undefined])
    setGlassTempo('quick')
    expect(marks()).toEqual(['quick', 'quick'])
    setOwn('default')
    expect(marks()).toEqual([undefined, undefined])
  })

  it('a button carries its own', async () => {
    await mount(() => (
      <GlassButton id="b" tier="css" tempo="quick">
        Save
      </GlassButton>
    ))
    expect(mark('#b')).toBe('quick')
  })
})

type Own = { tempo: GlassTempo | undefined }
const POPUPS: { name: string; Popup: (props: Own) => JSX.Element }[] = [
  {
    name: 'GlassMenu',
    Popup: (props) => (
      <GlassMenu defaultOpen tempo={props.tempo}>
        <GlassMenuTrigger tier="css">Edit</GlassMenuTrigger>
        <GlassMenuContent tier="css">
          <GlassMenuItem>Copy</GlassMenuItem>
        </GlassMenuContent>
      </GlassMenu>
    ),
  },
  {
    name: 'GlassDropdownMenu',
    Popup: (props) => (
      <GlassDropdownMenu defaultOpen tempo={props.tempo}>
        <GlassDropdownMenuTrigger tier="css">Options</GlassDropdownMenuTrigger>
        <GlassDropdownMenuContent tier="css">
          <GlassMenuItem>Rename</GlassMenuItem>
        </GlassDropdownMenuContent>
      </GlassDropdownMenu>
    ),
  },
  {
    name: 'GlassPopover',
    Popup: (props) => (
      <GlassPopover defaultOpen tempo={props.tempo}>
        <GlassPopoverTrigger tier="css">Share</GlassPopoverTrigger>
        <GlassPopoverContent tier="css">Anyone with the link can view.</GlassPopoverContent>
      </GlassPopover>
    ),
  },
  {
    name: 'GlassSelect',
    Popup: (props) => (
      <GlassSelect tier="css" tempo={props.tempo} label="Role" options={[{ value: 'a', label: 'Admin' }]} />
    ),
  },
]

describe.each(POPUPS)('$name and the tempo', ({ Popup }) => {
  it('opens in the page tempo or its own, and an open one takes another without shutting', async () => {
    const [own, setOwn] = createSignal<GlassTempo>()
    await mount(() => <Popup tempo={own()} />)
    document.querySelector<HTMLElement>('[data-glass-select-trigger]')?.click()
    await frames(2)
    const popup = get('[data-glass-popup]')
    const toggles: string[] = []
    popup.addEventListener('beforetoggle', (event) => {
      toggles.push(event.newState)
    })
    expect(opensIn()).toBe(400)
    setGlassTempo('quick')
    expect(opensIn()).toBe(250)
    setOwn('default')
    expect(opensIn()).toBe(400)
    setGlassTempo('default')
    setOwn('quick')
    expect(opensIn()).toBe(250)
    expect(toggles).toEqual([])
    expect(popup.matches(':popover-open')).toBe(true)
  })
})
