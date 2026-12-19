/**
 * The keys of a tab list (the WAI-ARIA tabs pattern): which tab an arrow, Home or End moves to.
 */

export type TabsOrientation = 'horizontal' | 'vertical'

/**
 * The index a key moves to from `current` (-1: no tab is current), among tabs of which `enabled`
 * says whether each can be reached: the next or previous one along the list's axis (wrapping, as the
 * pattern has it), or the first or last. Null for any other key, and when no tab can be reached.
 * Along a horizontal list the arrows swap in a right-to-left one.
 */
export function moveTo(
  key: string,
  current: number,
  enabled: readonly boolean[],
  orientation: TabsOrientation,
  rtl: boolean,
): number | null {
  const count = enabled.length
  const step = stepOf(key, orientation, rtl)
  if (step === null || !enabled.includes(true)) return null
  if (step === 'first') return enabled.indexOf(true)
  if (step === 'last') return enabled.lastIndexOf(true)
  // From no current tab, forward starts at the first and backward at the last.
  let at = current < 0 ? (step === 1 ? -1 : count) : current
  for (let tried = 0; tried < count; tried++) {
    at = (at + step + count) % count
    if (enabled[at] === true) return at
  }
  return null
}

function stepOf(key: string, orientation: TabsOrientation, rtl: boolean): 1 | -1 | 'first' | 'last' | null {
  if (key === 'Home') return 'first'
  if (key === 'End') return 'last'
  if (orientation === 'vertical') {
    if (key === 'ArrowDown') return 1
    return key === 'ArrowUp' ? -1 : null
  }
  if (key === 'ArrowRight') return rtl ? -1 : 1
  if (key === 'ArrowLeft') return rtl ? 1 : -1
  return null
}
