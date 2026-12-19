import './index.css'
import { createRoot } from 'react-dom/client'
import { GlassBadge } from './kit/glass-badge'

// Their GlassBadge over the same four-colour scene as the button page (?x, ?y: its place; ?text;
// ?tint; ?speed; ?dot; ?bg: the page colour; ?color: its CSS background; ?ink: its text colour; ?w: its width;
// ?plain: no squares behind it (what their badge paints of the page is then the colour it sits on).
const params = new URLSearchParams(location.search)
const x = Number(params.get('x') ?? 80)
const y = Number(params.get('y') ?? 160)
if (params.get('bg'))
  document.documentElement.style.background = document.body.style.background = '#' + params.get('bg')
const q = (background: string) => <div style={{ width: 200, height: 200, background }} />
const color = params.get('color')
const ink = params.get('ink')
const w = params.get('w')

createRoot(document.getElementById('root')!).render(
  <div style={{ position: 'relative', width: 400, height: 400 }}>
    {params.get('plain') === null && (
      <div style={{ display: 'flex', flexWrap: 'wrap', width: 400 }}>
        {q('#ff0000')}
        {q('#00ff00')}
        {q('#0000ff')}
        {q('#ffff00')}
      </div>
    )}
    <GlassBadge
      className="absolute"
      {...(params.get('tint') === null ? {} : { tint: Number(params.get('tint')) })}
      {...(params.get('speed') === null ? {} : { speed: Number(params.get('speed')) })}
      {...(params.get('dot') ? { dotColor: params.get('dot') as string } : {})}
    >
      {params.get('text') ?? 'New'}
    </GlassBadge>
    <style>{`[data-glass-host]{left:${x}px;top:${y}px;${color ? 'background:' + color + ';' : ''}${ink ? 'color:' + ink + ';' : ''}${w ? 'width:' + w + 'px;' : ''}}`}</style>
  </div>,
)
