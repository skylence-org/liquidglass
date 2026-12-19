import './index.css'
import { createRoot } from 'react-dom/client'
import { GlassInput } from './kit/glass-input'

// Their GlassInput over the four squares. ?x=, ?y= (its place), ?size=sm|md|lg, 288 px wide (w-72),
// ?bg= (page colour, hex), ?value=, ?placeholder=, ?start=, ?end=, ?clearable=0, ?disabled=1, ?focus=1 (focus the field).
const params = new URLSearchParams(location.search)
const x = Number(params.get('x') ?? 40)
const y = Number(params.get('y') ?? 160)
if (params.get('bg'))
  document.documentElement.style.background = document.body.style.background = '#' + params.get('bg')
const q = (background: string) => <div style={{ width: 200, height: 200, background }} />
const size = (params.get('size') ?? 'md') as 'sm' | 'md' | 'lg'

createRoot(document.getElementById('root')!).render(
  <div style={{ position: 'relative', width: 400, height: 400 }}>
    <div style={{ display: 'flex', flexWrap: 'wrap', width: 400 }}>
      {q('#ff0000')}
      {q('#00ff00')}
      {q('#0000ff')}
      {q('#ffff00')}
    </div>
    <div style={{ position: 'absolute', left: x, top: y }}>
      <GlassInput
        size={size}
        placeholder={params.get('placeholder') ?? 'Email'}
        {...(params.get('value') === null ? {} : { defaultValue: params.get('value')! })}
        {...(params.get('start') ? { start: params.get('start')! } : {})}
        {...(params.get('end') ? { end: params.get('end')! } : {})}
        clearable={params.get('clearable') !== '0'}
        disabled={params.get('disabled') === '1'}
        autoFocus={params.get('focus') === '1'}
        aria-label="Email"
      />
    </div>
  </div>,
)
