import { GlassCard } from '@skylence-ai/liquidglass-solid'
import { Title } from '@solidjs/meta'

import { Backdrop } from '~/components/backdrop'

export default function CardPage() {
  let scene!: HTMLCanvasElement
  const backdrop = () => scene
  return (
    <>
      <Title>Card · liquidglass</Title>
      <h1>Card</h1>
      <p class="lede">GlassCard, clear over the canvas and tinted.</p>
      <div class="stage">
        <Backdrop ref={(canvas) => (scene = canvas)} />
        <div class="row">
          <GlassCard backdrop={backdrop} class="card">
            <h2>Clear card</h2>
            <p>Frosts and tints the picture behind it, so the text stays readable.</p>
          </GlassCard>
          <GlassCard
            material="tinted"
            class="card"
            style={{ 'background-color': 'rgba(20, 22, 26, 0.55)', color: '#fff' }}
          >
            <h2>Tinted card</h2>
            <p>Glass in the card's own colour, with no picture behind it.</p>
          </GlassCard>
        </div>
      </div>
    </>
  )
}
