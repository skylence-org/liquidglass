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
          try {
            localStorage.setItem('liquidglass-theme', theme)
          } catch {
            // Private mode or blocked storage: the theme still turns, it just is not kept.
          }
        })
      }}
    >
      Toggle theme
    </button>
  )
}
