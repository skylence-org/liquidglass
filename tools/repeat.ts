import { spawnSync } from 'node:child_process'
import { appendFileSync, readFileSync, rmSync } from 'node:fs'
import { relative } from 'node:path'
import { pathToFileURL } from 'node:url'

import { changedFiles } from './affected.ts'
import { isReport, specsOf, type Report } from './flaky-summary.ts'

/**
 * Runs the test files a pull request adds or changes five times, with no retries: a test that fails one time in five is
 * caught here and not in the merge queue. `select` (in CI's `changes` job) gives one job per engine the files run in, and
 * one for the Vitest files; `run` is that job. Playwright repeats by itself (`--repeat-each`), a round of every file at a
 * time. Vitest runs the files five times over: its own `--repeats` runs a test again on the page its file has already
 * used, which is not how the file runs. A change to the example apps' smoke tests is repeated in the apps' own jobs.
 */
const TIMES = 5
/** The tests of one job stop after this long. What was not reached is said in the summary and does not fail the job. */
const LIMIT_MINUTES = 15

const E2E = /^packages\/[^/]+\/e2e\/.+\.spec\.ts$/u
const VITEST = /^(?:packages\/[^/]+\/(?:src|test)|tools)\/.+\.test\.tsx?$/u
const SMOKE = /^examples\/smoke\/.+\.spec\.ts$/u
/** A spec that skips itself outside Chromium, in a line of its own at the top level. */
const CHROMIUM_ONLY = /^test\.skip\(\(\{ browserName \}\) => browserName !== 'chromium'/mu

export interface Job {
  /** A Playwright project of the root config, or `vitest`. */
  engine: string
  /** Space-separated paths from the repository root. */
  files: string
}

/**
 * @param files the files the pull request adds or changes (not those it deletes), from the repository root
 * @param eventName the GitHub event that started the run: anything but a pull request repeats nothing
 * @param read a file's text
 */
export const select = (
  files: readonly string[],
  eventName: string,
  read: (file: string) => string,
): { jobs: Job[]; smoke: boolean } => {
  if (eventName !== 'pull_request') return { jobs: [], smoke: false }
  const specs = files.filter((file) => E2E.test(file))
  const everywhere = specs.filter((file) => !CHROMIUM_ONLY.test(read(file)))
  const jobs = [
    { engine: 'chromium', files: specs },
    { engine: 'firefox', files: everywhere },
    { engine: 'webkit', files: everywhere },
    { engine: 'vitest', files: files.filter((file) => VITEST.test(file)) },
  ]
  return {
    jobs: jobs.filter((job) => job.files.length > 0).map((job) => ({ engine: job.engine, files: job.files.join(' ') })),
    smoke: files.some((file) => SMOKE.test(file)),
  }
}

/** How one test did over its runs. */
export interface Tally {
  title: string
  file: string
  ran: number
  failed: number
}

/** The tests of a Playwright report of a `--repeat-each` run. A test that skips itself is not in the list. */
export const playwrightTallies = (report: Report): Tally[] =>
  specsOf(report).flatMap(({ title, file, tests }) => {
    const wanted = tests.filter((test) => test.expectedStatus !== 'skipped')
    if (wanted.length === 0) return []
    return [
      {
        title,
        file,
        // (Cut off by the time limit, a run is reported as skipped, though the test did not ask for it.)
        ran: wanted.filter((test) => test.status !== 'skipped').length,
        failed: wanted.filter((test) => test.status === 'unexpected').length,
      },
    ]
  })

/** The part of Vitest's JSON report this reads. */
export interface VitestReport {
  testResults: readonly {
    name: string
    status: string
    assertionResults: readonly { fullName: string; status: string }[]
  }[]
}

/** The tests of the Vitest reports of some runs of the same files. */
export const vitestTallies = (reports: readonly VitestReport[], root: string): Tally[] => {
  const tallies = new Map<string, Tally>()
  const note = (file: string, title: string, failed: boolean): void => {
    const key = `${file} ${title}`
    const tally = tallies.get(key) ?? { title, file, ran: 0, failed: 0 }
    tallies.set(key, tally)
    tally.ran++
    if (failed) tally.failed++
  }
  for (const report of reports) {
    for (const result of report.testResults) {
      const file = relative(root, result.name)
      const tests = result.assertionResults.filter(({ status }) => status === 'passed' || status === 'failed')
      for (const test of tests) note(file, test.fullName, test.status === 'failed')
      // A file that does not load, or whose hooks fail, has no failed test of its own.
      if (result.status === 'failed' && tests.every(({ status }) => status === 'passed'))
        note(file, 'the file itself', true)
    }
  }
  return [...tallies.values()]
}

/** A file the time limit cut off, and how many of its runs were done whole. */
export interface Cut {
  file: string
  ran: number
}

/** The files of a Playwright run that the time limit cut off: a file has run as often as the test of it that ran least. */
export const cutOf = (tallies: readonly Tally[]): Cut[] => {
  const files = new Map<string, number>()
  for (const { file, ran } of tallies) {
    const path = file.replace(/:\d+$/u, '')
    files.set(path, Math.min(ran, files.get(path) ?? TIMES))
  }
  return [...files].filter(([, ran]) => ran < TIMES).map(([file, ran]) => ({ file, ran }))
}

/** The job summary. */
export const summaryOf = (tallies: readonly Tally[], cut: readonly Cut[], label: string): string => {
  const failed = tallies.filter((tally) => tally.failed > 0)
  const counts = [
    failed.length === 0 ? 'none failed' : `${failed.length} failed`,
    ...(cut.length === 0 ? [] : [`files cut off: ${cut.length}`]),
  ]
  return [
    `### Changed tests, ${TIMES} times (${label}): ${counts.join(', ')}`,
    '',
    `${tallies.length} tests in the files this pull request adds or changes, each run up to ${TIMES} times with no retries.`,
    ...(failed.length === 0
      ? []
      : [
          '',
          ...failed.map(
            ({ file, title, ...tally }) => `- \`${file}\` ${title}: failed ${tally.failed} of ${tally.ran} runs`,
          ),
        ]),
    ...(cut.length === 0
      ? []
      : [
          '',
          `The ${LIMIT_MINUTES} minutes for these tests were up. Not run ${TIMES} times:`,
          '',
          ...cut.map(({ file, ran }) => `- \`${file}\`: ${ran} of ${TIMES} runs done`),
        ]),
    '',
  ].join('\n')
}

const isVitestReport = (value: unknown): value is VitestReport =>
  typeof value === 'object' && value !== null && 'testResults' in value && Array.isArray(value.testResults)

const reportAt = (path: string): unknown => {
  try {
    return JSON.parse(readFileSync(path, 'utf8'))
  } catch {
    return undefined
  }
}

const npx = (args: readonly string[], timeout?: number): boolean =>
  spawnSync('npx', ['--no', ...args], { stdio: 'inherit', ...(timeout === undefined ? {} : { timeout }) }).status === 0

/** What a job's runs gave. `whole`: nothing went wrong but what the tallies and the cuts say. */
interface Outcome {
  tallies: Tally[]
  cut: Cut[]
  whole: boolean
}

const playwright = (args: readonly string[], path: string): Outcome => {
  rmSync(path, { force: true })
  const limit = LIMIT_MINUTES * 60_000
  const start = Date.now()
  const passed = npx([
    'playwright',
    'test',
    `--repeat-each=${TIMES}`,
    '--retries=0',
    `--global-timeout=${limit}`,
    ...args,
  ])
  const report = reportAt(path)
  if (!isReport(report)) return { tallies: [], cut: [], whole: false }
  const tallies = playwrightTallies(report)
  // Out of time, Playwright fails too: that alone is not a failure here.
  const late = Date.now() - start >= limit
  return {
    tallies,
    cut: late ? cutOf(tallies) : [],
    whole: passed || late || tallies.some((tally) => tally.failed > 0),
  }
}

const vitest = (files: readonly string[]): Outcome => {
  const end = Date.now() + LIMIT_MINUTES * 60_000
  const path = 'test-results/vitest.json'
  const reports: VitestReport[] = []
  let whole = true
  for (let round = 0; round < TIMES; round++) {
    const left = end - Date.now()
    if (left <= 0) break
    rmSync(path, { force: true })
    const passed = npx(
      ['vp', 'test', 'run', '--reporter=default', '--reporter=json', `--outputFile.json=${path}`, ...files],
      left,
    )
    const report = reportAt(path)
    if (isVitestReport(report)) {
      reports.push(report)
      if (!passed && report.testResults.every(({ status }) => status === 'passed')) whole = false
    } else if (Date.now() < end) whole = false
  }
  const ran = reports.length
  // A run the limit stopped halfway wrote no report: every file has the runs before it.
  return {
    tallies: vitestTallies(reports, process.cwd()),
    cut: ran < TIMES ? files.map((file) => ({ file, ran })) : [],
    whole,
  }
}

const main = (): void => {
  const [command, engine = ''] = process.argv.slice(2)
  if (command === 'select') {
    const { jobs, smoke } = select(changedFiles('d'), process.env['EVENT_NAME'] ?? '', (file) =>
      readFileSync(file, 'utf8'),
    )
    const lines = `repeat=${JSON.stringify(jobs)}\nrepeat_smoke=${smoke}\n`
    console.log(lines)
    const target = process.env['GITHUB_OUTPUT']
    if (target !== undefined) appendFileSync(target, lines)
    return
  }
  if (command !== 'run' || engine === '') throw new Error('usage: repeat.ts select | run <engine | vitest | smoke>')
  // From the environment, not the command line: the names are the pull request's.
  const files = (process.env['FILES'] ?? '').split(' ').filter((file) => file !== '')
  if (files.length === 0 && engine !== 'smoke') throw new Error('no FILES to run')
  const { tallies, cut, whole } =
    engine === 'vitest'
      ? vitest(files)
      : engine === 'smoke'
        ? playwright(['--config', 'examples/playwright.config.ts'], 'examples/playwright-report/report.json')
        : playwright(
            ['--project', engine, '--workers', engine === 'chromium' ? '1' : '2', ...files],
            'playwright-report/report.json',
          )
  const summary = summaryOf(tallies, cut, engine === 'smoke' ? `example app ${process.env['EXAMPLE'] ?? ''}` : engine)
  console.log(summary)
  if (!whole) console.log('The run itself failed: see above.')
  const summaryFile = process.env['GITHUB_STEP_SUMMARY']
  if (summaryFile !== undefined) appendFileSync(summaryFile, `${summary}\n`)
  process.exitCode = whole && tallies.every((tally) => tally.failed === 0) ? 0 : 1
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) main()
