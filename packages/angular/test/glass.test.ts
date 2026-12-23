import { Component, ElementRef, signal, viewChild } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { Glass } from '@skylence-ai/liquidglass-angular'
import { afterEach, describe, expect, it } from 'vite-plus/test'

import { backdrop, removeBackdrops, render, watchTier } from './helpers.ts'

/** The displacement scale of the filter in the page. */
const scale = (): string | null =>
  document.querySelector('svg[data-glass-filters] feDisplacementMap')?.getAttribute('scale') ?? null

const filters = (): number => document.querySelectorAll('svg[data-glass-filters] filter').length

/** The element with this id; the test fails when there is none. */
function byId(id: string): HTMLElement {
  const found = document.querySelector<HTMLElement>(`#${id}`)
  if (found === null) throw new Error(`no #${id}`)
  return found
}

const box = 'position:absolute;left:20px;top:20px;width:120px;height:40px'

afterEach(removeBackdrops)

describe('Glass', () => {
  it('is an lg-glass block with data-glass', async () => {
    await render('<lg-glass id="g" class="card">Hello</lg-glass>', [Glass])
    const element = byId('g')
    expect(element.tagName).toBe('LG-GLASS')
    expect(element.dataset['glass']).toBe('')
    expect(element.dataset['glassMaterial']).toBeUndefined()
    expect(getComputedStyle(element).display).toBe('block')
    expect(element.textContent).toBe('Hello')
  })

  it('adds the refraction tier after rendering, and takes it off when destroyed', async () => {
    const fixture = await render('<lg-glass id="g" />', [Glass])
    const element = byId('g')
    expect(element.dataset['glassTier']).toBe('svg')
    expect(filters()).toBe(1)
    fixture.destroy()
    expect(element.dataset['glassTier']).toBeUndefined()
    expect(filters()).toBe(0)
  })

  it('keeps the tier and its filter when its class and style change', async () => {
    const name = signal('a')
    const width = signal(200)
    const fixture = await render('<lg-glass id="g" [class]="name()" [style.width.px]="width()" />', [Glass], {
      name,
      width,
    })
    name.set('b')
    width.set(260)
    await fixture.whenStable()
    const element = byId('g')
    expect(element.className).toBe('b')
    expect(element.style.width).toBe('260px')
    expect(element.dataset['glassTier']).toBe('svg')
    expect(element.style.getPropertyValue('--glass-refraction')).toMatch(/^url\(#liquidglass-\d+\)$/u)
    expect(filters()).toBe(1)
  })

  it('remakes the filter when the refraction changes', async () => {
    const refraction = signal(4)
    const fixture = await render('<lg-glass id="g" [refraction]="refraction()" />', [Glass], { refraction })
    expect(scale()).toBe('8')
    refraction.set(10)
    await fixture.whenStable()
    expect(scale()).toBe('20')
    expect(filters()).toBe(1)
  })

  it('draws itself from a backdrop given as an ElementRef, and keeps its canvas when its text changes', async () => {
    const text = signal('Save')
    const fixture = await render(`<lg-glass id="b" [backdrop]="ref" style="${box}">{{ text() }}</lg-glass>`, [Glass], {
      ref: new ElementRef(backdrop('#ff0000')),
      text,
    })
    const glass = byId('b')
    await expect.poll(() => glass.dataset['glassTier']).toBe('webgl2')
    expect(glass.querySelectorAll('canvas[data-glass-canvas]')).toHaveLength(1)
    text.set('Saved')
    await fixture.whenStable()
    expect(glass.textContent).toBe('Saved')
    expect(glass.querySelectorAll('canvas[data-glass-canvas]')).toHaveLength(1)
    expect(glass.dataset['glassTier']).toBe('webgl2')
  })

  it('passes interactive on to the glass, which then swells under the mouse', async () => {
    await render(`<lg-glass id="i" [backdrop]="scene" [interactive]="true" style="${box}" />`, [Glass], {
      scene: backdrop(),
    })
    const glass = byId('i')
    await expect.poll(() => glass.dataset['glassTier']).toBe('webgl2')
    expect(glass.getAttributeNames()).not.toContain('interactive')
    expect(glass.style.scale).toBe('')
    glass.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }))
    await expect.poll(() => Number(glass.style.scale)).toBeGreaterThan(1)
  })

  it('reads a template reference to a sibling backdrop once it has rendered, making one glass', async () => {
    const tiers = watchTier('r')
    await render(
      '<canvas #scene width="200" height="100"></canvas><lg-glass id="r" [backdrop]="scene" style="width:120px;height:40px" />',
      [Glass],
    )
    await expect.poll(() => byId('r').dataset['glassTier']).toBe('webgl2')
    // One glass, made with the backdrop: never a first one without it that is then taken off.
    expect(tiers()).toEqual([null, 'svg', 'webgl2'])
  })

  it('reads a backdrop from a viewChild signal, making one glass', async () => {
    const tiers = watchTier('v')
    const fixture = TestBed.createComponent(ViewChildHero)
    await fixture.whenStable()
    await expect.poll(() => byId('v').dataset['glassTier']).toBe('webgl2')
    expect(tiers()).toEqual([null, 'svg', 'webgl2'])
  })

  it('takes a selector for the closest ancestor to draw from, as Liquid Glass UI does', async () => {
    await render(
      `<section data-stage style="position:relative;width:200px;height:100px;background:#00f">
        <lg-glass id="q" backdrop="[data-stage]" style="${box}" />
      </section>`,
      [Glass],
    )
    await expect.poll(() => byId('q').dataset['glassTier']).toBe('webgl2')
  })

  it('remakes its glass as tinted when the material changes, and marks it so', async () => {
    const material = signal('clear')
    const fixture = await render(
      '<lg-glass id="t" [material]="material()" style="width:120px;height:40px;background-color:#3b82f6" />',
      [Glass],
      { material },
    )
    const glass = byId('t')
    expect(glass.dataset['glassTier']).toBe('svg')
    expect(glass.dataset['glassMaterial']).toBeUndefined()
    material.set('tinted')
    await fixture.whenStable()
    expect(glass.dataset['glassMaterial']).toBe('tinted')
    await expect.poll(() => glass.dataset['glassTier']).toBe('webgl2')
    expect(filters()).toBe(0)
  })
})

/** The backdrop as a component reads its own template: through a viewChild signal. */
@Component({
  imports: [Glass],
  template:
    '<canvas #canvas width="200" height="100"></canvas><lg-glass id="v" [backdrop]="scene()" style="width:120px;height:40px" />',
})
class ViewChildHero {
  readonly scene = viewChild<ElementRef<HTMLCanvasElement>>('canvas')
}
