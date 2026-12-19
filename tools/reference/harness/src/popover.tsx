import './index.css'
import { createRoot } from 'react-dom/client'
import {
  GlassPopover,
  GlassPopoverClose,
  GlassPopoverContent,
  GlassPopoverDescription,
  GlassPopoverTitle,
  GlassPopoverTrigger,
} from './kit/glass-popover'

// Their Popover open over four quadrants of 400 × 300 (the 800 × 600 window). ?bg= page colour (hex, the quadrants
// stay), ?empty=1 (a 120 px spacer instead of words and buttons), ?h= spacer height, ?over=edge|center, ?side=top|bottom,
// ?x= ?y= where the trigger stands (300, 200), ?open=0 leaves it shut.
const params = new URLSearchParams(location.search)
if (params.get('bg'))
  document.documentElement.style.background = document.body.style.background = '#' + params.get('bg')
const q = (background: string) => <div style={{ width: 400, height: 300, background }} />
const over = (params.get('over') ?? 'edge') as 'edge' | 'center'
const side = (params.get('side') ?? 'bottom') as 'top' | 'bottom'
const empty = params.get('empty') === '1'

const body = empty ? (
  <div style={{ height: Number(params.get('h') ?? 120) }} />
) : (
  <>
    <GlassPopoverTitle>Remind me</GlassPopoverTitle>
    <GlassPopoverDescription>Pick a time.</GlassPopoverDescription>
    <GlassPopoverClose>In an hour</GlassPopoverClose>
    <GlassPopoverClose variant="solid">Tomorrow morning</GlassPopoverClose>
  </>
)
createRoot(document.getElementById('root')!).render(
  <div style={{ position: 'relative', width: 800, height: 600 }}>
    <div style={{ display: 'flex', flexWrap: 'wrap', width: 800 }}>
      {q('#ff0000')}
      {q('#00ff00')}
      {q('#0000ff')}
      {q('#ffff00')}
    </div>
    <div style={{ position: 'absolute', left: Number(params.get('x') ?? 300), top: Number(params.get('y') ?? 200) }}>
      <GlassPopover defaultOpen={params.get('open') !== '0'}>
        <GlassPopoverTrigger>Remind me</GlassPopoverTrigger>
        <GlassPopoverContent over={over} side={side}>
          {body}
        </GlassPopoverContent>
      </GlassPopover>
    </div>
  </div>,
)
