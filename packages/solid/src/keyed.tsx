import { createMemo, For, Show, type Accessor, type JSX } from 'solid-js'

/** A list whose items are told apart by `by`, and not by which object they are: an item written anew keeps its elements. */
export function Keyed<T extends object>(props: {
  each: readonly T[]
  by: (item: T) => string
  children: (item: Accessor<T>, index: Accessor<number>) => JSX.Element
}): JSX.Element {
  return (
    <For each={props.each.map((item) => props.by(item))}>
      {(key, index) => {
        const found = createMemo(() => props.each.find((item) => props.by(item) === key))
        return <Show when={found()}>{(item) => props.children(item, index)}</Show>
      }}
    </For>
  )
}
