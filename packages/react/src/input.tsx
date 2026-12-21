import { createInput, type GlassOptics, type InputSize } from '@skylence-ai/liquidglass'
import {
  useEffect,
  useRef,
  type ComponentPropsWithoutRef,
  type CSSProperties,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefObject,
} from 'react'

import { sortKeys, sourceOf, type SourceBackdrop, type UseGlassOptions } from './use-glass.ts'

export type GlassInputProps = Omit<ComponentPropsWithoutRef<'input'>, 'size' | 'prefix' | 'className' | 'style'> & {
  /** The input's ref. */
  ref?: Ref<HTMLInputElement> | undefined
  /** 32, 40 or 48 px tall: `sm`, `md` (the default) or `lg`. */
  size?: InputSize | undefined
  /** Something before the text: an icon, `https://`. Pressing it focuses the field. */
  start?: ReactNode
  /** Something after the text: an icon, `.com`. */
  end?: ReactNode
  /** A button that empties the field while it has text. Default true. */
  clearable?: boolean | undefined
  /** The clear button's accessible name. Default `Clear`: say it in your page's language. */
  clearLabel?: string | undefined
  /** Shake from side to side when the value fails its check (a submit, or `aria-invalid` coming on). Default true. */
  shake?: boolean | undefined
  /** How much tint covers the backdrop (0 to 1). Default 0.74. */
  tint?: number | undefined
  /** How much the backdrop is frosted, in px like CSS `blur()`. Default 3.5. */
  blur?: number | undefined
  /** Upload and redraw the backdrop on every frame, for a canvas that changes behind the field. Default false. */
  live?: boolean | undefined
  /** Fine-tuning of the glass, merged over the field's own. */
  optics?: GlassOptics | undefined
  /** The image or canvas under the field, or a ref to it: the glass draws itself from it (the webgl2 tier). */
  backdrop?: SourceBackdrop
  /** The highest tier to use. */
  tier?: UseGlassOptions['tier']
  /** The field's class: its width (default 18rem) and the like. The input inside takes `inputClassName`. */
  className?: string | undefined
  /** The field's style. */
  style?: CSSProperties | undefined
  /** The input's own class. */
  inputClassName?: string | undefined
}

const CROSS = (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.25"
    strokeLinecap="round"
    aria-hidden="true"
  >
    <path d="M7 7l10 10M17 7 7 17" />
  </svg>
)

type Made = Pick<GlassInputProps, 'size' | 'backdrop' | 'live' | 'tier' | 'tint' | 'blur' | 'shake' | 'optics'>

/** Makes the field of glass of the element in `ref` once it has mounted, and takes it off when it unmounts or an option changes. */
function useField(
  ref: RefObject<HTMLElement | null>,
  { size, backdrop, live, tier, tint, blur, shake, optics }: Made,
): void {
  // Optics written in place are a new object on every render: the glass is made again only when they change.
  const shown = optics === undefined ? undefined : JSON.stringify(optics, sortKeys)
  useEffect(() => {
    const node = ref.current
    // Read here, not while rendering: a ref to a sibling is only set once React has committed.
    const source = sourceOf(backdrop)
    const made =
      node === null
        ? null
        : createInput(node, {
            ...(size === undefined ? {} : { size }),
            ...(source === undefined ? {} : { backdrop: source }),
            ...(live === undefined ? {} : { live }),
            ...(tier === undefined ? {} : { tier }),
            ...(tint === undefined ? {} : { tint }),
            ...(blur === undefined ? {} : { blur }),
            ...(shake === undefined ? {} : { shake }),
            // The optics given, read back from what the effect hangs on.
            // oxlint-disable-next-line typescript/no-unsafe-type-assertion
            ...(shown === undefined ? {} : { optics: JSON.parse(shown) as GlassOptics }),
          })
    return () => {
      made?.destroy()
    }
  }, [ref, size, backdrop, live, tier, tint, blur, shake, shown])
}

/**
 * A text field made of glass, after Liquid Glass UI's GlassInput: a real `<input>` in a pill of
 * glass, so typing, focus, forms (`name`, `type`, `required`), autofill and the accessibility tree
 * are the browser's. Use it controlled (`value` with `onChange`) or not (`defaultValue`). The
 * glass frosts and bends what lies behind it (a `backdrop`) and leans its light to the pointer; a
 * failed check shakes it. Its look before the glass draws, and where it cannot, comes from
 * `glass.css` (`data-glass-input`). Props other than those below go to the input.
 */
export function GlassInput({
  size = 'md',
  start,
  end,
  clearable = true,
  clearLabel = 'Clear',
  shake,
  tint,
  blur,
  live,
  optics,
  backdrop,
  tier,
  className,
  style,
  inputClassName,
  ref,
  ...props
}: GlassInputProps): ReactElement {
  const host = useRef<HTMLDivElement | null>(null)
  useField(host, { size, backdrop, live, tier, tint, blur, shake, optics })
  // The clear button is out from the first paint when there is text to start with.
  const filled = String(props.value ?? props.defaultValue ?? '') !== ''
  return (
    <div
      data-glass-input=""
      data-glass-size={size}
      data-filled={clearable && filled ? '' : undefined}
      className={className}
      style={style}
      ref={host}
    >
      {start === undefined || start === null ? null : <span data-glass-start="">{start}</span>}
      <input type="text" {...props} className={inputClassName} ref={ref} />
      {end === undefined || end === null ? null : <span data-glass-end="">{end}</span>}
      {clearable ? (
        <button
          type="button"
          data-glass-clear=""
          data-glass-drop=""
          aria-label={clearLabel}
          aria-hidden={filled ? undefined : true}
          tabIndex={filled ? undefined : -1}
        >
          {CROSS}
        </button>
      ) : null}
    </div>
  )
}
