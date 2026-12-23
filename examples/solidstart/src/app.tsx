import '@skylence-ai/liquidglass-solid/glass.css'
import './app.css'

import { MetaProvider } from '@solidjs/meta'
import { A, Router } from '@solidjs/router'
import { FileRoutes } from '@solidjs/start/router'
import { For, Suspense } from 'solid-js'

import { ThemeToggle } from '~/components/theme-toggle'
import { pages } from '~/pages'

export default function App() {
  return (
    <Router
      root={(props) => (
        <MetaProvider>
          <header class="bar">
            <A href="/" class="brand">
              liquidglass
            </A>
            <nav aria-label="Demos">
              <For each={pages}>{(page) => <A href={page.href}>{page.label}</A>}</For>
            </nav>
            <ThemeToggle />
          </header>
          <main>
            <Suspense>{props.children}</Suspense>
          </main>
        </MetaProvider>
      )}
    >
      <FileRoutes />
    </Router>
  )
}
