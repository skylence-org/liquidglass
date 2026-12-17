import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

import type { Component, JSX } from 'solid-js'
import { createComponent, renderToString } from 'solid-js/web'

/** The part of a Vitest browser command's context this one uses. */
type Context = { project: { config: { root: string } } }
type Rendered = Component<Record<string, unknown>>
type ServerBuild = { Glass: Rendered; GlassButton: Rendered; GlassCard: Rendered }

function isServerBuild(value: unknown): value is ServerBuild {
  return (
    typeof value === 'object' &&
    value !== null &&
    'Glass' in value &&
    typeof value.Glass === 'function' &&
    'GlassButton' in value &&
    typeof value.GlassButton === 'function' &&
    'GlassCard' in value &&
    typeof value.GlassCard === 'function'
  )
}

/**
 * A browser test's way to server-render: this runs in Node, where `solid-js/web` is Solid's server
 * build, on the package's own server build (`dist/server.mjs`, the `node` export condition).
 * Build the package first, as the browser tests of this repository always do.
 */
export async function renderServer(
  context: Context,
  component: 'Glass' | 'GlassButton' | 'GlassCard',
  props: Record<string, unknown>,
  text: string,
): Promise<string> {
  const built: unknown = await import(pathToFileURL(join(context.project.config.root, 'dist/server.mjs')).href)
  if (!isServerBuild(built))
    throw new Error('dist/server.mjs does not export Glass, GlassButton and GlassCard: build the package')
  const target = built[component]
  return renderToString((): JSX.Element => createComponent(target, { ...props, children: text }))
}
