import './index.css'
import { createRoot } from 'react-dom/client'
import {
  GlassDialog,
  GlassDialogClose,
  GlassDialogContent,
  GlassDialogDescription,
  GlassDialogFooter,
  GlassDialogTitle,
} from './kit/glass-dialog'

// Their Dialog open over four quadrants of 400 × 300 (the 800 × 600 window). ?bg= page colour (hex, the quadrants
// stay), ?alert=1, ?empty=1 (a 120 px spacer instead of words and buttons), ?dim=, ?tint=, ?blur=, ?h= spacer height,
// ?inline=1 (inside a 600 × 400 box at 100, 100).
const params = new URLSearchParams(location.search)
if (params.get('bg'))
  document.documentElement.style.background = document.body.style.background = '#' + params.get('bg')
const q = (background: string) => <div style={{ width: 400, height: 300, background }} />
const number = (name: string) => (params.get(name) === null ? {} : { [name]: Number(params.get(name)) })
const empty = params.get('empty') === '1'
const alert = params.get('alert') === '1'
const inline = params.get('inline') === '1'

const body = empty ? (
  <div style={{ height: Number(params.get('h') ?? 120) }} />
) : (
  <>
    <GlassDialogTitle>Rename Board</GlassDialogTitle>
    <GlassDialogDescription>Everyone on the team will see the new name.</GlassDialogDescription>
    <GlassDialogFooter>
      <GlassDialogClose>Cancel</GlassDialogClose>
      <GlassDialogClose variant="solid">Save</GlassDialogClose>
    </GlassDialogFooter>
  </>
)
const dialog = (
  <GlassDialog
    defaultOpen
    {...(alert ? { alert: true as const } : {})}
    {...(inline ? { modal: 'trap-focus' as const } : {})}
  >
    <GlassDialogContent {...number('dim')} {...number('tint')} {...number('blur')} inline={inline}>
      {body}
    </GlassDialogContent>
  </GlassDialog>
)
createRoot(document.getElementById('root')!).render(
  <div style={{ position: 'relative', width: 800, height: 600 }}>
    <div style={{ display: 'flex', flexWrap: 'wrap', width: 800 }}>
      {q('#ff0000')}
      {q('#00ff00')}
      {q('#0000ff')}
      {q('#ffff00')}
    </div>
    {dialog}
  </div>,
)
