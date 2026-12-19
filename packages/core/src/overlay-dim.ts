/**
 * The press on a modal dialog's dim (its backdrop), which lands on the dialog itself, outside its box. A press that
 * starts on the dim and ends on it is outside; one that started inside the dialog and was dragged out is not. Calls
 * `outside` for the first kind; returns what takes the listeners off.
 */
export function listenForDim(element: HTMLElement, outside: () => void): () => void {
  let pressed = false
  const onDim = (event: MouseEvent): boolean => {
    if (event.target !== element) return false
    const box = element.getBoundingClientRect()
    return (
      event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom
    )
  }
  const down = (event: PointerEvent): void => {
    pressed = onDim(event)
  }
  const click = (event: MouseEvent): void => {
    const started = pressed
    pressed = false
    if (started && onDim(event)) outside()
  }
  element.addEventListener('pointerdown', down)
  element.addEventListener('click', click)
  return () => {
    element.removeEventListener('pointerdown', down)
    element.removeEventListener('click', click)
  }
}
