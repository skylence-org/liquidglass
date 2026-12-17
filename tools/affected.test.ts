import { describe, expect, it } from 'vite-plus/test'

import { outputsOf, select } from './affected.ts'

const pr = (...files: string[]) => select(files, 'pull_request')

describe('select', () => {
  it('runs everything for a change in the core', () => {
    expect(pr('packages/core/src/glass.ts', 'packages/vue/src/glass.ts').full).toBe(true)
  })

  it('runs everything for a root, workflow or config file', () => {
    for (const file of [
      'package.json',
      'package-lock.json',
      'vite.config.ts',
      'playwright.config.ts',
      '.github/workflows/ci.yml',
    ]) {
      expect(pr(file).full).toBe(true)
    }
  })

  it('runs everything for a package it does not know', () => {
    expect(pr('packages/qwik/src/index.ts').full).toBe(true)
  })

  it('runs everything off a pull request and when the list of files is empty', () => {
    for (const event of ['push', 'merge_group', 'workflow_dispatch']) {
      expect(select(['packages/vue/src/glass.ts'], event).full).toBe(true)
    }
    expect(pr().full).toBe(true)
  })

  it('shards Chromium in three and runs Firefox and WebKit whole for everything', () => {
    const { matrix, browserProjects, e2e } = pr('packages/core/src/glass.ts')
    expect(matrix.map((job) => `${job.engine} ${job.shard}`)).toEqual([
      'chromium 1/3',
      'chromium 2/3',
      'chromium 3/3',
      'firefox 1/1',
      'webkit 1/1',
    ])
    expect(browserProjects).toBe('browser*')
    expect(e2e).toBe(true)
  })

  it('runs one binding: its browser tests and its e2e folder, in Chromium', () => {
    expect(pr('packages/vue/src/glass.ts', 'packages/vue/README.md')).toEqual({
      full: false,
      browserProjects: 'browser:vue',
      e2e: true,
      matrix: [{ engine: 'chromium', shard: '1/1', paths: 'packages/vue/e2e' }],
    })
  })

  it('runs every touched binding, sorted', () => {
    const selection = pr('packages/solid/src/a.ts', 'packages/angular/src/b.ts')
    expect(selection.browserProjects).toBe('browser:angular browser:solid')
    expect(selection.matrix).toEqual([
      { engine: 'chromium', shard: '1/1', paths: 'packages/angular/e2e packages/solid/e2e' },
    ])
  })

  it('has no e2e job for a binding without e2e tests', () => {
    expect(pr('packages/react/src/glass.tsx')).toEqual({
      full: false,
      browserProjects: 'browser:react',
      e2e: false,
      matrix: [],
    })
  })

  it('runs no browser job for documents, findings, tools and the reference harness', () => {
    const files = [
      'README.md',
      'packages/core/README.md',
      'findings/notes.txt',
      'tools/affected.test.ts',
      'tools/reference/px.mjs',
      'LICENSE',
    ]
    expect(pr(...files)).toEqual({ full: false, browserProjects: '', e2e: false, matrix: [] })
  })

  it('lets one core file override documents and bindings', () => {
    expect(pr('README.md', 'packages/vue/src/a.ts', 'packages/core/glass.css').full).toBe(true)
  })

  it('runs everything when a file moves from the core into a binding (both paths listed)', () => {
    expect(pr('packages/core/src/util.ts', 'packages/vue/src/util.ts').full).toBe(true)
  })

  it('runs everything for the scripts that select and report the jobs', () => {
    expect(pr('tools/affected.ts').full).toBe(true)
    expect(pr('tools/flaky-summary.ts').full).toBe(true)
  })
})

describe('outputsOf', () => {
  it('writes every value as a string, the matrix as JSON', () => {
    expect(outputsOf(pr('packages/vue/src/a.ts'))).toEqual({
      full: 'false',
      browser_projects: 'browser:vue',
      e2e: 'true',
      matrix: '[{"engine":"chromium","shard":"1/1","paths":"packages/vue/e2e"}]',
    })
  })
})
