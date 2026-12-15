import { defineConfig } from 'vite-plus'

const ignored = ['**/node_modules/**', '**/dist/**', '**/coverage/**', '**/package-lock.json']

export default defineConfig({
  fmt: {
    ignorePatterns: ignored,
    singleQuote: true,
    semi: false,
    printWidth: 120,
  },
  lint: {
    ignorePatterns: ignored,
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
        files: ['**/*.test.ts', '**/e2e/**/*.ts'],
        plugins: ['vitest'],
        rules: {
          // A test double stands in for a browser object, which takes a cast.
          'typescript/no-unsafe-type-assertion': 'off',
          // A describe block holds its tests: its length is the number of tests, not complexity.
          'eslint/max-lines-per-function': 'off',
        },
      },
    ],
  },
  test: {
    include: ['packages/*/src/**/*.test.ts'],
  },
  pack: {
    dts: true,
    format: ['esm'],
    sourcemap: true,
  },
})
