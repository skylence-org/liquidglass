import { useRef } from 'react'

/**
 * Keeps focus where it was while a popup is taken down and made again (React does it when a look prop changes while it
 * is open): `destroy` notes the control of `node` that has focus, and `give` puts focus back on it once the new popup
 * has opened, instead of leaving it on the popup itself.
 */
export function useKeptFocus(): {
  destroy: (node: HTMLElement | null, made: { destroy: () => void } | null) => void
  give: (node: HTMLElement | null) => void
} {
  const kept = useRef<HTMLElement | null>(null)
  return {
    destroy(node, made) {
      const active = node?.ownerDocument.activeElement
      kept.current = active instanceof HTMLElement && node?.contains(active) === true ? active : null
      made?.destroy()
    },
    give(node) {
      if (kept.current !== null && node?.contains(kept.current) === true) kept.current.focus({ preventScroll: true })
      kept.current = null
    },
  }
}
