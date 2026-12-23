import type { GlassTempo } from '@skylence-ai/liquidglass'
import { children, mergeProps, splitProps, type ComponentProps, type JSX } from 'solid-js'

import { glassKeys, useGlass, type PlainGlassOptions } from './use-glass.ts'

export type GlassButtonSize = 'sm' | 'md' | 'lg' | 'xl'

export type GlassButtonProps = ComponentProps<'button'> &
  PlainGlassOptions & {
    /** Height 32, 40, 48 or 64 px, with its padding, gap, type and icon size. Default `md`. */
    size?: GlassButtonSize | undefined
    /** An icon element, beside the label. */
    icon?: JSX.Element
    /** Which side of the label the icon is on. Default `end`. */
    iconPosition?: 'start' | 'end' | undefined
    /** Its own tempo, over the page's (`setGlassTempo`): marked on the button as `data-glass-tempo`, for what changes inside it. */
    tempo?: GlassTempo | undefined
  }

/**
 * A button made of glass, after Liquid Glass UI's GlassButton: a real `<button>` (type `button`
 * unless you say otherwise) that is the glass itself, so focus, the keyboard, `disabled` and forms
 * are the browser's own. It answers the pointer and the keys (`interactive`, default true) once it
 * draws on the webgl2 tier: clear glass from a `backdrop`, tinted glass (`material="tinted"`, in
 * the button's own background colour: give it one with a class or a style) with none. Held and
 * dragged, it follows the pointer a little way, stretches along the pull and swings back when let
 * go (`pull`, default true, as theirs; a press that does not move clicks as ever). Its look before
 * that, and where that cannot draw, comes from `glass.css` (`data-glass-button`), as do its sizes;
 * your own classes override both.
 */
export function GlassButton(props: GlassButtonProps): JSX.Element {
  const merged = mergeProps(
    { size: 'md', iconPosition: 'end', interactive: true, pull: true, type: 'button' } as const,
    props,
  )
  const [options, local, rest] = splitProps(merged, glassKeys, [
    'size',
    'icon',
    'iconPosition',
    'tempo',
    'ref',
    'children',
  ])
  let element: HTMLButtonElement | undefined
  useGlass(() => element, options)
  // Resolved once: reading `local.icon` in each position would make the icon twice.
  const icon = children(() => local.icon)
  return (
    <button
      data-glass=""
      data-glass-button=""
      data-glass-size={local.size}
      data-glass-material={options.material === 'tinted' ? 'tinted' : undefined}
      data-glass-tempo={local.tempo}
      {...rest}
      ref={(node) => {
        element = node
        if (typeof local.ref === 'function') local.ref(node)
      }}
    >
      {local.iconPosition === 'start' ? icon() : null}
      {local.children}
      {local.iconPosition === 'end' ? icon() : null}
    </button>
  )
}
