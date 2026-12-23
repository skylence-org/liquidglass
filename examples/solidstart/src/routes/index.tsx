import { Title } from '@solidjs/meta'
import { A } from '@solidjs/router'
import { For } from 'solid-js'

import { pages } from '~/pages'

export default function Home() {
  return (
    <>
      <Title>liquidglass in SolidStart</Title>
      <h1>liquidglass in SolidStart</h1>
      <p class="lede">
        The Solid components from <code>@skylence-ai/liquidglass-solid</code>, in a SolidStart app. The server renders
        the CSS material; the glass is drawn in the browser once the page has hydrated.
      </p>
      <ul>
        <For each={pages}>
          {(page) => (
            <li>
              <A href={page.href}>{page.label}</A>
            </li>
          )}
        </For>
      </ul>
    </>
  )
}
