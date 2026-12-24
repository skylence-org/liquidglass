import { acquire, release } from './canvas.ts'
import { parseRadius } from './displacement.ts'
import { loopOf } from './frames.ts'
import { provide } from './internal.ts'
import { fit, surfaces } from './surface.ts'

export {
  createButtonGroup,
  type ButtonGroupOrientation,
  type ButtonGroupSelection,
  type GlassButtonGroup,
  type GlassButtonGroupOptions,
} from './button-group.ts'
export type { GlassOptics } from './card.ts'
export { createGlass, type Glass, type GlassKind, type GlassMaterial, type GlassOptions } from './glass.ts'
export type { BackdropSource } from './webgl.ts'
export { redrawBackdrop } from './canvas.ts'
export { displacementAt, insideDistance, type GlassShape } from './displacement.ts'
export { detectGlassTier, type GlassEnvironment, type GlassTier } from './tier.ts'
export {
  createCheckbox,
  type CheckboxShape,
  type CheckboxSize,
  type GlassCheckbox,
  type GlassCheckboxOptions,
} from './checkbox.ts'
export { createSwitch, type GlassSwitch, type GlassSwitchOptions, type SwitchSize } from './switch.ts'
export {
  badgeAttributes,
  badgeHidden,
  badgeText,
  countText,
  createBadge,
  variantOf,
  type BadgeVariant,
  type GlassBadge,
  type GlassBadgeOptions,
} from './badge.ts'
export { createSlider, type GlassSlider, type GlassSliderOptions, type SliderSize } from './slider.ts'
export {
  neighbourOf,
  type AccordionEntry,
  type AccordionTempo,
  type AccordionVariant,
  type GlassAccordion,
  type GlassAccordionOptions,
} from './accordion-options.ts'
export { createAccordion } from './accordion.ts'
// The page's tempo: `default` (each motion at the time it was made with) or `quick` (Emil Kowalski's timings); a component's `tempo` overrides it.
export { glassTempo, onGlassTempo, setGlassTempo, tempoOf, type GlassTempo } from './tempo.ts'
export { createCounter, type GlassCounter, type GlassCounterOptions } from './counter.ts'
export { createToaster } from './toast.ts'
export type {
  GlassToaster,
  GlassToasterOptions,
  GlassToasterSettings,
  GlassToastOptions,
  PromiseMessages,
  ToastCloseReason,
  ToastLabels,
  ToastType,
} from './toast-types.ts'
export type { ToastAlign, ToastSide } from './toast-model.ts'
export {
  createActionButton,
  type GlassActionButton,
  type GlassActionButtonOptions,
  type GlassActionLive,
  type GlassActionState,
} from './action-button.ts'
export type { GlassActionSweep } from './action-sweep.ts'
export { createDialog, type GlassDialog, type GlassDialogOptions } from './dialog.ts'
export { createOverlay, type Dismissal, type Overlay, type OverlayOptions, type OverlayReason } from './overlay.ts'
export {
  completionOf,
  fold,
  RemoteAnswers,
  rowsOf,
  settle,
  type Row,
  type SearchItem,
  type SearchLayer,
} from './search-model.ts'
export {
  dropletsFit,
  SEARCH,
  SEARCH_DROPLETS,
  SEARCH_HEIGHT,
  SEARCH_OPTICS,
  SEARCH_QUICK,
  searchStatus,
} from './search.ts'
export { createInput, type GlassInput, type GlassInputOptions, type InputSize } from './input.ts'
export { createInputError, type GlassInputError, type GlassInputErrorOptions } from './input-error.ts'
export { createTabBar, type GlassTabBar, type GlassTabBarOptions } from './tab-bar.ts'
export { createTabs, type GlassTabs, type GlassTabsOptions, type TabsOrientation, type TabsSize } from './tabs.ts'
export { createDateReel, type GlassDateReel, type GlassDateReelOptions } from './date-reel.ts'
export type { DateReelMode } from './date-reel-value.ts'
export {
  createSlideToConfirm,
  type GlassSlideToConfirm,
  type GlassSlideToConfirmOptions,
  type SlideSize,
} from './slide.ts'
export type { SlideState } from './slide-motion.ts'
export { createDropdownMenu, type GlassDropdownMenu, type GlassDropdownMenuOptions } from './dropdown-menu.ts'
export { createMenu, type GlassMenu, type GlassMenuOptions } from './menu.ts'
export { listenSelect, MENU_SELECT, type ItemKind, type MenuSelection } from './menu-items.ts'
export { composing } from './focus.ts'
export { createSelect, type GlassSelect, type GlassSelectOptions } from './select.ts'
export { groupOptions, type OptionGroup } from './select-groups.ts'
export { createPopover, type GlassPopover, type GlassPopoverOptions } from './popover.ts'
export { type Align, type Side } from './position.ts'

// What a page effect (page-effects/) draws with: put on the global object, not exported (internal.ts).
provide({ acquire, release, fit, loopOf, parseRadius, surfaces })
