import './index.css'
import { createRoot } from 'react-dom/client'
import { RangeSlider } from './kit/controls/RangeSlider'

// Their RangeSlider alone (no label, no value), its canvas's top left corner at 40, 40, its track
// ?w= px long (default 320). ?value=, ?min=, ?max=, ?step=, ?theme=dark, ?size=sm|md|lg|xl,
// ?color=, ?frost= (restFrost), ?scale= (lensScale), ?bg= (page colour, hex), ?label=1 (their
// label row: "Volume" and the value).
const params = new URLSearchParams(location.search)
if (params.get('bg'))
  document.documentElement.style.background = document.body.style.background = '#' + params.get('bg')
const theme = params.get('theme') === 'dark' ? 'dark' : params.get('theme') === 'light' ? 'light' : undefined
const size = (params.get('size') ?? 'md') as 'sm' | 'md' | 'lg' | 'xl'
const unit = { sm: 8, md: 12, lg: 18, xl: 26 }[size] / 32
const areaH = 68 * unit + 8
const w = Number(params.get('w') ?? 320)
const num = (name: string) => (params.get(name) === null ? {} : { [name]: Number(params.get(name)) })
const labelled = params.get('label') === '1'

createRoot(document.getElementById('root')!).render(
  <div
    style={{ position: 'absolute', left: 40 + 80 * unit, top: 40 + 80 * unit - areaH / 2, width: w }}
    data-slider-host=""
  >
    <RangeSlider
      {...(labelled ? {} : { label: '', showValue: false })}
      theme={theme}
      size={size}
      {...num('value')}
      {...num('min')}
      {...num('max')}
      {...num('step')}
      {...(params.get('frost') === null ? {} : { restFrost: Number(params.get('frost')) })}
      {...(params.get('scale') === null ? {} : { lensScale: Number(params.get('scale')) })}
      {...(params.get('color') ? { color: params.get('color')! } : {})}
    />
  </div>,
)
