import { afterNextRender, Directive, ElementRef, inject } from '@angular/core'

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

/** The picture under the glass: give the canvas a template reference, and that to the glass as its `backdrop`. */
@Directive({
  selector: 'canvas[appBackdrop]',
  host: { class: 'backdrop', width: '960', height: '540', 'aria-hidden': 'true' },
})
export class Backdrop {
  constructor() {
    const canvas = inject<ElementRef<HTMLCanvasElement>>(ElementRef).nativeElement
    // In the first phase after the render, before the glass (a later one) reads the canvas.
    afterNextRender({ earlyRead: () => paint(canvas) })
  }
}
