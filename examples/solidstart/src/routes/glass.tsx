import { Glass } from '@skylence-ai/liquidglass-solid'
import { Title } from '@solidjs/meta'

import { Backdrop } from '~/components/backdrop'

export default function GlassPage() {
  let scene!: HTMLCanvasElement
  const backdrop = () => scene
  return (
    <>
      <Title>Glass · liquidglass</Title>
      <h1>Glass</h1>
      <p class="lede">A div of glass over a painted canvas, and one tinted glass with no picture.</p>
      <div class="stage">
        <Backdrop ref={(canvas) => (scene = canvas)} />
        <Glass
          backdrop={backdrop}
          class="on-stage"
          style={{ left: '8%', top: '18%', width: '38%', height: '58%', 'border-radius': '32px' }}
        />
        <Glass
          backdrop={backdrop}
          class="on-stage"
          style={{ left: '56%', top: '10%', width: '28%', height: '28%', 'border-radius': '50%' }}
        />
        <Glass
          material="tinted"
          class="on-stage"
          style={{
            left: '56%',
            top: '52%',
            width: '34%',
            height: '30%',
            'border-radius': '24px',
            'background-color': 'rgba(30, 90, 255, 0.45)',
          }}
        />
      </div>
    </>
  )
}
