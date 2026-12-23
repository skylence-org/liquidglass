import { provideZonelessChangeDetection, type Type } from '@angular/core'
import { bootstrapApplication, provideClientHydration } from '@angular/platform-browser'
import { provideServerRendering, renderApplication } from '@angular/platform-server'

/** The page Angular renders on the server (platform-server, in this browser) from `root`, an `app-root`, parsed. */
export async function serverRender(root: Type<unknown>): Promise<Document> {
  const html = await renderApplication(
    (context) =>
      bootstrapApplication(
        root,
        { providers: [provideServerRendering(), provideClientHydration(), provideZonelessChangeDetection()] },
        context,
      ),
    { document: '<!doctype html><html><head></head><body><app-root></app-root></body></html>', url: '/' },
  )
  return new DOMParser().parseFromString(html, 'text/html')
}
