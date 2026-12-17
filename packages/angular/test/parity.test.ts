import { Component, input, inputBinding } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { GlassButton, GlassCard, type GlassButtonSize } from '@skylence-ai/liquidglass-angular'
import { describe, expect, it } from 'vite-plus/test'

import { button, render } from './helpers.ts'
import { reactButton, reactCard, shape, type CardProps } from './react.ts'

type Material = 'clear' | 'tinted' | undefined

/**
 * Angular's GlassButton with the same inputs, bound (a plain attribute would stay on the element as
 * Angular leaves it). The template is a string of its own so that a formatter leaves its text as it
 * is: the label's whitespace is compared too.
 */
const template =
  '<button lgGlassButton id="b" [tier]="\'css\'" [size]="size()" [material]="material()" [iconPosition]="position()">' +
  '<svg lgIcon data-icon=""></svg>Play</button>'

@Component({ imports: [GlassButton], template })
class AngularButton {
  readonly size = input.required<GlassButtonSize>()
  readonly material = input.required<Material>()
  readonly position = input.required<'start' | 'end'>()
}

describe('GlassButton renders the DOM React does', () => {
  const sizes: GlassButtonSize[] = ['sm', 'md', 'lg', 'xl']
  const materials: Material[] = [undefined, 'clear', 'tinted']
  for (const size of sizes)
    for (const material of materials)
      for (const position of ['start', 'end'] as const)
        it(`size ${size}, material ${String(material)}, icon at the ${position}`, async () => {
          const expected = reactButton({ id: 'b', tier: 'css', size, material, iconPosition: position }, 'Play')
          const fixture = TestBed.createComponent(AngularButton, {
            bindings: [
              inputBinding('size', () => size),
              inputBinding('material', () => material),
              inputBinding('position', () => position),
            ],
          })
          await fixture.whenStable()
          expect(shape(button())).toEqual(expected)
        })

  it('with type, disabled and aria-label of its own, passed through', async () => {
    const expected = reactButton({ id: 'b', tier: 'css', type: 'submit', disabled: true, 'aria-label': 'Go' }, 'Play')
    await render(
      '<button lgGlassButton id="b" [tier]="\'css\'" type="submit" disabled aria-label="Go"><svg lgIcon data-icon=""></svg>Play</button>',
      [GlassButton],
    )
    expect(shape(button())).toEqual(expected)
  })
})

describe('GlassCard renders the DOM React does', () => {
  const looks: { name: string; inputs: string; props: CardProps }[] = [
    { name: 'no inputs', inputs: '', props: {} },
    { name: 'tinted', inputs: '[material]="\'tinted\'"', props: { material: 'tinted' } },
    { name: 'a tint', inputs: '[tint]="0.3"', props: { tint: 0.3 } },
    { name: 'no blur', inputs: '[blur]="0"', props: { blur: 0 } },
    { name: 'a tint and a blur out of range', inputs: '[tint]="1.4" [blur]="-2"', props: { tint: 1.4, blur: -2 } },
    {
      name: 'tinted, with a tint and a blur',
      inputs: '[material]="\'tinted\'" [tint]="0.3" [blur]="8"',
      props: { material: 'tinted', tint: 0.3, blur: 8 },
    },
  ]
  for (const { name, inputs, props } of looks)
    it(`with ${name}`, async () => {
      const expected = reactCard({ id: 'b', tier: 'css', className: 'x', ...props }, 'Istanbul')
      await render(`<div lgGlassCard id="b" class="x" [tier]="'css'" ${inputs}>Istanbul</div>`, [GlassCard])
      expect(shape(button())).toEqual(expected)
    })

  it('with attributes and a style of its own, passed through', async () => {
    const expected = reactCard(
      { id: 'b', tier: 'css', tint: 0.5, 'aria-label': 'Weather', role: 'group', style: { width: 200 } },
      'Hi',
    )
    await render(
      '<div lgGlassCard id="b" [tier]="\'css\'" [tint]="0.5" aria-label="Weather" role="group" style="width: 200px">Hi</div>',
      [GlassCard],
    )
    expect(shape(button())).toEqual(expected)
  })
})
