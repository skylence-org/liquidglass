/** What the core makes: a glass, a switch, anything with a `destroy`. */
type Made = { destroy(): void }

/**
 * Makes the glass of the page that has `selector`, each time the router brings that page in, and lets go of it before
 * the router swaps the page for another.
 *
 * The router swaps the document's body and unmounts nothing, and a page's script runs once in the life of the window,
 * not once per visit: glass made at the top level of a script would be there on the first visit only, and would keep its
 * canvas and its listeners after the page has gone.
 */
export function onPage(selector: string, make: (root: HTMLElement) => Made[]): void {
  let made: Made[] = []
  const letGo = (): void => {
    for (const one of made) one.destroy()
    made = []
  }
  document.addEventListener('astro:page-load', () => {
    letGo()
    const root = document.querySelector<HTMLElement>(selector)
    if (root !== null) made = make(root)
  })
  document.addEventListener('astro:before-swap', letGo)
}
