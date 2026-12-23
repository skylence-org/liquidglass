import { test } from '@playwright/test'

/**
 * The key that goes to the next control. Safari on a Mac leaves buttons out of Tab as it comes (a setting of its own,
 * "Press Tab to highlight each item on a webpage"), and Option with Tab reaches them: there the tests press that.
 */
export const tabKey = (): string =>
  process.platform === 'darwin' && test.info().project.name === 'webkit' ? 'Alt+Tab' : 'Tab'
