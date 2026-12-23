import type { ReactNode } from 'react'
import { createRawSnippet, type Component } from 'svelte'

type Page = { component: Component<Record<string, unknown>>; props: Record<string, unknown> }
/** One component with the same props in both frameworks. */
export type Case = { name: string; react: () => ReactNode; svelte: () => Page }

export const ignore = (): void => {}
export const tier = 'css'
/** An element as a snippet. */
export const html = (markup: string): ReturnType<typeof createRawSnippet> =>
  createRawSnippet(() => ({ render: () => markup }))

/** A component with its props, typed together, for a list that holds any component. */
export const page = <P extends object>(component: Component<P, object>, props: NoInfer<P>): Page =>
  // The list renders each page with its own props only.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  ({ component, props }) as unknown as Page

/** A list of cases, and what adds one to it. */
export function list(): {
  cases: Case[]
  same: (name: string, props: object, reactPage: () => ReactNode, sveltePage: () => Page) => void
} {
  const cases: Case[] = []
  return {
    cases,
    same(name, props, reactPage, sveltePage) {
      cases.push({ name: `${name} ${JSON.stringify(props)}`, react: reactPage, svelte: sveltePage })
    },
  }
}
