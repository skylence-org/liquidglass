import { renderToString } from 'react-dom/server'
import { render } from 'svelte/server'
import { describe, expect, it } from 'vite-plus/test'

import { CASES } from './cases.ts'
import { parse } from './shape.ts'

describe('the same markup as the React binding on the server', () => {
  it.each(CASES)('$name', ({ react, svelte }) => {
    const { component, props } = svelte()
    expect(parse(render(component, { props }).body)).toEqual(parse(renderToString(react())))
  })
})
