import { setFlagsFromString } from 'node:v8'
import { runInNewContext } from 'node:vm'

import { expect, it, vi } from 'vite-plus/test'

import type { toast as vue } from '../packages/vue/src/toast.ts'

// `toast()` in Node, where a server renders the page and no toaster ever stands.

// The glass itself stays out: it is made in the browser alone, and Node would look for its built package.
vi.mock('@skylence-ai/liquidglass', () => ({}))

/** Collects what nothing holds any more: node's own `gc`, without a flag on the command line. */
function collect(): void {
  setFlagsFromString('--expose-gc')
  const gc: unknown = runInNewContext('gc')
  if (typeof gc !== 'function') throw new TypeError('node has no gc')
  Reflect.apply(gc, undefined, [])
}

type Toast = typeof vue

/** Asks for toasts as a request would, and gives a weak hold on what each was asked with. */
function request(toast: Toast): WeakRef<object>[] {
  const content = { title: 'Saved' }
  const patch = { title: 'Saved again' }
  const messages = { loading: 'Saving', success: 'Saved', error: 'Not saved' }
  toast(content)
  toast.update('a', patch)
  void toast.promise(Promise.resolve(), messages)
  return [content, patch, messages].map((held) => new WeakRef(held))
}

it.each([
  'react/src/toast.tsx',
  'vue/src/toast.ts',
  'svelte/src/toast.ts',
  'solid/src/toast.ts',
  'angular/src/toast.ts',
])(
  '%s: a toast asked for on the server is dropped, not held for a toaster',
  async (file) => {
    // (By its path: this folder's type check has no JSX, which React's file is written in.)
    const { toast } = (await import(new URL(`../packages/${file}`, import.meta.url).href)) as { toast: Toast }
    const held = request(toast)
    // (A weak hold keeps its object until the task that made it is over.)
    await new Promise((resolve) => {
      setImmediate(resolve)
    })
    collect()
    expect(held.map((ref) => ref.deref())).toEqual([undefined, undefined, undefined])
    // (The framework itself is loaded within the test, which takes seconds beside browsers at work.)
  },
  60_000,
)
