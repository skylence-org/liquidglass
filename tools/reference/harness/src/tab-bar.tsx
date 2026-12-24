import './index.css'
import { createRoot } from 'react-dom/client'
import { GlassSurfaceProvider } from './kit/glass-surface'
import { GlassTabBar } from './kit/glass-tab-bar'

// Their GlassTabBar alone on their `liquid` glass, its top left corner at 40, 170, over four squares of 200 px in flow.
// ?value=, ?theme=dark, ?plain=1 (no squares), ?labels=a,b,c, ?blank=1 (no label has text and each icon is a filled
// box, so the picture is the same in any font), ?bg= (page colour, hex), ?w= (the bar's width).
const params = new URLSearchParams(location.search)
const dark = params.get('theme') === 'dark'
if (params.get('bg') || dark)
  document.documentElement.style.background = document.body.style.background = params.get('bg')
    ? '#' + params.get('bg')
    : '#09090b'
if (dark) document.documentElement.classList.add('dark')
const labels = (params.get('labels') ?? 'Home,Search,Inbox,Profile').split(',')
const blank = params.get('blank') === '1'
const ICONS = [
  'M3 11 12 3l9 8v10h-6v-6H9v6H3z',
  'M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM15 15l6 6',
  'M3 5h18v14H3zM3 6l9 7 9-7',
  'M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4 21a8 8 0 0 1 16 0z',
]
const Icon = ({ i }: { i: number }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <path d={ICONS[i % ICONS.length]} />
  </svg>
)
const items = labels.map((label, i) => ({
  value: label.toLowerCase(),
  label: blank ? '\u00a0' : label,
  icon: blank ? <span style={{ display: 'block', borderRadius: 8, background: 'currentColor' }} /> : <Icon i={i} />,
}))
const COLOURS = ['#e11d48', '#2563eb', '#16a34a', '#f59e0b']

createRoot(document.getElementById('root')!).render(
  <GlassSurfaceProvider surface="liquid">
    {params.get('plain') === '1' ? null : (
      <div style={{ display: 'grid', gridTemplateColumns: '200px 200px', width: 400, height: 400 }}>
        {COLOURS.map((c) => (
          <div key={c} style={{ background: c }} />
        ))}
      </div>
    )}
    <div style={{ position: 'absolute', left: 40, top: 170, width: Number(params.get('w') ?? 360) }}>
      <GlassTabBar aria-label="Sections" items={items} defaultValue={params.get('value') ?? items[0]!.value} />
    </div>
  </GlassSurfaceProvider>,
)
