import { isPlatformServer, NgTemplateOutlet } from '@angular/common'
import {
  afterRenderEffect,
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  forwardRef,
  inject,
  input,
  output,
  PLATFORM_ID,
  viewChild,
  type ElementRef,
} from '@angular/core'
import { NG_VALUE_ACCESSOR } from '@angular/forms'
import { createSelect, groupOptions, type GlassTempo, type GlassTier } from '@skylence-ai/liquidglass'

import { templateOf, uniqueId, type GlassContent } from './field.ts'
import { FormValue } from './form-value.ts'
import { optionalBoolean, optionalNumber, sourceOf, type GlassBackdrop } from './glass-on-host.ts'
import { made, once } from './made.ts'

export type GlassSelectOption = {
  value: string
  /** Text only: it is rendered inside an `<option>`, which holds no markup. */
  label: string | number
  disabled?: boolean | undefined
  /** The name it stands under in the list: the options with the same one are gathered in an `<optgroup>`, where the first of them is. */
  group?: string | undefined
}

export type GlassSelectGroup = {
  /** What names the group. */
  label: string
  options: readonly GlassSelectOption[]
  disabled?: boolean | undefined
}

type Entry = GlassSelectOption | GlassSelectGroup

/**
 * A select whose list is glass, after Liquid Glass UI's GlassSelect: put it on a `<div>`, which holds a native
 * `<select>` (the form, the label, `disabled` and `required` act on it) with a glass button and list in front. Use it
 * controlled (`[(value)]`), with Angular's forms (`ngModel`, `formControl`) or not (`defaultValue`). Class and style
 * stay on the `<div>`.
 *
 *     <div lgGlassSelect label="Role" placeholder="Pick a role" [options]="[{ value: 'admin', label: 'Admin' }]"></div>
 */
