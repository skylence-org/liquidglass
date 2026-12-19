import './index.css'
import { createRoot } from 'react-dom/client'
import { GlassSlideToConfirm } from './kit/glass-slide-to-confirm'

// Their GlassSlideToConfirm alone, its track's top left corner at 40, 40, 320 wide. ?size=sm|md|lg|xl,
// ?bg= (page colour, hex), ?state=idle|success (success: confirms at once), ?fill=0 (bare track),
// ?shimmer=1 (off by default here: the band moves on a clock of its own), ?hint=1, ?reset=<ms>.
const params = new URLSearchParams(location.search)
if (params.get('bg'))
  document.documentElement.style.background = document.body.style.background = '#' + params.get('bg')
const size = (params.get('size') ?? 'md') as 'sm' | 'md' | 'lg' | 'xl'

createRoot(document.getElementById('root')!).render(
  <div style={{ position: 'absolute', left: 40, top: 40, width: 320 }} data-slide-host="">
    <GlassSlideToConfirm
      size={size}
      fill={params.get('fill') !== '0'}
      shimmer={params.get('shimmer') === '1'}
      hint={params.get('hint') === '1'}
      resetAfter={Number(params.get('reset') ?? 0)}
      pendingLabel="Sending"
      successLabel="Sent"
      onConfirm={() => new Promise((done) => setTimeout(done, Number(params.get('wait') ?? 600)))}
    >
      Slide to send $240
    </GlassSlideToConfirm>
  </div>,
)
