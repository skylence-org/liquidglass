import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

import type { Component, JSX } from 'solid-js'
import { createComponent, renderToString } from 'solid-js/web'
import { createServer } from 'vite-plus'
import solid from 'vite-plugin-solid'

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

type Page = { solid: () => JSX.Element }
const isPage = (page: unknown): page is Page => typeof page === 'object' && page !== null && 'solid' in page

/**
 * Server-renders the parity cases of a file of this folder (a `cases-*.tsx`, which exports them as `cases`), in order. A
 * Vite server of its own loads the file in Node: it compiles Solid's JSX for the server, where the one of the tests
 * compiles it for the browser.
 */
export async function renderCases({ project }: Context, file: string): Promise<string[]> {
  const server = await createServer({
    configFile: false,
    root: project.config.root,
    logLevel: 'error',
    appType: 'custom',
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true },
    plugins: [solid({ ssr: true, hot: false })],
    resolve: { alias: { '@skylence-ai/liquidglass-react': join(project.config.root, '../react/dist/index.mjs') } },
    ssr: {
      external: ['react', 'react-dom', 'solid-js'],
      resolve: { conditions: ['@liquidglass/source', 'node', 'module'] },
    },
  })
  try {
    const { cases } = await server.ssrLoadModule(`/test/${file}.tsx`)
    if (!Array.isArray(cases) || !cases.every((page) => isPage(page))) throw new Error(`no cases in ${file}`)
    return cases.map(({ solid: page }) => renderToString(page))
  } finally {
    await server.close()
  }
}
