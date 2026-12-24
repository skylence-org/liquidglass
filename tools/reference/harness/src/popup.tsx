import './index.css'
import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  GlassDropdownMenu,
  GlassDropdownMenuContent,
  GlassDropdownMenuItem,
  GlassDropdownMenuTrigger,
} from './kit/glass-dropdown-menu'
import { GlassMenu, GlassMenuContent, GlassMenuItem, GlassMenuTrigger } from './kit/glass-menu'
import {
  GlassPopover,
  GlassPopoverClose,
  GlassPopoverContent,
  GlassPopoverTitle,
  GlassPopoverTrigger,
} from './kit/glass-popover'
import { GlassSelect } from './kit/glass-select'

// Their popups that grow out of their button, over four quadrants of 400 × 300 (the 800 × 600 window). ?kind=menu, dropdown (?over=edge or
// center: over its button), popover (?over=, default center) or select (256 × 48 as theirs is, opened by a press alone).
// ?bg= the page's colour (hex, the quadrants stay): dark glass on a dark one. ?side= and ?align= as the content takes
// them, ?x= ?y= where the trigger stands (300, 120), ?w= ?h= its size (132 × 48), ?blank=1 rows and a trigger without
// words, for pictures of the glass alone. `window.__open(true | false)` opens and shuts it with no press.
const params = new URLSearchParams(location.search)
const bg = params.get('bg')
if (bg) document.documentElement.style.background = document.body.style.background = '#' + bg
const blank = params.get('blank') === '1'
const side = (params.get('side') ?? 'bottom') as 'top' | 'bottom' | 'left' | 'right'
const align = (params.get('align') ?? 'start') as 'start' | 'center' | 'end'
const size = { width: Number(params.get('w') ?? 132), height: Number(params.get('h') ?? 48), padding: 0 }
const rows = ['Rename', 'Duplicate', 'Archive', 'Delete']
const words = (word: string) => (blank ? '' : word)

declare global {
  interface Window {
    __open: (open: boolean) => void
  }
}

const over = params.get('over') as 'center' | 'edge' | null
function Popover() {
  const [open, setOpen] = useState(false)
  window.__open = setOpen
  return (
    <GlassPopover open={open} onOpenChange={setOpen}>
      <GlassPopoverTrigger style={size}>{words('Actions')}</GlassPopoverTrigger>
      <GlassPopoverContent over={over ?? 'center'}>
        {blank ? (
          <div style={{ height: 120 }} />
        ) : (
          <>
            <GlassPopoverTitle>Remind me</GlassPopoverTitle>
            <GlassPopoverClose>In an hour</GlassPopoverClose>
            <GlassPopoverClose variant="solid">Tomorrow morning</GlassPopoverClose>
          </>
        )}
      </GlassPopoverContent>
    </GlassPopover>
  )
}

function Dropdown() {
  const [open, setOpen] = useState(false)
  window.__open = setOpen
  return (
    <GlassDropdownMenu open={open} onOpenChange={setOpen} {...(over === null ? {} : { over })}>
      <GlassDropdownMenuTrigger style={size}>{words('Actions')}</GlassDropdownMenuTrigger>
      <GlassDropdownMenuContent side={side} align={align}>
        {rows.map((row) => (
          <GlassDropdownMenuItem key={row}>{words(row)}</GlassDropdownMenuItem>
        ))}
      </GlassDropdownMenuContent>
    </GlassDropdownMenu>
  )
}

// (Its label stands 28 px above the button.)
const Select = () => (
  <div style={{ marginTop: -28 }}>
    <GlassSelect
      label={<span style={{ opacity: 0 }}>Action</span>}
      placeholder={words('Actions')}
      options={rows.map((row) => ({ value: row, label: words(row) }))}
    />
  </div>
)

function Popup() {
  const [open, setOpen] = useState(false)
  window.__open = setOpen
  return (
    <GlassMenu open={open} onOpenChange={setOpen}>
      <GlassMenuTrigger style={size}>{words('Actions')}</GlassMenuTrigger>
      <GlassMenuContent side={side} align={align}>
        {rows.map((row) => (
          <GlassMenuItem key={row}>{words(row)}</GlassMenuItem>
        ))}
      </GlassMenuContent>
    </GlassMenu>
  )
}

const Kind = { dropdown: Dropdown, popover: Popover, select: Select }[params.get('kind') ?? ''] ?? Popup
const quadrant = (background: string) => <div style={{ width: 400, height: 300, background }} />
createRoot(document.getElementById('root')!).render(
  <div style={{ position: 'relative', width: 800, height: 600 }}>
    <div style={{ display: 'flex', flexWrap: 'wrap', width: 800 }}>
      {quadrant('#ff0000')}
      {quadrant('#00ff00')}
      {quadrant('#0000ff')}
      {quadrant('#ffff00')}
    </div>
    <div style={{ position: 'absolute', left: Number(params.get('x') ?? 300), top: Number(params.get('y') ?? 120) }}>
      <Kind />
    </div>
  </div>,
)
