import { expect, test } from '@playwright/test'

// Throwaway proof for the ci-speed lane: never merged.
test.only('planted only', async ({ page }) => {
  await page.goto('about:blank')
  expect(1).toBe(1)
})
