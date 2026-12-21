import { afterEach, describe, expect, it, vi } from 'vite-plus/test'

import { watchChecked } from './switch-input.ts'

const inputs: HTMLInputElement[] = []
function checkbox(): HTMLInputElement {
  const input = document.createElement('input')
  input.type = 'checkbox'
  document.body.append(input)
  inputs.push(input)
  return input
}

afterEach(() => {
  for (const input of inputs.splice(0)) input.remove()
})

describe('watchChecked', () => {
  it('hears the checked attribute written on an input nobody has touched (it is checked natively, no event says so)', async () => {
    const input = checkbox()
    const changed = vi.fn<() => void>()
    const off = watchChecked(input, changed)
    input.setAttribute('checked', '')
    expect(input.checked).toBe(true)
    await expect.poll(() => changed.mock.calls.length).toBe(1)
    off()
  })

  it('hears the attribute taken off again, and stops hearing once it is taken off the input', async () => {
    const input = checkbox()
    input.setAttribute('checked', '')
    const changed = vi.fn<() => void>()
    const off = watchChecked(input, changed)
    input.removeAttribute('checked')
    await expect.poll(() => changed.mock.calls.length).toBe(1)
    off()
    input.setAttribute('checked', '')
    await new Promise<void>((resolve) => {
      queueMicrotask(resolve)
    })
    expect(changed).toHaveBeenCalledTimes(1)
  })
})
