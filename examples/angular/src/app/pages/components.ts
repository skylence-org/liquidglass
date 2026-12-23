import { Component, signal } from '@angular/core'
import {
  GlassAccordion,
  GlassAccordionContent,
  GlassAccordionItem,
  GlassAccordionList,
  GlassAccordionTrigger,
  GlassActionButton,
  GlassBadge,
  GlassButton,
  GlassButtonGroup,
  GlassButtonGroupItem,
  GlassButtonGroupSeparator,
  GlassCheckbox,
  GlassCounter,
  GlassDateReel,
  GlassDialog,
  GlassDialogClose,
  GlassDialogContent,
  GlassDialogDescription,
  GlassDialogFooter,
  GlassDialogTitle,
  GlassDialogTrigger,
  GlassDropdownMenu,
  GlassDropdownMenuContent,
  GlassDropdownMenuItem,
  GlassDropdownMenuTrigger,
  GlassInput,
  GlassInputError,
  GlassMenu,
  GlassMenuContent,
  GlassMenuItem,
  GlassMenuTrigger,
  GlassPopover,
  GlassPopoverContent,
  GlassPopoverDescription,
  GlassPopoverTitle,
  GlassPopoverTrigger,
  GlassSearch,
  GlassSelect,
  GlassSlider,
  GlassSlideToConfirm,
  GlassTabPanel,
  GlassTabs,
  GlassToaster,
  toast,
} from '@skylence-ai/liquidglass-angular'

import { Backdrop } from '../backdrop'

