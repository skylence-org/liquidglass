import { execFileSync } from 'node:child_process'
import { appendFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

/**
 * Which CI jobs a change needs. Every package depends on the core and none on another, so the
 * dependency graph is a star: a change in the core, or in any file outside a package (root config,
 * lockfile, workflows), reaches everything; a change in one binding reaches that binding only.
 * The reference tools, findings and Markdown files are not part of any build.
 *
 * The check job (lint, type check, unit tests, build) always runs and is not part of the result.
 * Only the pull_request event selects: a push to main, a merge group and a manual run run everything.
 */

export interface Job {
  engine: string
  /** Playwright's `--shard` value: `1/3`, or `1/1` for the whole run. */
  shard: string
  /** Space-separated e2e folders to run, or empty for all of them. */
  paths: string
}

export interface Selection {
  full: boolean
  /** Space-separated Vitest project names (`browser*` is the whole kind), or empty for none. */
  browserProjects: string
  e2e: boolean
  matrix: Job[]
}

/** The binding packages, and whether each has a Playwright e2e folder. */
const bindings: Readonly<Record<string, boolean>> = {
  react: false,
  vue: true,
  svelte: true,
  solid: true,
  angular: true,
}

const chromiumShards = 3

/** The scripts that pick and report the browser jobs: a change to them is first exercised by those jobs. */
const ciScripts: ReadonlySet<string> = new Set(['tools/affected.ts', 'tools/flaky-summary.ts'])

const isDocs = (file: string): boolean =>
  file.endsWith('.md') ||
  file === 'LICENSE' ||
  file === 'NOTICE' ||
  file.startsWith('findings/') ||
  (file.startsWith('tools/') && !ciScripts.has(file))

/** The binding a file belongs to, or 'all' for a file that touches everything (the core included). */
const owner = (file: string): string => {
  const [dir, name] = file.split('/')
  if (dir !== 'packages' || name === undefined) return 'all'
  return Object.hasOwn(bindings, name) ? name : 'all'
}

const everything = (): Selection => ({
  full: true,
  browserProjects: 'browser*',
  e2e: true,
  matrix: [
    ...Array.from({ length: chromiumShards }, (_, index) => ({
      engine: 'chromium',
      shard: `${index + 1}/${chromiumShards}`,
      paths: '',
    })),
    { engine: 'firefox', shard: '1/1', paths: '' },
    { engine: 'webkit', shard: '1/1', paths: '' },
  ],
})

/**
 * @param files the changed files, as paths from the repository root
 * @param eventName the GitHub event that started the run
 */
export const select = (files: readonly string[], eventName: string): Selection => {
  if (eventName !== 'pull_request' || files.length === 0) return everything()
  const touched = new Set<string>()
  for (const file of files) {
    if (isDocs(file)) continue
    const which = owner(file)
    if (which === 'all') return everything()
    touched.add(which)
  }
  const frameworks = [...touched].toSorted()
  const withE2e = frameworks.filter((name) => bindings[name] === true)
  return {
    full: false,
    browserProjects: frameworks.map((name) => `browser:${name}`).join(' '),
    e2e: withE2e.length > 0,
    // The binding e2e tests run in Chromium only: the engines are the core's concern.
    matrix:
      withE2e.length === 0
        ? []
        : [{ engine: 'chromium', shard: '1/1', paths: withE2e.map((name) => `packages/${name}/e2e`).join(' ') }],
  }
}

/** The outputs of a job in the shape GitHub Actions reads: one string per name. */
export const outputsOf = (selection: Selection): Record<string, string> => ({
  full: String(selection.full),
  browser_projects: selection.browserProjects,
  e2e: String(selection.e2e),
  matrix: JSON.stringify(selection.matrix),
})

const main = (): void => {
  const eventName = process.env['EVENT_NAME'] ?? ''
  const base = process.env['BASE_REF'] ?? 'main'
  // --no-renames: by default a move prints only its destination, so a file moved out of the core
  // into one binding would hide the core path and select that binding alone.
  const files =
    eventName === 'pull_request'
      ? execFileSync('git', ['diff', '--name-only', '--no-renames', `origin/${base}...HEAD`], { encoding: 'utf8' })
          .split('\n')
          .filter((line) => line !== '')
      : []
  const outputs = outputsOf(select(files, eventName))
  console.log(JSON.stringify({ eventName, files, outputs }, null, 2))
  const target = process.env['GITHUB_OUTPUT']
  if (target === undefined) return
  for (const [key, value] of Object.entries(outputs)) appendFileSync(target, `${key}=${value}\n`)
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) main()
