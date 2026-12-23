import type { ReactElement, RefCallback } from 'react'
import { flushSync } from 'react-dom'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it } from 'vite-plus/test'

import * as lg from './index.ts'

// Every component that is one element gives it to a `ref`, and its type says so (the type checker reads this file too).

type Take = RefCallback<HTMLElement>

const inMenu = (part: ReactElement): ReactElement => (
  <lg.GlassMenu defaultOpen>
    <lg.GlassMenuTrigger>Edit</lg.GlassMenuTrigger>
    <lg.GlassMenuContent tier="css">{part}</lg.GlassMenuContent>
  </lg.GlassMenu>
)
const inPopover = (part: ReactElement): ReactElement => (
  <lg.GlassPopover defaultOpen>
    <lg.GlassPopoverTrigger>Open</lg.GlassPopoverTrigger>
    <lg.GlassPopoverContent tier="css">{part}</lg.GlassPopoverContent>
  </lg.GlassPopover>
)
const inDialog = (part: ReactElement): ReactElement => (
  <lg.GlassDialog>
    <lg.GlassDialogContent tier="css">{part}</lg.GlassDialogContent>
  </lg.GlassDialog>
)
const inAccordion = (part: ReactElement): ReactElement => <lg.GlassAccordion tier="css">{part}</lg.GlassAccordion>

const inGroup = (part: ReactElement): ReactElement => <lg.GlassButtonGroup tier="css">{part}</lg.GlassButtonGroup>

const CASES: [selector: string, node: (ref: Take) => ReactElement][] = [
  [
    '[data-glass-slide-confirm]',
    (ref) => <lg.GlassSlideToConfirm ref={ref} tier="css" onConfirm={String} children="Slide" />,
  ],
  ['[data-glass-tabs]', (ref) => <lg.GlassTabs ref={ref} tier="css" options={[{ value: 'a', label: 'A' }]} />],
  [
    '[role=tabpanel]',
    (ref) => (
      <lg.GlassTabs tier="css" options={[{ value: 'a', label: 'A' }]}>
        <lg.GlassTabPanel ref={ref} value="a" />
      </lg.GlassTabs>
    ),
  ],
  ['[data-glass-accordion-list]', (ref) => inAccordion(<lg.GlassAccordionList ref={ref} />)],
  ['[data-glass-accordion-item]', (ref) => inAccordion(<lg.GlassAccordionItem ref={ref} />)],
  ['[data-glass-accordion-trigger]', (ref) => inAccordion(<lg.GlassAccordionTrigger ref={ref} />)],
  ['[data-glass-accordion-panel]', (ref) => inAccordion(<lg.GlassAccordionContent ref={ref} />)],
  ['[data-glass-menu-item]', (ref) => inMenu(<lg.GlassMenuItem ref={ref} />)],
  ['[data-glass-menu-radio-group]', (ref) => inMenu(<lg.GlassMenuRadioGroup ref={ref} />)],
  ['[data-glass-menu-group]', (ref) => inMenu(<lg.GlassMenuGroup ref={ref} />)],
  ['[data-glass-menu-label]', (ref) => inMenu(<lg.GlassMenuLabel ref={ref} />)],
  ['[data-glass-menu-separator]', (ref) => inMenu(<lg.GlassMenuSeparator ref={ref} />)],
  ['[data-glass-menu-shortcut]', (ref) => inMenu(<lg.GlassMenuShortcut ref={ref} />)],
  ['[data-glass-menu-sub]', (ref) => inMenu(<lg.GlassMenuSub ref={ref} />)],
  ['[data-glass-menu-sub-trigger]', (ref) => inMenu(<lg.GlassMenuSubTrigger ref={ref} />)],
  ['[data-glass-menu-sub-content]', (ref) => inMenu(<lg.GlassMenuSubContent ref={ref} />)],
  ['[data-glass-separator]', (ref) => inGroup(<lg.GlassButtonGroupSeparator ref={ref} />)],
  ['[data-glass-text]', (ref) => inGroup(<lg.GlassButtonGroupText ref={ref} />)],
  ['[data-glass-popover-title]', (ref) => inPopover(<lg.GlassPopoverTitle ref={ref} />)],
  ['[data-glass-popover-description]', (ref) => inPopover(<lg.GlassPopoverDescription ref={ref} />)],
  ['[data-glass-popover-close]', (ref) => inPopover(<lg.GlassPopoverClose ref={ref} />)],
  ['[data-glass-dialog-icon]', (ref) => inDialog(<lg.GlassDialogIcon ref={ref} />)],
  ['[data-glass-dialog-title]', (ref) => inDialog(<lg.GlassDialogTitle ref={ref} />)],
  ['[data-glass-dialog-description]', (ref) => inDialog(<lg.GlassDialogDescription ref={ref} />)],
  ['[data-glass-dialog-footer]', (ref) => inDialog(<lg.GlassDialogFooter ref={ref} />)],
  ['[data-glass-dialog-close]', (ref) => inDialog(<lg.GlassDialogClose ref={ref} />)],
]

let root: Root | null = null
let host: HTMLElement | null = null
afterEach(() => {
  root?.unmount()
  host?.remove()
  root = null
  host = null
})

describe('a ref is given the element', () => {
  it.each(CASES)('%s', (selector, node) => {
    const box = document.createElement('div')
    host = box
    document.body.append(box)
    const mounted = createRoot(box)
    root = mounted
    let given: HTMLElement | null = null
    flushSync(() => {
      mounted.render(
        node((element) => {
          given = element
        }),
      )
    })
    const found = box.querySelector(selector)
    expect(found).not.toBeNull()
    expect(given).toBe(found)
    flushSync(() => {
      mounted.render(null)
    })
    expect(given).toBeNull()
  })
})
