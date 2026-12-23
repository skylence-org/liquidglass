import { GlassButton } from '@skylence-ai/liquidglass-solid'
import { sweepFrom, sweepPage } from '@skylence-ai/liquidglass/page-effects'
import { Title } from '@solidjs/meta'
import { useIsRouting, useNavigate } from '@solidjs/router'
import { createEffect, createRoot } from 'solid-js'

import { Backdrop } from '~/components/backdrop'

export default function SweepPage() {
  let scene!: HTMLCanvasElement
  const backdrop = () => scene
  const navigate = useNavigate()
  const isRouting = useIsRouting()

  // The wave crosses the screen while the route changes, with the new page behind it. `navigate` returns nothing to
  // wait for: the new page is there once the router says it has stopped routing.
  const change = (): Promise<void> => {
    navigate('/card')
    return new Promise((done) =>
      createRoot((dispose) =>
        createEffect(() => {
          if (isRouting()) return
          dispose()
          done()
        }),
      ),
    )
  }
  const toCard = (event: MouseEvent & { currentTarget: HTMLElement }): void => {
    if (!sweepPage({ ...sweepFrom(event.currentTarget), work: Promise.resolve(), change })) void change()
  }
  return (
    <>
      <Title>Sweep · liquidglass</Title>
      <h1>Sweep</h1>
      <p class="lede">
        The header's toggle turns the theme behind a wave (page-effects, <code>turnTheme</code>). The button here
        changes the route behind one (<code>sweepPage</code>): the new page is revealed as the wave crosses. Without
        WebGL2 a band plays instead; under reduced motion the page cross-fades.
      </p>
      <div class="stage">
        <Backdrop ref={(canvas) => (scene = canvas)} />
        <div class="row">
          <GlassButton backdrop={backdrop} onClick={toCard}>
            Sweep to Card
          </GlassButton>
        </div>
      </div>
    </>
  )
}
