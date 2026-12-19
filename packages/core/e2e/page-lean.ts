import type { Page } from '@playwright/test'

/**
 * A demo of a page effect on the page-picture export: a page lean. `lean()` takes a picture of the
 * viewport, lays a glass pane over the page with that picture as its backdrop, and leans the pane
 * aside; the page shows through it, bent at its rim. `end()` takes the pane and the picture away.
 */
const ORIGIN = 'https://liquidglass.test'

const BODY = `<body style="margin:0;background:#fff;font:16px sans-serif">
  <main style="padding:24px">
    <h1 style="margin:0 0 16px">A page that leans</h1>
    <div id="red" style="width:300px;height:200px;background:#f00"></div>
    <p>Some text under the pane.</p>
  </main>
  <script type="module">
    import { createGlass } from '/core.mjs'
    import { createPagePicture } from '/page-picture.mjs'

    /** Leans a glass pane over the page; resolves with what ends the lean. */
    async function lean() {
      const pictures = createPagePicture()
      const picture = await pictures.take()
      const pane = document.createElement('div')
      pane.dataset.lean = ''
      pane.setAttribute('data-glass', '')
      pane.style.cssText = 'position:fixed;left:40px;top:40px;width:400px;height:300px;border-radius:32px'
      document.body.append(pane)
      const glass = createGlass(pane, { backdrop: picture.source, kind: 'card', blur: 0 })
      pane.style.translate = '-16px 0'
      return () => {
        glass.destroy()
        pane.remove()
        pictures.dispose()
      }
    }
    window.lean = lean
    document.body.dataset.ready = ''
  </script>
</body>`

export type LeanWindow = Window & { lean(): Promise<() => void>; end?: () => void }

export async function mountLean(page: Page): Promise<void> {
  const serve = async (path: string, file: string, type: string): Promise<void> => {
    await page.route(`${ORIGIN}${path}`, (route) => route.fulfill({ path: file, contentType: type }))
  }
  await serve('/core.mjs', 'packages/core/dist/index.mjs', 'text/javascript')
  await serve('/page-picture.mjs', 'packages/core/dist/page-picture/index.mjs', 'text/javascript')
  // (The page picture's painter is a chunk of its own, shared with the core: dom-snapshot-<hash>.mjs.)
  await page.route(`${ORIGIN}/dom-snapshot-*.mjs`, (route) =>
    route.fulfill({
      path: `packages/core/dist/${new URL(route.request().url()).pathname.slice(1)}`,
      contentType: 'text/javascript',
    }),
  )
  await serve('/glass.css', 'packages/core/glass.css', 'text/css')
  await page.route(`${ORIGIN}/`, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html><head><link rel="stylesheet" href="/glass.css"></head>${BODY}</html>`,
    }),
  )
  await page.goto(`${ORIGIN}/`)
  await page.waitForSelector('body[data-ready]', { state: 'attached' })
}
