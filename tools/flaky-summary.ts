import { appendFileSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

interface Test {
  status: string
  projectName: string
  results: readonly unknown[]
}

interface Spec {
  title: string
  file: string
  line: number
  tests?: readonly Test[]
}

interface Suite {
  title: string
  file?: string
  specs?: readonly Spec[]
  suites?: readonly Suite[]
}

/** The part of Playwright's JSON report this reads. */
export interface Report {
  suites?: readonly Suite[]
}

export interface Flaky {
  title: string
  file: string
  project: string
  attempts: number
}

/**
 * The tests of a Playwright JSON report that failed and then passed on a retry. A retry hides a
 * flake from the result, so the job summary names each one: every entry is a todo.
 */
export const flakyTests = (report: Report): Flaky[] => {
  const found: Flaky[] = []
  const walk = (suite: Suite, titles: readonly string[]): void => {
    // The top suite is the file (the project is on each test): only the describe blocks below it are titles.
    const path = suite.title === '' || suite.title === suite.file ? titles : [...titles, suite.title]
    for (const spec of suite.specs ?? []) {
      for (const test of spec.tests ?? []) {
        if (test.status !== 'flaky') continue
        found.push({
          title: [...path, spec.title].join(' › '),
          file: `${spec.file}:${spec.line}`,
          project: test.projectName,
          attempts: test.results.length,
        })
      }
    }
    for (const child of suite.suites ?? []) walk(child, path)
  }
  for (const suite of report.suites ?? []) walk(suite, [])
  return found
}

export const summaryOf = (flaky: readonly Flaky[], label: string): string =>
  flaky.length === 0
    ? ''
    : [
        `### Flaky tests (${label}): ${flaky.length}`,
        '',
        'These failed and then passed on a retry. Each one is a todo.',
        '',
        ...flaky.map((test) => `- \`${test.file}\` ${test.title} (${test.project}, ${test.attempts} attempts)`),
        '',
      ].join('\n')

const isReport = (value: unknown): value is Report => typeof value === 'object' && value !== null

const main = (): void => {
  const [reportPath, label = ''] = process.argv.slice(2)
  if (reportPath === undefined) throw new Error('usage: flaky-summary.ts <report.json> [label]')
  let report: unknown
  try {
    report = JSON.parse(readFileSync(reportPath, 'utf8'))
  } catch {
    // No report: the run died before Playwright wrote one, and the job already failed.
    return
  }
  if (!isReport(report)) return
  const flaky = flakyTests(report)
  const summary = summaryOf(flaky, label)
  if (summary !== '') console.log(summary)
  const summaryFile = process.env['GITHUB_STEP_SUMMARY']
  if (summaryFile !== undefined && summary !== '') appendFileSync(summaryFile, `${summary}\n`)
  const output = process.env['GITHUB_OUTPUT']
  if (output !== undefined) appendFileSync(output, `flaky=${flaky.length > 0}\n`)
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) main()
