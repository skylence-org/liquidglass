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
    options: {
      typeAware: true,
      typeCheck: true,
    },
    overrides: [
      {
        files: ['**/*.test.ts'],
        plugins: ['vitest'],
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