@Component({
  selector: 'div[lgGlassSelect]',
  imports: [NgTemplateOutlet],
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => GlassSelect), multi: true }],
  host: {
    'data-glass-select': '',
    '[attr.label]': 'null',
    '[attr.value]': 'null',
    '[attr.placeholder]': 'null',
    '[attr.search]': 'null',
    '[attr.empty]': 'null',
    '[attr.disabled]': 'null',
    '[attr.required]': 'null',
    '[attr.name]': 'null',
    '[attr.tint]': 'null',
    '[attr.blur]': 'null',
    '[attr.live]': 'null',
    '[attr.tier]': 'null',
    '[attr.tempo]': 'null',
    '(focusout)': 'left($event)',
  },
  template: `
    <ng-template #plain let-text>{{ text }}</ng-template>
    <ng-template #choice let-option>
      <option
        [attr.value]="option.value"
        [attr.disabled]="option.disabled === true ? '' : null"
        [attr.selected]="option.value === first() ? '' : null"
      >
        <ng-container>{{ option.label }}</ng-container>
      </option>
    </ng-template>
    <label [attr.for]="selectId" data-glass-select-name=""
      ><ng-container
        [ngTemplateOutlet]="templateOf(label()) ?? plain"
        [ngTemplateOutletContext]="{ $implicit: label() }"
    /></label>
    <select
      #native
      [attr.id]="selectId"
      [attr.name]="name()"
      [attr.disabled]="disabled() || off() ? '' : null"
      [attr.required]="required() ? '' : null"
      (change)="changed()"
    >
      <option value="" disabled hidden [attr.selected]="first() === '' ? '' : null">{{ placeholder() }}</option>
      @for (entry of entries(); track keyOf(entry)) {
        @if (groupOf(entry); as group) {
          <optgroup [attr.label]="group.label" [attr.disabled]="group.disabled === true ? '' : null">
            @for (option of group.options; track option.value) {
              <ng-container [ngTemplateOutlet]="choice" [ngTemplateOutletContext]="{ $implicit: option }" />
            }
          </optgroup>
        } @else {
          <ng-container [ngTemplateOutlet]="choice" [ngTemplateOutletContext]="{ $implicit: entry }" />
        }
      }
    </select>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GlassSelect extends FormValue<string> {
  /** What names the select, above its button. */
  readonly label = input.required<GlassContent>()
  /** The options, or groups of them. The value of an option is a string; `''` is the one that means nothing is chosen. */
  readonly options = input.required<readonly Entry[]>()
  /** The chosen value, for a select its owner keeps (`[(value)]`). */
  readonly value = input<string>()
  /** The value to start with, for one of its own. Without one nothing is chosen and `placeholder` shows. */
  readonly defaultValue = input('')
  /** The visitor chose a value. */
  readonly valueChange = output<string>()
  /** What shows while nothing is chosen. */
  readonly placeholder = input('')
  /** A field over the options that narrows them as you type, by their label or their group's name; the text is its placeholder and its name (`Search cities`). For a long list. */
  readonly search = input<string>()
  /** Shown when nothing matches the search. Default `No results`. */
  readonly empty = input<string>()
  /** What a screen reader is told of the search, given how many options match (0 too). Default: `empty`, `1 result`, `2 results`. It is called bare: give it an arrow function. */
  readonly status = input<(results: number) => string>()
  readonly disabled = input(false, { transform: booleanAttribute })
  readonly required = input(false, { transform: booleanAttribute })
  /** The name the form sends the value under. */
  readonly name = input<string>()
  /** The list opened or closed. */
  readonly openChange = output<boolean>()
  /** The gap between the button and the list, in px (default 12). */
  readonly sideOffset = input(undefined, { transform: optionalNumber })
  /** The glass's tint (0 to 1, default 0.6). */
  readonly tint = input(undefined, { transform: optionalNumber })
  /** The glass's frost in CSS px (default 10.25). */
  readonly blur = input(undefined, { transform: optionalNumber })
  /** The picture of the page behind the list, or an `ElementRef` to it (the webgl2 tier); without one it is the css material. */
  readonly backdrop = input<GlassBackdrop>()
  readonly live = input(undefined, { transform: optionalBoolean })
  /** The highest tier to use. */
  readonly tier = input<GlassTier>()
  /** `quick`: it opens in 250 ms, not 400 (Emil Kowalski's timings), the same motion played faster. Default: the page's tempo (`setGlassTempo`), else `default`. */
  readonly tempo = input<GlassTempo>()

  /** The `<select>`. */
  readonly nativeSelect = viewChild.required<ElementRef<HTMLSelectElement>>('native')

  protected readonly templateOf = templateOf
  protected readonly entries = computed(() => groupOptions<GlassSelectOption>(this.options()))
  protected readonly selectId = uniqueId('select')
  readonly #server = isPlatformServer(inject(PLATFORM_ID))
  /**
   * The value the markup says is chosen: what a select of its own starts at, and a form reset goes back to. An owner's
   * value is written in the select itself, so the markup says that one on the server only.
   */
  protected readonly first = once(() => {
    const value = this.kept()
    if (value === undefined) return this.defaultValue()
    return this.#server ? value : null
  })

  constructor() {
    super()
    // Whether the list was open when a new look took the select down: the one made again opens with it.
    let open = false
    const select = made(
      () => this.nativeSelect().nativeElement,
      () => this.look(),
      (node, options) => {
        const it = createSelect(node, {
          ...options,
          status: (results) => this.status()?.(results),
          open,
          onOpenChange: (now) => {
            this.openChange.emit(now)
          },
        })
        return {
          sync: () => {
            it.sync()
          },
          setTempo: (tempo: GlassTempo | undefined) => {
            it.setTempo(tempo)
          },
          destroy: () => {
            ;({ open } = it)
            it.destroy()
          },
        }
      },
    )
    // Written after every change of it and of the options (a later one may be the one it is of), and after every choice:
    // one the owner does not take is put back.
    afterRenderEffect(() => {
      this.asked()
      this.options()
      const value = this.kept()
      const node = this.nativeSelect().nativeElement
      if (value !== undefined && node.value !== value) node.value = value
      const now = select()
      now?.sync()
      // (A new tempo leaves an open list open.)
      now?.setTempo(this.tempo())
    })
  }

  /** What the core select is made with, and made again with when it changes. */
  protected look() {
    return {
      search: this.search(),
      empty: this.empty(),
      sideOffset: this.sideOffset(),
      tint: this.tint(),
      blur: this.blur(),
      backdrop: sourceOf(this.backdrop()),
      live: this.live(),
      tier: this.tier(),
    }
  }

  /** What tells an entry apart: a group by its label, an option by its value. */
  protected keyOf(entry: Entry): string {
    return 'options' in entry ? `group ${entry.label}` : `option ${entry.value}`
  }

  protected groupOf(entry: Entry): GlassSelectGroup | null {
    return 'options' in entry ? entry : null
  }

  protected changed(): void {
    const { value } = this.nativeSelect().nativeElement
    this.accept(value)
    this.valueChange.emit(value)
  }

  protected left({ currentTarget: root, relatedTarget: to }: FocusEvent): void {
    if (!(root instanceof Node && to instanceof Node && root.contains(to))) this.touched()
  }

  protected kept(): string | undefined {
    return this.value() ?? this.written()?.value
  }

  protected read(value: unknown): string {
    return typeof value === 'string' ? value : ''
  }
}
