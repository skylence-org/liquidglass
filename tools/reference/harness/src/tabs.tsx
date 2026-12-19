import './index.css'
import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { GlassTabs } from './kit/glass-tabs'

// Their GlassTabs alone, its top left corner at 40, 40, on the page's own colour. ?value=, ?theme=dark,
// ?size=sm|md|lg, ?orientation=vertical, ?bg= (page colour, hex), ?labels=a,b,c.
const params = new URLSearchParams(location.search)
if (params.get('bg'))
  document.documentElement.style.background = document.body.style.background = '#' + params.get('bg')
if (params.get('theme') === 'dark') document.documentElement.classList.add('dark')
const labels = (params.get('labels') ?? 'Day,Week,Month').split(',')
const size = (params.get('size') ?? 'md') as 'sm' | 'md' | 'lg'

function Page() {
  const [value, setValue] = useState<string | null>(params.get('value') ?? labels[1]!.toLowerCase())
  return (
    <div style={{ position: 'absolute', left: 40, top: 40 }} data-tabs-host="">
      <GlassTabs
        aria-label="Range"
        value={value}
        onValueChange={setValue}
        size={size}
        orientation={params.get('orientation') === 'vertical' ? 'vertical' : 'horizontal'}
        options={labels.map((l) => ({ value: l.toLowerCase(), label: l }))}
      />
    </div>
  )
}

createRoot(document.getElementById('root')!).render(<Page />)
