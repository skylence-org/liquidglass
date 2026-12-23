/** Paints a scene with colour and edges, so what the glass bends and frosts is easy to see. */
export function paint(canvas: HTMLCanvasElement): void {
  const context = canvas.getContext('2d')
  if (context === null) return
  const { width, height } = canvas
  const sky = context.createLinearGradient(0, 0, width, height)
  sky.addColorStop(0, '#ff7a59')
  sky.addColorStop(0.5, '#7b4dff')
  sky.addColorStop(1, '#00b3ff')
  context.fillStyle = sky
  context.fillRect(0, 0, width, height)
  context.fillStyle = 'rgba(255, 255, 255, 0.85)'
  for (let x = 0; x < width; x += 80) context.fillRect(x, 0, 12, height)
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

/** The picture under a page's glass (Backdrop.astro), painted. */
export function paintedBackdrop(root: HTMLElement): HTMLCanvasElement {
  const canvas = root.querySelector<HTMLCanvasElement>('canvas.backdrop')
  if (canvas === null) throw new Error('the page has no backdrop')
  paint(canvas)
  return canvas
}
