import { defineConfig } from 'vite-plus'
import { playwright } from 'vite-plus/test/browser-playwright'

const ignored = [
  '**/node_modules/**',
  '**/dist/**',
  '**/.svelte-kit/**',
  '**/.astro/**',
  '**/.next/**',
  '**/.nuxt/**',
  '**/.output/**',
  '**/coverage/**',
  '**/package-lock.json',
]

export default defineConfig({
  fmt: {
    ignorePatterns: ignored,
    singleQuote: true,
    semi: false,
    printWidth: 120,
  },
  lint: {
    // The reference tools are one-off comparison scripts and a harness around another project's
    // code (tools/reference/README.md), and dom-snapshot.ts is Liquid Glass UI's painter copied with two
    // marked patches (NOTICE): they are formatted, not held to the library's lint. The example apps are
    // formatted too, but typed by their own tools: they have dependencies of their
    // own, installed in their folders and not in the root install this check runs on.
    ignorePatterns: [
      ...ignored,
      'tools/reference/**',
      'examples/angular/**',
      'examples/astro/**',
      'examples/next/**',
      'examples/nuxt/**',
      'examples/solidstart/**',
      'examples/sveltekit/**',
      'packages/core/src/page-picture/dom-snapshot.ts',
      'packages/core/src/page-effects/wave-model.ts',
      'packages/core/src/page-effects/wave-renderer.ts',
    ],
    plugins: ['typescript', 'unicorn', 'oxc', 'import'],
    // Everything in these groups fails the check. `style` stays off (Oxfmt owns style) and
    // `restriction` and `nursery` are opt-in per rule.
    categories: {
      correctness: 'error',
      suspicious: 'error',
      pedantic: 'error',
      perf: 'error',
    },
    rules: {
      // DOM types (Document, MediaQueryList) are not readonly, so every function that takes one
      // would need a wrapper type.
      'typescript/prefer-readonly-parameter-types': 'off',
    },
    options: {
      typeAware: true,
      typeCheck: true,
    },
    overrides: [
      {
        files: ['**/*.test.ts', '**/*.test.tsx', '**/e2e/**/*.ts'],
        plugins: ['vitest'],
        rules: {
          // A test double stands in for a browser object, which takes a cast.
          'typescript/no-unsafe-type-assertion': 'off',
          // A describe block holds its tests: its length is the number of tests, not complexity.
          'eslint/max-lines-per-function': 'off',
          // Recorded fixtures make a test file long without making it complex.
          'eslint/max-lines': 'off',
        },
      },
      {
        // The example apps' smoke tests run their steps in order: each awaits the page the one before left.
        files: ['examples/smoke/**/*.ts'],
        rules: { 'eslint/no-await-in-loop': 'off' },
      },
      {
        // The turns of a sweep (a wave, a band) are Liquid Glass UI's, ported: one long timeline each, kept whole so that it
        // reads against theirs.
        files: ['packages/core/src/page-effects/sweep-wave.ts', 'packages/core/src/page-effects/sweep-band.ts'],
        rules: { 'eslint/max-lines': 'off', 'eslint/max-lines-per-function': 'off' },
      },
      {
        // Copied unchanged from Liquid Glass UI so the glass looks the same: its length is theirs.
        files: ['packages/core/src/glass-shader.ts', 'packages/core/src/switch-shader.ts'],
        rules: { 'eslint/max-lines': 'off' },
      },
      {
        // look.ts writes every uniform of the glass shader, for each kind of glass (button, card, tinted, field).
        files: ['packages/core/src/look.ts'],
        rules: { 'eslint/max-lines': 'off' },
      },
      {
        // A component's markup is most of its lines.
        files: ['packages/react/src/search*.tsx', 'packages/react/src/search-state.ts'],
        rules: { 'eslint/max-lines-per-function': 'off' },
      },
      {
        // A Vue component is one function: its setup, with its state, and the render function it returns, with its markup.
        files: ['packages/vue/src/*.ts'],
        rules: { 'eslint/max-lines-per-function': 'off' },
      },
      {
        // A Solid component is one function that runs once: its state, what it makes of the element, and its markup.
        files: ['packages/solid/src/*.tsx', 'packages/solid/src/search-state.ts'],
        rules: { 'eslint/max-lines-per-function': 'off' },
      },
      {
        // The webgl2 tier of every kind of glass (button, card, tinted, field): one frame loop, so one file.
        files: ['packages/core/src/backdrop.ts'],
        rules: { 'eslint/max-lines': 'off', 'import/max-dependencies': 'off' },
      },
      {
        // The renderer stood at both limits: what it does where copies are slow (slow-copy.ts) took it past them.
        files: ['packages/core/src/webgl.ts'],
        rules: { 'eslint/max-lines': 'off', 'import/max-dependencies': 'off' },
      },
      {
        // The toaster is one class (the queue, its timers, the stack, the page's lean for an arriving toast): the three lines
        // the lean added take it past the limit it stood at.
        files: ['packages/core/src/toast.ts'],
        rules: { 'eslint/max-lines': 'off' },
      },
      {
        // The glass's options and the springs of interactive glass each took the droplet's few lines past the limit they stood at.
        files: ['packages/core/src/glass.ts', 'packages/core/src/motion.ts'],
        rules: { 'eslint/max-lines': 'off' },
      },
      {
        // The tempo (a component's own, and the page's kept up as it changes) takes these past the limit they stood at (300).
        files: ['packages/core/src/accordion.ts', 'packages/core/src/popup.ts'],
        rules: { 'eslint/max-lines': 'off' },
      },
      {
        // Each stood at the limit (300): focus that stays while an overlay is made again, a trigger held still under its open
        // popup, and a select that opens again with a new look are a few lines on each.
        files: ['packages/core/src/overlay.ts', 'packages/core/src/interaction.ts', 'packages/core/src/select.ts'],
        rules: { 'eslint/max-lines': 'off' },
      },
      {
        // The two halves of a tab bar on the page: each only ties its motion, its pointer and its pictures to the renderer.
        files: ['packages/core/src/tab-bar-glass.ts', 'packages/core/src/tab-bar-view.ts'],
        rules: { 'import/max-dependencies': 'off' },
      },
      {
        // One class for one button (the label's letters, the swell, the press, the page's turn on a success): the sweep's
        // few lines take it past the limit it stood at (296).
        files: ['packages/core/src/action-button.ts'],
        rules: { 'eslint/max-lines': 'off' },
      },
    ],
  },
  // Packages import each other from source (the `@liquidglass/source` export condition), so tests and type
  // checks work on a fresh clone, before anything is built.
  resolve: {
    conditions: ['@liquidglass/source', 'module', 'browser', 'development|production'],
  },
  test: {
    // Polls wait up to 5 s, not Vitest's 1 s: the first glass of a page sets WebGL up, and on a software GL a frame is slow.
    expect: { poll: { timeout: 5000 } },
    // `vp test --changed` reruns everything when one of these changes: the stylesheet and the configs reach
    // every test without an import the module graph sees. This replaces Vitest's own list, so it repeats it.
    forceRerunTriggers: ['**/glass.css', '**/package.json', '**/vite.config.*', '**/vitest.*config.*'],
    projects: [
      // Named `unit` or `unit:<framework>` (Node) and `browser:<framework>` (Chromium): `--project 'unit*'` and
      // `--project 'browser*'` each run a whole kind, for every framework.
      {
        extends: true,
        test: { name: 'unit', include: ['packages/*/src/**/*.test.ts', 'tools/*.test.ts'] },
      },
      {
        extends: true,
        test: {
          name: 'browser:react',
          include: ['packages/*/src/**/*.test.tsx'],
          browser: { enabled: true, headless: true, provider: playwright(), instances: [{ browser: 'chromium' }] },
        },
      },
      // The Vue binding's browser tests, with a config of their own in the package.
      'packages/vue/vitest.config.ts',
      // The Svelte package's component and server rendering tests: its own configs (they need the Svelte compiler).
      'packages/svelte/vitest.*.config.ts',
      // The Solid binding's own config: its JSX is compiled by Solid's compiler, not React's.
      'packages/solid/vite.config.ts',
      // The Angular binding's own config: Analog compiles its components.
      'packages/angular/vitest.config.ts',
    ],
  },
  pack: {
    dts: true,
    format: ['esm'],
    sourcemap: true,
    inputOptions: {
      // The React package's entry starts with 'use client' (for React Server Components), and the
      // directive of an entry module is kept at the top of its bundle: the warning about directives
      // that bundling may lose does not apply to it.
      onLog(level, log, handler) {
        if (log.code === 'MODULE_LEVEL_DIRECTIVE' && log.message.includes('"use client" in "src/index.ts"')) return
        handler(level, log)
      },
      // The page-effects entry imports core through core's own entry (page-effects/index.ts): with
      // this, the bundler keeps the modules both use in dist/index.mjs, which page-effects imports
      // from, instead of moving them into a chunk of their own that both import.
      preserveEntrySignatures: 'allow-extension',
    },
  },
})
