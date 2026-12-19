import { flushSync } from 'react-dom'
import { createRoot, type Root } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vite-plus/test'
import { userEvent } from 'vite-plus/test/browser'

import { GlassInput } from './input.tsx'
import { GlassInputError } from './input-error.tsx'
import { frames } from './test-helpers.ts'

beforeAll(async () => {
  const link = document.createElement('link')
  link.rel = 'stylesheet'
  link.href = new URL('../../core/glass.css', import.meta.url).href
  const loaded = new Promise((resolve, reject) => {
    link.addEventListener('load', resolve)
    link.addEventListener('error', reject)
  })
  document.head.append(link)
  await loaded
})

let root: Root | null = null
let host: HTMLElement | null = null

async function render(node: React.ReactNode): Promise<void> {
  host = document.createElement('div')
  host.style.cssText = 'position:absolute;left:40px;top:160px'
  document.body.append(host)
  root = createRoot(host)
  const mounted = root
  flushSync(() => {
    mounted.render(node)
  })
  await frames()
}

afterEach(() => {
  root?.unmount()
  host?.remove()
  root = null
  host = null
})

const pills = (): HTMLElement[] => [...(host?.querySelectorAll<HTMLElement>('[data-glass-error-pill]') ?? [])]
const input = (): HTMLInputElement => {
  const found = host?.querySelector('input')
  if (found === null || found === undefined) throw new Error('no input')
  return found
}
const submit = (): void => {
  host?.querySelector('form')?.requestSubmit()
}

function Form({ onShown, hideAfter }: { onShown?: (shown: boolean) => void; hideAfter?: number }): React.ReactNode {
  return (
    <form noValidate={false}>
      <GlassInput tier="css" required aria-label="Email" name="email" />
      <GlassInputError match="valueMissing" hideAfter={hideAfter} onShownChange={onShown}>
        Enter your email.
      </GlassInputError>
      <button type="submit">Send</button>
    </form>
  )
}

describe('GlassInputError', () => {
  it('writes its message into the page, hidden, on the server', () => {
    const html = renderToString(<GlassInputError>Enter your email.</GlassInputError>)
    expect(html).toContain('data-glass-error')
    expect(html).toContain('Enter your email.')
  })

  it('shows a pill on a failed submit, describes the input by the message, and tells the owner', async () => {
    const shown = vi.fn<(shown: boolean) => void>()
    await render(<Form onShown={shown} hideAfter={0} />)
    expect(pills()).toHaveLength(0)
    expect(input().getAttribute('aria-describedby')).toBeNull()
    submit()
    expect(pills()).toHaveLength(1)
    expect(pills()[0]?.textContent).toBe('Enter your email.')
    expect(input().getAttribute('aria-describedby')).not.toBeNull()
    expect(shown).toHaveBeenLastCalledWith(true)
    await userEvent.fill(input(), 'a@b.c')
    expect(shown).toHaveBeenLastCalledWith(false)
  })

  it('takes its pills off on unmount', async () => {
    await render(<Form hideAfter={0} />)
    submit()
    expect(pills()).toHaveLength(1)
    flushSync(() => {
      root?.render(<span />)
    })
    expect(pills()).toHaveLength(0)
    expect(document.querySelector('[data-glass-error]')).toBeNull()
  })
})
