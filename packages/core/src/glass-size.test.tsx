import { afterEach, describe, expect, it } from 'vite-plus/test'

import { createCheckbox } from './checkbox.ts'
import { frameOf as boxFrame } from './checkbox-look.ts'
import { createSwitch } from './switch.ts'
import { frameOf as trackFrame } from './switch-look.ts'

const hosts: HTMLElement[] = []
/** A control of the page's own markup, as a server renders it: the size it has in glass.css is its own `data-glass-size`. */
function control(dataset: Record<string, string>): HTMLElement {
  const element = document.createElement('span')
  Object.assign(element.dataset, dataset)
  const input = document.createElement('input')
  input.type = 'checkbox'
  element.append(input)
  document.body.append(element)
  hosts.push(element)
  return element
}

afterEach(() => {
  for (const host of hosts.splice(0)) host.remove()
})

const px = (length: string): number => Number(length.replace('px', ''))
const canvasOf = (element: HTMLElement): HTMLCanvasElement => {
  const found = element.querySelector('canvas')
  if (found === null) throw new Error('no canvas')
  return found
}

describe('a size or shape the element already has', () => {
  it('is the size of the switch glass, whatever the options say (the css box is that size)', () => {
    const element = control({ glassSize: 'lg' })
    const glass = createSwitch(element, { size: 'md' })
    const { width, height } = trackFrame('lg')
    expect(px(canvasOf(element).style.width)).toBeCloseTo(width, 2)
    expect(px(canvasOf(element).style.height)).toBeCloseTo(height, 2)
    glass.destroy()
  })

  it('is the size of the checkbox glass, and its shape the glass has', () => {
    const element = control({ glassSize: 'lg', glassShape: 'circle' })
    const glass = createCheckbox(element, { size: 'sm', shape: 'rounded' })
    const { width, height } = boxFrame('lg')
    expect(px(canvasOf(element).style.width)).toBeCloseTo(width, 2)
    expect(px(canvasOf(element).style.height)).toBeCloseTo(height, 2)
    glass.destroy()
    // (Taken off, it leaves the element's own size and shape as they were.)
    expect(element.dataset['glassSize']).toBe('lg')
    expect(element.dataset['glassShape']).toBe('circle')
  })

  it('does not take a size it does not know', () => {
    const element = control({ glassSize: 'huge' })
    const glass = createSwitch(element, { size: 'sm' })
    const { width } = trackFrame('sm')
    expect(px(canvasOf(element).style.width)).toBeCloseTo(width, 2)
    glass.destroy()
  })
})
