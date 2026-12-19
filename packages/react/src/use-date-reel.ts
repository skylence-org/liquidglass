import { createDateReel, type GlassDateReel, type GlassDateReelOptions } from '@skylence-ai/liquidglass'
import { useEffect, useReducer, useRef, type RefObject } from 'react'

/** What the reels are made with: everything but the value and what answers to it. */
export type Setup = Omit<GlassDateReelOptions, 'value' | 'onValueChange'>

export type Say = {
  value: string | null | undefined
  defaultValue: string | null | undefined
  onValueChange: ((value: string) => void) | undefined
}

/**
 * Makes the reels of the element in `host`, again when a setting changes (from the value they show then),
 * and turns them to `value` when it is a new one. A controlled picker (a `value`) shows what its value
 * says: when a reel comes to rest the parent answers, and the reels are put right if it did not follow.
 */
export function useDateReel(host: RefObject<HTMLElement | null>, setup: Setup, say: Say): void {
  const made = useRef<GlassDateReel | null>(null)
  const kept = useRef<string | null>(null)
  const [, again] = useReducer((n: number) => n + 1, 0)
  // Read when a reel is made or answers, not when the effect was set up.
  const latest = useRef(say)
  latest.current = say
  const { mode, min, max, hourCycle, locale, minuteStep, intro, disabled, readOnly, name, form } = setup
  useEffect(() => {
    const node = host.current
    const { value, defaultValue } = latest.current
    const reels =
      node === null
        ? null
        : createDateReel(node, {
            mode,
            value: value === undefined ? (kept.current ?? defaultValue) : value,
            min,
            max,
            hourCycle,
            locale,
            minuteStep,
            intro,
            disabled,
            readOnly,
            name,
            form,
            onValueChange: (next) => {
              latest.current.onValueChange?.(next)
              if (latest.current.value !== undefined) again()
            },
          })
    made.current = reels
    return () => {
      kept.current = reels?.value ?? null
      reels?.destroy()
      made.current = null
    }
  }, [host, mode, min, max, hourCycle, locale, minuteStep, intro, disabled, readOnly, name, form])
  // A value from outside turns the reels to it. The same value again leaves them as they are.
  useEffect(() => {
    const { value } = say
    if (value !== undefined && made.current !== null && made.current.value !== value) made.current.setValue(value)
  })
}
