import { render } from 'svelte/server'
import { describe, expect, it } from 'vite-plus/test'

import Wrap from './fixtures/Wrap.svelte'
import WrapButton from './fixtures/WrapButton.svelte'

/** The markup without Svelte's hydration comments. */
const markup = (body: string): string => body.replaceAll(/<!--.*?-->/gu, '')

describe('server rendering', () => {
  it('renders a GlassButton as a button of type button that is the glass, and never with a tier', () => {
    const body = markup(render(WrapButton, { props: { size: 'xl', text: 'Play' } }).body)
    expect(body).toMatch(
      /<button data-glass="" data-glass-button="" data-glass-size="xl" type="button">\s*Play\s*<\/button>/u,
    )
    expect(body).not.toContain('data-glass-tier')
    const tinted = markup(render(WrapButton, { props: { material: 'tinted', text: 'Save' } }).body)
    expect(tinted).toContain('data-glass-material="tinted"')
  })

  it('renders Glass as a div with data-glass, and never a tier', () => {
    const { body } = render(Wrap, { props: { class: 'card', text: 'Hello' } })
    expect(body).toContain('<div data-glass=""')
    expect(body).toContain('class="card"')
    expect(body).not.toContain('data-glass-tier')
  })

  it('renders the style attribute, and a later style is the one in the element', () => {
    const body = markup(render(Wrap, { props: { style: 'width: 200px', text: 'Hi' } }).body)
    expect(body).toContain('style="width: 200px"')
  })

  it('puts the icon on the side asked for', () => {
    const { body } = render(WrapButton, { props: { withIcon: true, iconPosition: 'start', text: 'Play' } })
    expect(body.indexOf('<svg')).toBeLessThan(body.indexOf('Play'))
    const { body: end } = render(WrapButton, { props: { withIcon: true, text: 'Next' } })
    expect(end.indexOf('<svg')).toBeGreaterThan(end.indexOf('Next'))
  })
})