@Component({
  selector: 'app-components',
  imports: [
    Backdrop,
    GlassAccordion,
    GlassAccordionContent,
    GlassAccordionItem,
    GlassAccordionList,
    GlassAccordionTrigger,
    GlassActionButton,
    GlassBadge,
    GlassButton,
    GlassButtonGroup,
    GlassButtonGroupItem,
    GlassButtonGroupSeparator,
    GlassCheckbox,
    GlassCounter,
    GlassDateReel,
    GlassDialog,
    GlassDialogClose,
    GlassDialogContent,
    GlassDialogDescription,
    GlassDialogFooter,
    GlassDialogTitle,
    GlassDialogTrigger,
    GlassDropdownMenu,
    GlassDropdownMenuContent,
    GlassDropdownMenuItem,
    GlassDropdownMenuTrigger,
    GlassInput,
    GlassInputError,
    GlassMenu,
    GlassMenuContent,
    GlassMenuItem,
    GlassMenuTrigger,
    GlassPopover,
    GlassPopoverContent,
    GlassPopoverDescription,
    GlassPopoverTitle,
    GlassPopoverTrigger,
    GlassSearch,
    GlassSelect,
    GlassSlider,
    GlassSlideToConfirm,
    GlassTabPanel,
    GlassTabs,
    GlassToaster,
  ],
  template: `
    <h1>Components</h1>
    <p class="lede">One of each component that has no page of its own.</p>
    <div class="stage parts">
      <canvas #scene appBackdrop></canvas>
      <section>
        <h2>Slider and counter</h2>
        <div lgGlassSlider [(value)]="volume" aria-label="Volume"></div>
        <span lgGlassCounter [value]="volume()" locales="en-US"></span>
      </section>
      <section>
        <h2>Checkbox</h2>
        <label><span lgGlassCheckbox defaultChecked></span> Remember this device</label>
      </section>
      <section>
        <h2>Input with an error</h2>
        <form (submit)="$event.preventDefault()">
          <div>
            <div lgGlassInput name="email" aria-label="Email" placeholder="Email" required [backdrop]="scene"></div>
            <div lgGlassInputError match="valueMissing" [hideAfter]="0">Enter your email.</div>
          </div>
          <button lgGlassButton type="submit" [backdrop]="scene">Subscribe</button>
        </form>
      </section>
      <section>
        <h2>Tabs</h2>
        <div
          lgGlassTabs
          #tabs
          aria-label="Range"
          [options]="[
            { value: 'day', label: 'Day' },
            { value: 'week', label: 'Week' },
          ]"
        ></div>
        <div lgGlassTabPanel [tabs]="tabs" value="day">Today</div>
        <div lgGlassTabPanel [tabs]="tabs" value="week">This week</div>
      </section>
      <section>
        <h2>Badge</h2>
        <span lgGlassBadge label="New"></span>
      </section>
      <section>
        <h2>Accordion</h2>
        <div lgGlassAccordion [backdrop]="scene">
          <div lgGlassAccordionList>
            <div lgGlassAccordionItem value="shipping">
              <h3 lgGlassAccordionTrigger>Shipping</h3>
              <div lgGlassAccordionContent>Two days.</div>
            </div>
            <div lgGlassAccordionItem value="returns">
              <h3 lgGlassAccordionTrigger>Returns</h3>
              <div lgGlassAccordionContent>Thirty days.</div>
            </div>
          </div>
        </div>
      </section>
      <section>
        <h2>Action button</h2>
        <button lgGlassActionButton label="Save" successLabel="Saved" [action]="done" [backdrop]="scene"></button>
      </section>
      <section>
        <h2>Button group</h2>
        <div lgGlassButtonGroup selection="single" [defaultValue]="['left']" aria-label="Alignment" [backdrop]="scene">
          <button lgGlassButtonGroupItem value="left">Left</button>
          <span lgGlassButtonGroupSeparator></span>
          <button lgGlassButtonGroupItem value="right">Right</button>
        </div>
      </section>
      <section>
        <h2>Toast</h2>
        <button lgGlassButton [backdrop]="scene" (click)="show()">Show toast</button>
        <ng-container lgGlassToaster />
      </section>
      <section>
        <h2>Dialog</h2>
        <ng-container lgGlassDialog>
          <button lgGlassButton lgGlassDialogTrigger [backdrop]="scene">Open dialog</button>
          <dialog lgGlassDialogContent [backdrop]="scene">
            <h2 lgGlassDialogTitle>Rename board</h2>
            <p lgGlassDialogDescription>Everyone on the team will see the new name.</p>
            <div lgGlassDialogFooter>
              <button lgGlassDialogClose>Cancel</button>
              <button lgGlassDialogClose variant="solid">Rename</button>
            </div>
          </dialog>
        </ng-container>
      </section>
      <section>
        <h2>Search</h2>
        <ng-template #person>
          <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
            <circle cx="12" cy="8" r="4" />
            <path d="M4 21a8 8 0 0 1 16 0z" />
          </svg>
        </ng-template>
        <div
          lgGlassSearch
          label="Search"
          [backdrop]="scene"
          [layers]="[
            { value: 'people', label: 'People', icon: person, items: [{ value: 'ada', label: 'Ada Lovelace' }] },
          ]"
        ></div>
      </section>
      <section>
        <h2>Popover</h2>
        <ng-container lgGlassPopover>
          <button lgGlassButton lgGlassPopoverTrigger [backdrop]="scene">Open popover</button>
          <div lgGlassPopoverContent [backdrop]="scene">
            <h2 lgGlassPopoverTitle>Remind me</h2>
            <p lgGlassPopoverDescription>About this message.</p>
          </div>
        </ng-container>
      </section>
      <section>
        <h2>Menu</h2>
        <ng-container lgGlassMenu>
          <button lgGlassButton lgGlassMenuTrigger [backdrop]="scene">Open menu</button>
          <div lgGlassMenuContent [backdrop]="scene">
            <button lgGlassMenuItem>Copy</button>
            <button lgGlassMenuItem>Paste</button>
          </div>
        </ng-container>
      </section>
      <section>
        <h2>Dropdown menu</h2>
        <ng-container lgGlassDropdownMenu>
          <button lgGlassButton lgGlassDropdownMenuTrigger [backdrop]="scene">Open dropdown</button>
          <div lgGlassDropdownMenuContent [backdrop]="scene">
            <button lgGlassDropdownMenuItem>Rename</button>
            <button lgGlassDropdownMenuItem destructive>Delete</button>
          </div>
        </ng-container>
      </section>
      <section>
        <h2>Select</h2>
        <div
          lgGlassSelect
          label="Role"
          placeholder="Pick a role"
          [backdrop]="scene"
          [options]="[
            { value: 'admin', label: 'Admin' },
            { value: 'guest', label: 'Guest' },
          ]"
        ></div>
      </section>
      <section>
        <h2>Slide to confirm</h2>
        <div lgGlassSlideToConfirm label="Slide to send" successLabel="Sent" [confirm]="done"></div>
      </section>
      <section>
        <h2>Date reel</h2>
        <div lgGlassDateReel aria-label="Send at" defaultValue="2026-12-10T09:00" locale="en-US"></div>
      </section>
    </div>
  `,
})
export class ComponentsPage {
  protected readonly volume = signal(40)
  protected readonly done = (): Promise<void> => Promise.resolve()

  protected show(): void {
    toast('Event created')
  }
}
