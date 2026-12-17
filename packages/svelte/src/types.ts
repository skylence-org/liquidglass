import type { Snippet } from 'svelte'
import type { HTMLAttributes, HTMLButtonAttributes } from 'svelte/elements'

import type { GlassAttachmentOptions } from './glass.js'

export type GlassProps = HTMLAttributes<HTMLDivElement> &
  GlassAttachmentOptions & {
    /** The element, for `bind:ref`. */
    ref?: HTMLDivElement | null | undefined
  }

export type GlassCardProps = HTMLAttributes<HTMLDivElement> &
  Pick<GlassAttachmentOptions, 'material' | 'tint' | 'blur' | 'live' | 'optics' | 'backdrop' | 'tier'> & {
    /** The element, for `bind:ref`. */
    ref?: HTMLDivElement | null | undefined
  }

export type GlassButtonSize = 'sm' | 'md' | 'lg' | 'xl'

export type GlassButtonProps = HTMLButtonAttributes &
  GlassAttachmentOptions & {
    /** The element, for `bind:ref`. */
    ref?: HTMLButtonElement | null | undefined
    /** Height 32, 40, 48 or 64 px, with its padding, gap, type and icon size. Default `md`. */
    size?: GlassButtonSize | undefined
    /** An icon, beside the label. */
    icon?: Snippet | undefined
    /** Which side of the label the icon is on. Default `end`. */
    iconPosition?: 'start' | 'end' | undefined
  }
