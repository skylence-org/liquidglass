import { shallowRef } from 'vue'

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

/**
 * The picture under the glass. Bind `attach` as the canvas's `:ref` and give `canvas` to the glass as
 * its `backdrop`. A function ref runs while the canvas is patched in, before any component's
 * `onMounted`, so the canvas is painted by the time the glass reads it. `canvas` is a ref inside a
 * plain object on purpose: a template unwraps a ref of its own, and the glass reads it once mounted.
 */
export function useBackdrop(): {
  canvas: ReturnType<typeof shallowRef<HTMLCanvasElement | null>>
  attach: (element: unknown) => void
} {
  const canvas = shallowRef<HTMLCanvasElement | null>(null)
  const attach = (element: unknown): void => {
    if (element instanceof HTMLCanvasElement) paint(element)
    canvas.value = element instanceof HTMLCanvasElement ? element : null
  }
  return { canvas, attach }
}
