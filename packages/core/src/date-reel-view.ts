/**
 * The DOM of one date reel: its column (the drum under the band, the same rows sharp over it, and
 * the input the keyboard and assistive technology use), and how a frame of the drum is drawn into it.
 */

import { DATE_REEL, NODES, REEL_HEIGHT, rowLook, SIDE, type Reel } from './date-reel-model.ts'
import { mod, valueAt, type Spec } from './date-reel-value.ts'

/** A finger on a reel: where it pressed, where the reel was, its last moves, and how far it went. */
export type Drag = { y0: number; pos0: number; samples: { t: number; y: number }[]; moved: number; pointer: number }

export type View = {
  reel: Reel
  el: HTMLElement
  input: HTMLInputElement
  drum: HTMLElement[]
  lens: HTMLElement[]
  shown: string[]
  drag: Drag | null
  /** A number is being typed into the input: it is not written over. */
  typing: boolean
}

const el = (doc: Document, tag: string, attr: string, style?: Partial<CSSStyleDeclaration>): HTMLElement => {
  const node = doc.createElement(tag)
  node.setAttribute(attr, '')
  Object.assign(node.style, style)
  return node
}

/** The rows of a drum: ten and one nodes, each laid at the band and turned by `drawView`. */
function rows(doc: Document, attr: string, top?: number): HTMLElement {
  const drum = el(doc, 'span', attr)
  drum.setAttribute('aria-hidden', 'true')
  for (let i = 0; i < NODES; i++) {
    const row = el(doc, 'span', 'data-glass-date-reel-row', {
      height: `${DATE_REEL.row}px`,
      marginTop: `${-DATE_REEL.row / 2}px`,
      lineHeight: `${DATE_REEL.row}px`,
      opacity: '0',
      ...(top === undefined ? {} : { top: `${top}px` }),
    })
    drum.append(row)
  }
  return drum
}

/** The column of a reel: as wide as its widest entry (`widest`), `label` the name of the input. */
export function buildView(doc: Document, reel: Reel, widest: readonly string[], label: string): View {
  const column = el(doc, 'div', 'data-glass-date-reel-reel', { height: `${REEL_HEIGHT}px` })
  column.dataset['glassDateReelReel'] = reel.spec.type
  // As wide as its widest entry: every name in one grid cell.
  const sizer = el(doc, 'span', 'data-glass-date-reel-sizer', {
    height: `${DATE_REEL.row}px`,
    lineHeight: `${DATE_REEL.row}px`,
    marginTop: `${REEL_HEIGHT / 2 - DATE_REEL.row / 2}px`,
  })
  sizer.setAttribute('aria-hidden', 'true')
  for (const text of widest) {
    const cell = doc.createElement('span')
    cell.textContent = text
    sizer.append(cell)
  }
  const drum = rows(doc, 'data-glass-date-reel-drum')
  const lens = rows(doc, 'data-glass-date-reel-lens', DATE_REEL.row / 2)
  Object.assign(lens.style, { top: `${REEL_HEIGHT / 2 - DATE_REEL.row / 2}px`, height: `${DATE_REEL.row}px` })
  const input = doc.createElement('input')
  input.type = 'number'
  input.dataset['glassDateReelInput'] = ''
  input.setAttribute('inputmode', 'none')
  input.setAttribute('autocomplete', 'off')
  input.setAttribute('aria-label', label)
  column.append(sizer, drum, lens, input)
  return {
    reel,
    el: column,
    input,
    drum: [...drum.children].filter((c): c is HTMLElement => c instanceof HTMLElement),
    lens: [...lens.children].filter((c): c is HTMLElement => c instanceof HTMLElement),
    shown: [],
    drag: null,
    typing: false,
  }
}

/** Lays the reel's rows on the drum. */
export function drawView(v: View): void {
  const { reel } = v
  const { spec } = reel
  const base = Math.round(reel.pos)
  for (let k = -SIDE; k <= SIDE; k++) {
    const i = base + k
    const slot = mod(i, NODES)
    const look = rowLook(i - reel.pos)
    const inside = spec.cyclic || (i >= 0 && i < spec.count)
    const text = inside ? spec.label(valueAt(spec, i)) : ''
    for (const [nodes, lens] of [
      [v.drum, false],
      [v.lens, true],
    ] as const) {
      const node = nodes[slot]
      const at = slot + (lens ? NODES : 0)
      if (node === undefined) continue
      if (v.shown[at] !== text) {
        node.textContent = text
        v.shown[at] = text
      }
      node.style.transform = look.transform
      node.style.opacity = lens ? (look.visible ? '1' : '0') : look.opacity
    }
  }
}

/** What assistive technology and the form read of the input: the reel's range, value and the name of the entry. */
export function showInput(v: View, spec: Spec = v.reel.spec): void {
  const { input } = v
  const last = spec.min + (spec.count - 1) * spec.step
  input.min = String(spec.min)
  input.max = String(last)
  input.step = String(spec.step)
  input.setAttribute('aria-valuetext', spec.label(v.reel.value))
  if (!v.typing) input.value = String(v.reel.value)
}
