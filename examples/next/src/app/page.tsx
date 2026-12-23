import Link from 'next/link'

export default function Home() {
  return (
    <>
      <h1>liquidglass in Next.js</h1>
      <p className="lede">
        The React components from <code>@skylence-ai/liquidglass-react</code>, in an App Router app. The server renders
        the CSS material; the glass is drawn in the browser once the page has hydrated.
      </p>
      <ul>
        <li>
          <Link href="/glass">Glass</Link>
        </li>
        <li>
          <Link href="/button">Button</Link>
        </li>
        <li>
          <Link href="/card">Card</Link>
        </li>
        <li>
          <Link href="/switch">Switch</Link>
        </li>
        <li>
          <Link href="/components">Components</Link>
        </li>
        <li>
          <Link href="/lean">Lean</Link>
        </li>
        <li>
          <Link href="/sweep">Sweep</Link>
        </li>
      </ul>
    </>
  )
}
