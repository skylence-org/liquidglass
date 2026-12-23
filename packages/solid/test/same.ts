import type { ReactNode } from 'react'
import type { JSX } from 'solid-js'

/** One component with the same props in both frameworks. */
export type Case = { name: string; react: () => ReactNode; solid: () => JSX.Element }

export const ignore = (): void => {}
export const tier = 'css'

/** A list of cases, and what adds one to it. */
export function list(): {
  cases: Case[]
  same: (name: string, props: object, react: () => ReactNode, solid: () => JSX.Element) => void
} {
  const cases: Case[] = []
  return {
    cases,
    same(name, props, react, solid) {
      cases.push({ name: `${name} ${JSON.stringify(props)}`, react, solid })
    },
  }
}
