'use client'

import { turnTheme } from '@skylence-ai/liquidglass/page-effects'

/** Turns the page into the other theme behind a wave (page-effects, `turnTheme`): the theme is on <html data-theme>. */
export function ThemeToggle() {
  return (
    <button
      type="button"
      className="theme-toggle"
      onClick={(event) => {
        const to = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'
        turnTheme(to, event.currentTarget, (theme) => {
          document.documentElement.dataset.theme = theme
        })
      }}
    >
      Toggle theme
    </button>
  )
}
