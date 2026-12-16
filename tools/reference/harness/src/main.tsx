import './index.css'
import { createRoot } from 'react-dom/client'
import { GlassCard } from './kit/glass-card'

// Their Card, 200 × 200 over the four squares. `?x=` for its place, `?bg=` for the page colour (hex),
// `?material=tinted&fill=<css colour>` for tinted glass in that background colour, `?tint=`, `?blur=`.
const params = new URLSearchParams(location.search)
const x = Number(params.get('x') ?? 100)
if (params.get('bg'))
  document.documentElement.style.background = document.body.style.background = '#' + params.get('bg')
const q = (background: string) => <div style={{ width: 200, height: 200, background }} />
const material = params.get('material') === 'tinted' ? 'tinted' : 'clear'
const fill = params.get('fill')
const number = (name: string) => (params.get(name) === null ? {} : { [name]: Number(params.get(name)) })

createRoot(document.getElementById('root')!).render(
  <div style={{ position: 'relative', width: 400, height: 400 }}>
    <div style={{ display: 'flex', flexWrap: 'wrap', width: 400 }}>
      {q('#ff0000')}
      {q('#00ff00')}
      {q('#0000ff')}
      {q('#ffff00')}
    </div>
    <div style={{ position: 'absolute', left: x, top: 100 }}>
      <GlassCard
        material={material}
        {...number('tint')}
        {...number('blur')}
        style={{ width: 200, height: 200, ...(fill ? { background: fill } : {}) }}
      />
    </div>
  </div>,
)
