import '@skylence-ai/liquidglass-react/glass.css'
import './globals.css'

import type { Metadata } from 'next'
import Link from 'next/link'
import type { ReactNode } from 'react'

import { ThemeToggle } from '@/components/theme-toggle'

export const metadata: Metadata = {
  title: 'liquidglass in Next.js',
  description: 'The liquidglass React components in a Next.js App Router app.',
}

const pages = [
  { href: '/glass', label: 'Glass' },
  { href: '/button', label: 'Button' },
  { href: '/card', label: 'Card' },
  { href: '/switch', label: 'Switch' },
  { href: '/components', label: 'Components' },
  { href: '/lean', label: 'Lean' },
  { href: '/sweep', label: 'Sweep' },
]

// Runs in the head, before first paint: puts the kept theme (the toggle stores it) on <html data-theme>.
const restoreTheme = `try{var t=localStorage.getItem('liquidglass-theme');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch(e){}`

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // suppressHydrationWarning: the script above sets data-theme on <html> before React hydrates.
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: restoreTheme }} />
      </head>
      <body>
        <header className="bar">
          <Link href="/" className="brand">
            liquidglass
          </Link>
          <nav aria-label="Demos">
            {pages.map((page) => (
              <Link key={page.href} href={page.href}>
                {page.label}
              </Link>
            ))}
          </nav>
          <ThemeToggle />
        </header>
        <main>{children}</main>
      </body>
    </html>
  )
}
