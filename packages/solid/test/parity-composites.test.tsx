import { beforeAll } from 'vite-plus/test'

import { alike } from './alike.ts'
import { cases } from './cases-composites.tsx'
import { loadGlassCss } from './helpers.ts'

beforeAll(async () => {
  await loadGlassCss()
})

alike('cases-composites', cases)
