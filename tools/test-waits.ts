import { readdirSync, readFileSync } from 'node:fs'
import { basename, join, relative } from 'node:path'

/**
 * A guard against real-time waits in the tests: a wait on the wall clock is a race on a slow runner (merge-queue
 * runners are 2.5 to 3 times slower than a laptop). A test owns time instead: it holds a promise and releases it, steps
 * a clock (`page.clock`, `onClock`, `byHand`), counts frames, or waits for the end state.
 *
 * Flags, in the test files (*.spec.ts, *.test.ts, *.test.tsx, and the helpers beside them: every .ts or .tsx in an e2e or
 * test folder, and test-helpers.ts): `waitForTimeout(`, and `setTimeout(` (not `test.setTimeout` or
 * `testInfo.setTimeout`, the test's own limit, and not a delay of 0 given on the same line). A wait that has to be real says why, in a comment on the
 * same line or in the comment lines just above it: `// real-time: <reason>`. A timer of a page whose clock the test
 * owns (`page.clock`) is not a wait on the wall clock: `// page-clock: <reason>`.
 *
 * A wait whose delay is a parameter of the function around it (a `sleep(ms)` helper) takes no reason: the helper's own
 * would cover every call of it, and no call would have to say why its wait is real. Write the wait where it is.
 */
export interface Wait {
  file: string
  line: number
  text: string
}

/** A test, or a helper of the tests: any .ts or .tsx in an e2e or test folder, and test-helpers. */
const TEST_FILE = /\.(?:spec\.ts|test\.tsx?)$|(?:^|[/\\])(?:e2e|test)[/\\].*\.tsx?$|(?:^|[/\\])test-helpers\.tsx?$/u
/** (What is before a delay of 0 may hold calls of its own, two deep: `setTimeout(() => done(at(1)), 0)`.) */
const WAIT =
  /\bwaitForTimeout\s*\(|(?<!\btest(?:Info)?\.)\bsetTimeout\s*\((?!(?:[^()]|\((?:[^()]|\([^()]*\))*\))*,\s*0\s*\))/u
const REASON = /\/\/\s*(?:real-time|page-clock):\s*\S/u
const COMMENT = /^\s*(?:\/\/|\/\*|\*)/u
/** A `setTimeout` whose delay is a bare name, and how far above it that name's parameter list is looked for. */
const NAMED_DELAY = /\bsetTimeout\s*\([^,]*,\s*([A-Za-z_$][\w$]*)\s*\)/u
const HELPER_LINES = 6
/** This file's own test names the patterns in its fixtures. */
const SELF = 'test-waits.test.ts'

/** Whether `name`, the delay of a wait on the last of these lines, is a parameter of a function they open. */
function isParameter(name: string, code: string): boolean {
  const bound = `(?<![\\w$.])${name.replaceAll('$', String.raw`\$`)}(?![\\w$])`
  return new RegExp(
    `\\([^()]*${bound}[^()]*\\)\\s*(?::[^=;{]*)?=>|${bound}\\s*=>|\\bfunction\\b[^(]*\\([^()]*${bound}`,
    'u',
  ).test(code)
}

/** The real-time waits of one file's text that carry no reason, and those no reason can excuse. */
export function findWaits(file: string, source: string): Wait[] {
  const lines = source.split('\n')
  const found: Wait[] = []
  lines.forEach((text, index) => {
    if (COMMENT.test(text) || !WAIT.test(text)) return
    const delay = NAMED_DELAY.exec(text)?.[1]
    const code = lines.slice(Math.max(0, index - HELPER_LINES), index + 1).filter((line) => !COMMENT.test(line))
    if (delay === undefined || !isParameter(delay, code.join('\n'))) {
      if (REASON.test(text)) return
      // The comment lines just above (an oxlint directive may sit between the reason and the wait).
      for (let above = index - 1; above >= 0 && COMMENT.test(lines[above] ?? ''); above--)
        if (REASON.test(lines[above] ?? '')) return
    }
    found.push({ file, line: index + 1, text: text.trim() })
  })
  return found
}

const SKIPPED = new Set(['node_modules', 'dist', 'test-results', 'playwright-report', 'coverage'])

/** Every file under `dir`, but for what is installed, built or left by a run, and hidden folders. */
function* files(dir: string): Generator<string> {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (SKIPPED.has(entry.name) || entry.name.startsWith('.')) continue
    const path = join(dir, entry.name)
    if (entry.isDirectory()) yield* files(path)
    else yield path
  }
}

/** Whether a file (its path from the repository's root) is a test, or a helper of the tests beside them. */
export function isTestFile(file: string): boolean {
  return TEST_FILE.test(file) && basename(file) !== SELF
}

/** The real-time waits without a reason in the test files under `root`'s packages, tools and examples folders. */
export function scan(root: string): Wait[] {
  return ['packages', 'tools', 'examples'].flatMap((folder) =>
    [...files(join(root, folder))]
      .map((path) => relative(root, path))
      .filter((file) => isTestFile(file))
      .flatMap((file) => findWaits(file, readFileSync(join(root, file), 'utf8'))),
  )
}

if (import.meta.main) {
  const waits = scan(join(import.meta.dirname, '..'))
  for (const { file, line, text } of waits)
    console.error(`${file}:${line}: real-time wait without \`// real-time: <reason>\`: ${text}`)
  process.exitCode = waits.length === 0 ? 0 : 1
}
