import './index.css'
import { createRoot } from 'react-dom/client'
import { GlassButtonGroup, GlassButtonGroupItem, GlassButtonGroupSeparator } from './kit/glass-button-group'

// Their GlassButtonGroup over the four squares: three items that are icons (a circle, a square, a
// triangle, drawn the same in ours) and a separator after the first. ?x=, ?y= (its top left corner),
// ?size=sm|md|lg, ?orientation=vertical, ?material=tinted (&fill= for its colour), ?bg= (page colour,
// hex), ?pull=0 is not theirs to set: the group's glass pulls as theirs does. ?words=1 reveals the
// first item's word ("Back") with the pointer.
const params = new URLSearchParams(location.search)
const x = Number(params.get('x') ?? 80)
const y = Number(params.get('y') ?? 160)
if (params.get('bg'))
  document.documentElement.style.background = document.body.style.background = '#' + params.get('bg')
const q = (background: string) => <div style={{ width: 200, height: 200, background }} />
const size = (params.get('size') ?? 'md') as 'sm' | 'md' | 'lg'
const material = params.get('material') === 'tinted' ? 'tinted' : 'clear'
const fill = params.get('fill')
const shape = { fill: 'currentColor' }

createRoot(document.getElementById('root')!).render(
  <div style={{ position: 'relative', width: 400, height: 400 }}>
    <div style={{ display: 'flex', flexWrap: 'wrap', width: 400 }}>
      {q('#ff0000')}
      {q('#00ff00')}
      {q('#0000ff')}
      {q('#ffff00')}
    </div>
    <div style={{ position: 'absolute', left: x, top: y }}>
      <GlassButtonGroup
        aria-label="Shapes"
        size={size}
        material={material}
        orientation={params.get('orientation') === 'vertical' ? 'vertical' : 'horizontal'}
        className={fill ? '' : undefined}
        {...(fill ? { style: { background: fill } } : {})}
      >
        <GlassButtonGroupItem aria-label="Circle" {...(params.get('words') ? { reveal: 'Back' } : {})}>
          <svg viewBox="0 0 16 16">
            <circle cx="8" cy="8" r="5" {...shape} />
          </svg>
        </GlassButtonGroupItem>
        <GlassButtonGroupSeparator />
        <GlassButtonGroupItem aria-label="Square">
          <svg viewBox="0 0 16 16">
            <rect x="3" y="3" width="10" height="10" {...shape} />
          </svg>
        </GlassButtonGroupItem>
        <GlassButtonGroupItem aria-label="Triangle">
          <svg viewBox="0 0 16 16">
            <path d="M8 2 L14 13 L2 13 Z" {...shape} />
          </svg>
        </GlassButtonGroupItem>
      </GlassButtonGroup>
    </div>
  </div>,
)
