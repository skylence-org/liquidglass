import { expect, test } from '@playwright/test'

import { glass, mount, run } from './interactive-page.ts'

// A page without glass.css (forgotten, or late): nothing there says where the glass's canvas lies.
test('glass whose stylesheet is missing keeps the size of its content', async ({ page }) => {
  await mount(page, { g: [40, 40, 0, 0, 'width:auto;height:auto;padding:10px 20px'] }, '#fff', { skipDraws: true })
  await page.evaluate(() => {
    document.querySelector('link')?.remove()
    document.querySelector('#g')?.append('Play')
  })
  const size = (): Promise<number[]> =>
    page.evaluate(() => {
      const { width, height } = (document.querySelector('#g') as HTMLElement).getBoundingClientRect()
      return [width, height]
    })
  const before = await size()
  await glass(page, ['g'])
  await run(page, 1000)
  expect(await size()).toEqual(before)
})
