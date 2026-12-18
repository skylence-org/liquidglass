import './index.css'
import { createRoot } from 'react-dom/client'
import { Checkbox } from './kit/controls/Checkbox'

// Their Checkbox alone (no label), its canvas's top left corner at 40, 40. ?checked=1, ?theme=dark,
// ?size=sm|md|lg, ?shape=circle, ?color=, ?bg= (page colour, hex), ?disabled=1, ?n= for a grid of four across.
const params = new URLSearchParams(location.search)
if (params.get('bg'))
  document.documentElement.style.background = document.body.style.background = '#' + params.get('bg')
const theme = params.get('theme') === 'dark' ? 'dark' : params.get('theme') === 'light' ? 'light' : undefined
const size = (params.get('size') ?? 'md') as 'sm' | 'md' | 'lg'
const unit = { sm: 18, md: 22, lg: 28 }[size] / 100

const n = Number(params.get('n') ?? 1)
createRoot(document.getElementById('root')!).render(
  <>
    {Array.from({ length: n }, (_, i) => (
      <div
        key={i}
        style={{
          position: 'absolute',
          left: 40 + 40 * unit + (i % 4) * 140,
          top: 40 + 40 * unit + Math.floor(i / 4) * 120,
        }}
        data-checkbox-host=""
      >
        <Checkbox
          label=""
          checked={params.get('checked') === '1'}
          theme={theme}
          size={size}
          shape={params.get('shape') === 'circle' ? 'circle' : 'rounded'}
          disabled={params.get('disabled') === '1'}
          {...(params.get('color') ? { color: params.get('color')! } : {})}
        />
      </div>
    ))}
  </>,
)
