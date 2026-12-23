import { onMount } from 'solid-js'

const WIDTH = 960
const HEIGHT = 540

/** Paints a scene with colour and edges, so what the glass bends and frosts is easy to see. */
function paint(canvas: HTMLCanvasElement): void {
  const context = canvas.getContext('2d')
  if (context === null) return
  const sky = context.createLinearGradient(0, 0, WIDTH, HEIGHT)
  sky.addColorStop(0, '#ff7a59')
  sky.addColorStop(0.5, '#7b4dff')
  sky.addColorStop(1, '#00b3ff')
  context.fillStyle = sky
  context.fillRect(0, 0, WIDTH, HEIGHT)
  context.fillStyle = 'rgba(255, 255, 255, 0.85)'
  for (let x = 0; x < WIDTH; x += 80) context.fillRect(x, 0, 12, HEIGHT)
  context.fillStyle = '#ffd60a'
  context.beginPath()
  context.arc(220, 300, 110, 0, Math.PI * 2)
  context.fill()
  context.fillStyle = '#0b132b'
  context.beginPath()
  context.arc(700, 240, 150, 0, Math.PI * 2)
  context.fill()
  context.fillStyle = '#fff'
  context.font = 'bold 72px system-ui, sans-serif'
  context.fillText('liquid glass', 250, 300)
}

/** The picture under the glass: `ref` hears the canvas, for the glass to take as its `backdrop`. */
export function Backdrop(props: { ref: (canvas: HTMLCanvasElement) => void }) {
  let canvas!: HTMLCanvasElement
  // Painted as it mounts: it stands before the glass on the page, so before the glass reads it.
  onMount(() => paint(canvas))
  return (
    <canvas
      ref={(element) => {
        canvas = element
        props.ref(element)
      }}
      class="backdrop"
      width={WIDTH}
      height={HEIGHT}
      aria-hidden="true"
    />
  )
}
