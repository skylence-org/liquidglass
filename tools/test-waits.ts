import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'

/**
 * A guard against real-time waits in the tests: a wait on the wall clock is a race on a slow runner (merge-queue
 * runners are 2.5 to 3 times slower than a laptop). A test owns time instead: it holds a promise and releases it, steps
 * a clock (`page.clock`, `onClock`, `byHand`), counts frames, or waits for the end state.
 *
 * Flags, in *.spec.ts, *.test.ts and *.test.tsx: `waitForTimeout(`, and `setTimeout(` (not `test.setTimeout`, the test's
 * own limit, and not a delay of 0 given on the same line). A wait that has to be real says why, in a comment on the
 * same line or in the comment lines just above it: `// real-time: <reason>`. A timer of a page whose clock the test
 * owns (`page.clock`) is not a wait on the wall clock: `// page-clock: <reason>`.
 */
export interface Wait {
  file: string
  line: number
  text: string
}

const TEST_FILE = /\.(?:spec\.ts|test\.tsx?)$/u
const WAIT = /\bwaitForTimeout\s*\(|(?<!\btest\.)\bsetTimeout\s*\((?![^)]*,\s*0\s*\))/u
const REASON = /\/\/\s*(?:real-time|page-clock):\s*\S/u
const COMMENT = /^\s*(?:\/\/|\/\*|\*)/u
/** This file's own test names the patterns in its fixtures. */
const SELF = 'test-waits.test.ts'

/** The real-time waits of one file's text that carry no reason. */
export function findWaits(file: string, source: string): Wait[] {
  const lines = source.split('\n')
  const found: Wait[] = []
  lines.forEach((text, index) => {
    if (COMMENT.test(text) || !WAIT.test(text) || REASON.test(text)) return
    // The comment lines just above (an oxlint directive may sit between the reason and the wait).
    for (let above = index - 1; above >= 0 && COMMENT.test(lines[above] ?? ''); above--)
      if (REASON.test(lines[above] ?? '')) return
    found.push({ file, line: index + 1, text: text.trim() })
  })
  return found
}

const SKIPPED = new Set(['node_modules', 'dist', '.git', 'test-results', 'playwright-report', 'coverage'])

function* testFiles(dir: string): Generator<string> {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (SKIPPED.has(entry.name)) continue
    const path = join(dir, entry.name)
    if (entry.isDirectory()) yield* testFiles(path)
    else if (TEST_FILE.test(entry.name) && entry.name !== SELF) yield path
  }
}

/** The real-time waits without a reason in the test files under `root`'s packages and tools folders. */
export function scan(root: string): Wait[] {
  return ['packages', 'tools'].flatMap((folder) =>
    [...testFiles(join(root, folder))].flatMap((path) => findWaits(relative(root, path), readFileSync(path, 'utf8'))),
  )
}

if (import.meta.main) {
  const waits = scan(join(import.meta.dirname, '..'))
  for (const { file, line, text } of waits)
    console.error(`${file}:${line}: real-time wait without \`// real-time: <reason>\`: ${text}`)
  process.exitCode = waits.length === 0 ? 0 : 1
}
