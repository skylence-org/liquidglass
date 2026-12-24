import { readFileSync } from 'node:fs'

import type { Page } from '@playwright/test'

type Clip = { x: number; y: number; width: number; height: number }

/** How far the picture of this part of the page is from a reference over the whole of it: the largest step of a channel, the mean, and the share of channels more than 1 apart. */
export async function difference(
  p: Page,
  reference: string,
  clip: Clip,
): Promise<{ max: number; mean: number; over: number }> {
  const shot = await p.screenshot({ clip })
  const expected = readFileSync(new URL(`reference/${reference}`, import.meta.url))
  return p.evaluate(
    async ([a, b]) => {
      // It runs in the page, so it is written inside what page.evaluate sends there.
      // oxlint-disable-next-line unicorn/consistent-function-scoping
      const load = async (bytes: readonly number[]): Promise<ImageData> => {
        const image = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }))
        const canvas = new OffscreenCanvas(image.width, image.height)
        const ctx = canvas.getContext('2d')
        ctx?.drawImage(image, 0, 0)
        return ctx?.getImageData(0, 0, image.width, image.height) ?? new ImageData(1, 1)
      }
      const [ours, theirs] = await Promise.all([load(a), load(b)])
      if (ours.width !== theirs.width || ours.height !== theirs.height) return { max: 255, mean: 255, over: 1 }
      let max = 0
      let sum = 0
      let over = 0
      for (let i = 0; i < ours.data.length; i++) {
        if (i % 4 === 3) continue
        const d = Math.abs((ours.data[i] ?? 0) - (theirs.data[i] ?? 0))
        max = Math.max(max, d)
        sum += d
        if (d > 1) over++
      }
      const count = (ours.data.length / 4) * 3
      return { max, mean: sum / count, over: over / count }
    },
    [[...shot], [...expected]] as const,
  )
}
