/** The markup of a GlassSearch, whose class is in search.ts: the field's row, the results under it, and the droplets. */
export const SEARCH_TEMPLATE = `
    <ng-template #plain let-text>{{ text }}</ng-template>
    <ng-template #line let-row let-named="named">
      <span aria-hidden="true" data-glass-icon="">
        <ng-container [ngTemplateOutlet]="iconOf(row)" />
      </span>
      <span data-glass-text="">
        <span data-glass-label="">{{ row.item.label }}</span>
        @if (row.item.description !== undefined) {
          <span data-glass-description="">{{ row.item.description }}</span>
        }
      </span>
      @if (named) {
        <span data-glass-layer-name="">{{ row.layer.label }}</span>
      }
    </ng-template>
    <div
      #field
      data-glass=""
      data-glass-field=""
      [attr.data-glass-material]="material() === 'tinted' ? 'tinted' : null"
      [attr.data-glass-apart]="m.apart() ? '' : null"
      [attr.data-glass-tempo]="m.quick() ? 'quick' : null"
      [attr.data-state]="s.open() ? 'open' : 'closed'"
      [style.--glass-search-height]="m.goal()"
      (pointerdown)="pressed($event)"
    >
      <div data-glass-clip="">
        <div data-glass-row="" [style.padding-inline-end.px]="end()" [style.transition-duration.ms]="time()">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
            data-glass-lens=""
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          @if (s.chosen(); as chosen) {
            <button
              type="button"
              data-glass-chosen=""
              [attr.aria-label]="chosen.label"
              aria-pressed="true"
              [attr.disabled]="disabled() ? '' : null"
              (click)="s.pick(null)"
            >
              <ng-container [ngTemplateOutlet]="chosen.icon" />{{ chosen.label }}
            </button>
          }
          <div data-glass-room="">
            <input
              #native
              type="text"
              role="combobox"
              [attr.aria-label]="label()"
              [attr.aria-expanded]="s.open()"
              [attr.aria-controls]="listId"
              aria-autocomplete="list"
              [attr.aria-activedescendant]="active()"
              [attr.aria-busy]="s.loading() ? 'true' : null"
              [attr.name]="name()"
              [attr.value]="first()"
              [attr.disabled]="disabled() ? '' : null"
              [attr.placeholder]="placeholder()"
              autocomplete="off"
              autocorrect="off"
              spellcheck="false"
              enterkeyhint="search"
              (input)="typed()"
              (keydown)="key($event)"
            />
            @if (placeholder(); as text) {
              <span lgSearchPlaceholder [text]="text" [out]="s.query() !== ''"></span>
            }
            @if (s.completion() !== '') {
              <span aria-hidden="true" data-glass-completion="">
                <span data-glass-typed="">{{ s.query() }}</span>
                <span data-glass-rest="">{{ s.completion() }}</span>
                <span data-glass-from="">{{ s.current()?.layer?.label }}</span>
              </span>
            }
          </div>
          @for (row of best(); track row.key) {
            <span aria-hidden="true" data-glass-best=""><ng-container [ngTemplateOutlet]="iconOf(row)" /></span>
          }
        </div>
        <div #body data-glass-body="">
          @if (s.open() || m.leaving()) {
            <div aria-hidden="true" data-glass-rule="" [attr.data-glass-fading]="s.open() ? null : ''"></div>
            @if (m.shown().chips.length > 1) {
              <div data-glass-chips="">
                @for (layer of m.shown().chips; track layer.value) {
                  <button
                    type="button"
                    data-glass-pick=""
                    aria-pressed="false"
                    [attr.tabindex]="s.open() ? 0 : -1"
                    (click)="s.pick(layer.value)"
                  >
                    <ng-container [ngTemplateOutlet]="layer.icon" />{{ layer.label }}
                  </button>
                }
              </div>
            }
          }
          <div
            role="listbox"
            [attr.id]="listId"
            [attr.aria-label]="label()"
            data-glass-list=""
            [attr.data-filled]="listed().length > 0 ? '' : null"
          >
            @for (row of listed(); track row.key) {
              <div
                role="option"
                [attr.id]="optionId(row)"
                [attr.aria-selected]="marked(row)"
                [attr.aria-disabled]="row.item.disabled === true ? 'true' : null"
                data-glass-item=""
                [attr.data-highlighted]="marked(row) ? '' : null"
                [attr.data-disabled]="row.item.disabled === true ? '' : null"
                (pointermove)="over(row)"
                (click)="s.act(row)"
              >
                <ng-container
                  [ngTemplateOutlet]="line"
                  [ngTemplateOutletContext]="{ $implicit: row, named: m.shown().root }"
                />
              </div>
            }
          </div>
          <!-- Shut over: the same rows as a picture, out of the keyboard's and the reader's way. -->
          @if (m.leaving() && m.shown().rows.length > 0) {
            <div aria-hidden="true" data-glass-list="" data-filled="" data-glass-leaving="">
              @for (row of m.shown().rows; track row.key) {
                <div data-glass-item="" [attr.data-highlighted]="$first ? '' : null">
                  <ng-container
                    [ngTemplateOutlet]="line"
                    [ngTemplateOutletContext]="{ $implicit: row, named: m.shown().root }"
                  />
                </div>
              }
            </div>
          }
          @if (s.open() && !s.loading() && s.rows().length === 0) {
            <div data-glass-empty="">
              <ng-container
                [ngTemplateOutlet]="templateOf(empty()) ?? plain"
                [ngTemplateOutletContext]="{ $implicit: empty() }"
              />
            </div>
          }
        </div>
      </div>
      <!-- A layer as a droplet at the field's end. The glass draws it (it is a data-glass-drop child of the host) and
           tells this button where its droplet is (--glass-drop-*): the button rides with it, and its icon fades up,
           grows from its centre and clears as the droplet lands. -->
      @for (layer of m.droplets(); track layer.value) {
        <button
          type="button"
          data-glass-drop=""
          [attr.aria-label]="layer.label"
          [attr.title]="layer.label"
          aria-pressed="false"
          [attr.aria-hidden]="m.apart() ? null : 'true'"
          [attr.tabindex]="m.apart() ? 0 : -1"
          [attr.disabled]="disabled() ? '' : null"
          [style.inset-inline-end.px]="($count - 1 - $index) * step"
          (click)="s.pick(layer.value)"
        >
          <span aria-hidden="true" data-glass-fallback=""></span>
          <span aria-hidden="true" data-glass-icon=""><ng-container [ngTemplateOutlet]="layer.icon" /></span>
        </button>
      }
    </div>
    <div role="status" aria-live="polite" data-glass-sr="">{{ status() }}</div>
`
