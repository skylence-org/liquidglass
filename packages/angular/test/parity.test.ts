import { Component, input, inputBinding } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { GlassButton, type GlassButtonSize } from '@skylence-ai/liquidglass-angular'
import { describe, expect, it } from 'vite-plus/test'

import { button, render } from './helpers.ts'
import { reactButton, shape } from './react.ts'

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
