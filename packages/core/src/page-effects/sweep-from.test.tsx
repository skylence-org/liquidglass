import { afterEach, describe, expect, it } from 'vite-plus/test'

import { sweepFrom } from './sweep.ts'

afterEach(() => {
  document.body.replaceChildren()
})

/** An element of 200 × 40 px, 100 px in and 60 px down. */
function control(html: string): HTMLElement {
  const box = document.createElement('div')
  box.style.cssText = 'position:fixed;left:100px;top:60px;width:200px;height:40px'
  box.innerHTML = html
  document.body.append(box)
  return box
}

describe('sweepFrom', () => {
  it("aims a ring at a control's middle", () => {
    const button = control('')
    const from = sweepFrom(button, 'center')
    expect(from.at).toEqual({ x: 200, y: 80 })
    expect(from.under).toBe(button)
  })

  it("aims a ring at the end of a slide's track, where its thumb ended, and from under the thumb", () => {
    const slide = control('<span data-glass-slide="disc"></span><input type="range">')
    slide.dataset['glassValue'] = '100'
    for (const pressed of [slide, ...slide.querySelectorAll('input')]) {
      const from = sweepFrom(pressed, 'center')
      expect(from.at).toEqual({ x: 280, y: 80 })
      expect(from.keep).toBe(slide)
      expect(from.under).toBe(slide.querySelector('[data-glass-slide="disc"]'))
    }
  })

  it('takes a slide of your own by its role', () => {
    const slide = control('')
    slide.setAttribute('role', 'slider')
    const from = sweepFrom(slide, 'center')
    expect(from.at).toEqual({ x: 280, y: 80 })
    expect(from.under).toBe(slide)
  })

  it("stays in line with a slide's middle from a side", () => {
    const slide = control('')
    slide.dataset['glassValue'] = '100'
    expect(sweepFrom(slide, 'top').at).toEqual({ x: 200, y: 0 })
    expect(sweepFrom(slide, 'left').at).toEqual({ x: 0, y: 80 })
  })
})
