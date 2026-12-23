import { GlassButton } from '@skylence-ai/liquidglass-solid'
import { Title } from '@solidjs/meta'
import { For } from 'solid-js'

import { Backdrop } from '~/components/backdrop'

const sizes = ['sm', 'md', 'lg', 'xl'] as const

export default function ButtonPage() {
  let scene!: HTMLCanvasElement
  const backdrop = () => scene
  return (
    <>
      <Title>Button · liquidglass</Title>
      <h1>Button</h1>
      <p class="lede">GlassButton in its four sizes over the canvas, and a tinted one.</p>
      <div class="stage">
        <Backdrop ref={(canvas) => (scene = canvas)} />
        <div class="row">
          <For each={sizes}>
            {(size) => (
              <GlassButton size={size} backdrop={backdrop}>
                {size}
              </GlassButton>
            )}
          </For>
          <GlassButton material="tinted" style={{ 'background-color': '#3b82f6', color: '#fff' }}>
            tinted
          </GlassButton>
        </div>
      </div>
    </>
  )
}
