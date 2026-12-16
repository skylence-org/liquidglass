import './index.css'
import { createRoot } from 'react-dom/client'
import { GlassLayer } from './kit/glass-layer'

const params = new URLSearchParams(location.search)
const x = Number(params.get('x') ?? 80)
const y = Number(params.get('y') ?? 160)
if (params.get('bg'))
  document.documentElement.style.background = document.body.style.background = '#' + params.get('bg')
const q = (background: string) => <div style={{ width: 200, height: 200, background }} />
const material = params.get('material') === 'tinted' ? 'tinted' : 'clear'
const fill = params.get('fill')
const border = params.get('border')

createRoot(document.getElementById('root')!).render(
  <div style={{ position: 'relative', width: 400, height: 400 }}>
    <div style={{ display: 'flex', flexWrap: 'wrap', width: 400 }}>
      {q('#ff0000')}
      {q('#00ff00')}
      {q('#0000ff')}
      {q('#ffff00')}
    </div>
    <div
      data-glass-host=""
      className={'absolute ' + (params.get('r') ? 'rounded-[' + params.get('r') + 'px]' : 'rounded-full')}
      style={{
        left: x,
        top: y,
        width: Number(params.get('w') ?? 240),
        height: Number(params.get('h') ?? 80),
        ...(fill ? { background: fill } : {}),
        ...(border ? { border } : {}),
      }}
    >
      <GlassLayer
        material={material}
        {...(params.get('tint') === null ? {} : { tint: Number(params.get('tint')) })}
        pull={params.get('pull') !== '0'}
      />
    </div>
  </div>,
)
