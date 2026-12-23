import { GlassButton } from '@skylence-ai/liquidglass-solid'
import { gatherPage } from '@skylence-ai/liquidglass/page-effects'
import { Title } from '@solidjs/meta'

import { Backdrop } from '~/components/backdrop'

export default function LeanPage() {
  let scene!: HTMLCanvasElement
  const backdrop = () => scene
  // The page leans in towards the button and ripples; the button itself is left as it is.
  const lean = (event: MouseEvent & { currentTarget: HTMLElement }): void => {
    const button = event.currentTarget
    const box = button.getBoundingClientRect()
    gatherPage({ x: box.left + box.width / 2, y: box.top + box.height / 2 }, { keep: button })
  }
  return (
    <>
      <Title>Lean · liquidglass</Title>
      <h1>Lean</h1>
      <p class="lede">
        The page leans in towards the button and ripples (page-effects), drawn by the glass's renderer.
      </p>
      <div class="stage">
        <Backdrop ref={(canvas) => (scene = canvas)} />
        <div class="row">
          <GlassButton backdrop={backdrop} onClick={lean}>
            Lean the page
          </GlassButton>
        </div>
      </div>
    </>
  )
}
