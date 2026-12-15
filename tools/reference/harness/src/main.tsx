import './index.css'
import { createRoot } from 'react-dom/client'
import { GlassCard } from './kit/glass-card'

const params = new URLSearchParams(location.search)
const x = Number(params.get('x') ?? 100)
const q = (background: string) => <div style={{ width: 200, height: 200, background }} />

createRoot(document.getElementById('root')!).render(
  <div style={{ position: 'relative', width: 400, height: 400 }}>
    <div style={{ display: 'flex', flexWrap: 'wrap', width: 400 }}>
      {q('#ff0000')}
      {q('#00ff00')}
      {q('#0000ff')}
      {q('#ffff00')}
    </div>
    <div style={{ position: 'absolute', left: x, top: 100 }}>
      <GlassCard style={{ width: 200, height: 200 }} />
    </div>
  </div>,
)
