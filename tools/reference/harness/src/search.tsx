import './search.css'
import { createRoot } from 'react-dom/client'
import { GlassSearch, type GlassSearchLayer } from './kit/glass-search'

// Their GlassSearch alone over the four-colour scene (as button.tsx): ?x=, ?y= its place, ?w= its width in px,
// ?bg= the page colour (hex), ?layers=n (2 to 4, default 3), ?placeholder=, ?after= (layersAfter, ms), ?material=,
// ?arrive=1, ?tempo=quick.
const params = new URLSearchParams(location.search)
if (params.get('bg'))
  document.documentElement.style.background = document.body.style.background = '#' + params.get('bg')
const x = Number(params.get('x') ?? 40)
const y = Number(params.get('y') ?? 120)
const w = Number(params.get('w') ?? 320)
const q = (background: string) => <div style={{ width: 200, height: 200, background }} />
const svg = {
  width: 20,
  height: 20,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
}
const all: GlassSearchLayer[] = [
  {
    value: 'apps',
    label: 'Apps',
    icon: (
      <svg {...svg}>
        <rect x="3" y="3" width="7" height="7" />
        <rect x="14" y="3" width="7" height="7" />
        <rect x="3" y="14" width="7" height="7" />
        <rect x="14" y="14" width="7" height="7" />
      </svg>
    ),
    items: [
      { value: 'notes', label: 'Notes', description: 'Write things down' },
      { value: 'mail', label: 'Mail' },
      { value: 'music', label: 'Music', keywords: ['songs'] },
    ],
  },
  {
    value: 'files',
    label: 'Files',
    icon: (
      <svg {...svg}>
        <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
      </svg>
    ),
    items: [
      { value: 'notes.txt', label: 'notes.txt' },
      { value: 'report.pdf', label: 'report.pdf' },
    ],
  },
  {
    value: 'people',
    label: 'People',
    icon: (
      <svg {...svg}>
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21a8 8 0 0 1 16 0" />
      </svg>
    ),
    items: [
      { value: 'nora', label: 'Nora Ames' },
      { value: 'noel', label: 'Noel Park' },
    ],
  },
  {
    value: 'web',
    label: 'Web',
    icon: (
      <svg {...svg}>
        <circle cx="12" cy="12" r="9" />
        <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
      </svg>
    ),
    items: [{ value: 'news', label: 'News' }],
  },
]
const layers = all.slice(0, Number(params.get('layers') ?? 3))
const after = params.get('after')
const placeholder = params.get('placeholder')

createRoot(document.getElementById('root')!).render(
  <div style={{ position: 'relative', width: 400, height: 400 }}>
    <div style={{ display: 'flex', flexWrap: 'wrap', width: 400 }}>
      {q('#ff0000')}
      {q('#00ff00')}
      {q('#0000ff')}
      {q('#ffff00')}
    </div>
    <div data-search-host="" style={{ position: 'absolute', left: x, top: y, width: w }}>
      <GlassSearch
        label="Search"
        placeholder={placeholder ?? 'Search'}
        layers={layers}
        className="w-full"
        {...(after === null ? {} : { layersAfter: Number(after) })}
        {...(params.get('material') === 'tinted' ? { material: 'tinted' as const } : {})}
        {...(params.get('arrive') === '1' ? { arrive: true } : {})}
        {...(params.get('tempo') === 'quick' ? { tempo: 'quick' as const } : {})}
      />
    </div>
  </div>,
)
