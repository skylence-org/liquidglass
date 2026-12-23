import { createSelect, type GlassSelect as Controller, type GlassTempo } from '@skylence-ai/liquidglass'
import { useEffect, useId, useLayoutEffect, useRef, type ReactElement, type ReactNode, type Ref } from 'react'

import { sourceOf, useRefs, type SourceBackdrop, type UseGlassOptions } from './use-glass.ts'

export type GlassSelectOption = {
  value: string
  /** Text only: it is rendered inside an `<option>`, which holds no markup (a number or a string; an element is not shown). */
  label: ReactNode
  disabled?: boolean | undefined
}

export type GlassSelectGroup = {
  /** What names the group. */
  label: string
  options: GlassSelectOption[]
  disabled?: boolean | undefined
}

export type GlassSelectProps = {
  /** What names the select, above its button. */
  label: ReactNode
  /** The options, or groups of them. The value of an option is a string; `''` is the one that means nothing is chosen. */
  options: (GlassSelectOption | GlassSelectGroup)[]
  /** The chosen value (controlled): change it from `onValueChange`. */
  value?: string | undefined
  /** The value to start with (uncontrolled). Without one nothing is chosen and `placeholder` shows. */
  defaultValue?: string | undefined
  /** The visitor chose a value. */
  onValueChange?: ((value: string) => void) | undefined
  /** What shows while nothing is chosen. */
  placeholder?: string | undefined
  disabled?: boolean | undefined
  required?: boolean | undefined
  /** The name the form sends the value under. */
  name?: string | undefined
  /** The list opened or closed. */
  onOpenChange?: ((open: boolean) => void) | undefined
  /** The gap between the button and the list, in px (default 12). */
  sideOffset?: number | undefined
  /** The glass's tint (0 to 1, default 0.6). */
  tint?: number | undefined
  /** The glass's frost in CSS px (default 10.25). */
  blur?: number | undefined
  /** The picture of the page behind the list (the webgl2 tier); without one it is the css material. */
  backdrop?: SourceBackdrop
  live?: boolean | undefined
  tier?: UseGlassOptions['tier']
  /** `quick`: it opens in 250 ms, not 400 (Emil Kowalski's timings), the same motion played faster. Default: the page's tempo (`setGlassTempo`), else `default`. */
  tempo?: GlassTempo | undefined
  /** On the wrapper. */
  className?: string | undefined
  ref?: Ref<HTMLSelectElement> | undefined
}

type Look = Pick<
  GlassSelectProps,
  'sideOffset' | 'tint' | 'blur' | 'backdrop' | 'live' | 'tier' | 'tempo' | 'onOpenChange'
>

function isGroup(entry: GlassSelectOption | GlassSelectGroup): entry is GlassSelectGroup {
  return 'options' in entry
}

function Option({ value, label, disabled }: GlassSelectOption): ReactElement {
  return (
    <option value={value} disabled={disabled === true}>
      {label}
    </option>
  )
}

/** The `<option>`s and `<optgroup>`s of the select. */
function Options({ options }: { options: GlassSelectProps['options'] }): ReactElement[] {
  return options.map((entry) =>
    isGroup(entry) ? (
      <optgroup key={entry.label} label={entry.label} disabled={entry.disabled === true}>
        {entry.options.map((option) => (
          <Option key={option.value} {...option} />
        ))}
      </optgroup>
    ) : (
      <Option key={entry.value} {...entry} />
    ),
  )
}

/** The core select on the element, for as long as it is mounted; it reads the value again after every render. */
function useCoreSelect(element: { current: HTMLSelectElement | null }, look: Look): void {
  const controller = useRef<Controller | null>(null)
  // Whether the list was open when a new look took the select down: the one made again opens with it.
  const open = useRef(false)
  const latest = useRef(look.onOpenChange)
  useLayoutEffect(() => {
    latest.current = look.onOpenChange
  })
  const { sideOffset, tint, blur, backdrop, live, tier, tempo } = look
  useEffect(() => {
    const node = element.current
    // Read here, not while rendering: a ref to a sibling is only set once React has committed.
    const source = sourceOf(backdrop)
    const made =
      node === null
        ? null
        : createSelect(node, {
            ...(sideOffset === undefined ? {} : { sideOffset }),
            ...(tint === undefined ? {} : { tint }),
            ...(blur === undefined ? {} : { blur }),
            ...(source === undefined ? {} : { backdrop: source }),
            ...(live === undefined ? {} : { live }),
            ...(tier === undefined ? {} : { tier }),
            open: open.current,
            onOpenChange: (now) => {
              latest.current?.(now)
            },
          })
    controller.current = made
    return () => {
      open.current = made?.open === true
      made?.destroy()
      controller.current = null
      // Not made again at once: an `<Activity>` hid its page, and the list is shut when the page is back.
      queueMicrotask(() => {
        if (controller.current === null) open.current = false
      })
    }
  }, [element, sideOffset, tint, blur, backdrop, live, tier])
  // The select's value is React's, set from outside the core's view: it reads it again. (A new tempo leaves an open list open.)
  useEffect(() => {
    controller.current?.sync()
    controller.current?.setTempo(tempo)
  })
}

/**
 * A select whose list is glass, after Liquid Glass UI's GlassSelect: a native `<select>` underneath (the form, the
 * label, `disabled` and `required` act on it) with a glass button and list in front.
 *
 *     <GlassSelect label="Role" placeholder="Pick a role" options={[{ value: 'admin', label: 'Admin' }]} />
 */
export function GlassSelect({
  label,
  options,
  value,
  defaultValue,
  onValueChange,
  placeholder,
  disabled,
  required,
  name,
  onOpenChange,
  sideOffset,
  tint,
  blur,
  backdrop,
  live,
  tier,
  tempo,
  className,
  ref,
}: GlassSelectProps): ReactElement {
  const id = useId()
  const element = useRef<HTMLSelectElement | null>(null)
  useCoreSelect(element, { sideOffset, tint, blur, backdrop, live, tier, tempo, onOpenChange })
  const chosen = value === undefined ? { defaultValue: defaultValue ?? '' } : { value }
  return (
    <div data-glass-select="" className={className}>
      <label htmlFor={id} data-glass-select-name="">
        {label}
      </label>
      <select
        id={id}
        name={name}
        disabled={disabled}
        required={required}
        {...chosen}
        onChange={(event) => {
          onValueChange?.(event.target.value)
        }}
        ref={useRefs(element, ref)}
      >
        <option value="" disabled hidden>
          {placeholder ?? ''}
        </option>
        <Options options={options} />
      </select>
    </div>
  )
}
