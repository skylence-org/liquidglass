import { expect, test } from '@playwright/test'

// Throwaway proof for the ci-speed lane: never merged.
test('planted flake', async ({ page }, testInfo) => {
  await page.goto('about:blank')
  expect(testInfo.retry).toBe(1)
})
