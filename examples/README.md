# Example apps

Two apps that use the published shape of the packages, the way an app of yours would:

| App          | Framework                        | Package                          | Pages                                   |
| ------------ | -------------------------------- | -------------------------------- | --------------------------------------- |
| [next](next) | Next.js 16, App Router, React 19 | `@skylence-ai/liquidglass-react` | Glass, Button, Card, Switch             |
| [nuxt](nuxt) | Nuxt 4, Vue 3.5                  | `@skylence-ai/liquidglass-vue`   | Glass, Button, Card (no Vue switch yet) |

Each page has one component over its own backdrop: a canvas painted in the page (Glass, Button, Card), or a flat colour (Switch, which draws no backdrop). Both apps share the layout idea: a header with the links between pages, which is a client-side navigation (`<Link>` in Next, `<NuxtLink>` in Nuxt). The server renders the CSS material (`glass.css`, `data-glass`); the glass draws in the browser once the page has hydrated.

## Run one

The apps are not part of the root workspaces: each has its own `package-lock.json`, so the root `npm install` stays the size it is. They install the packages from this repository as copies of what npm would ship (`file:` dependencies and `install-links=true` in the app's `.npmrc`), so the packages must be built first, and a rebuilt package needs `npm install` again in the app.

```sh
npm install            # in the repository root
npm run build          # builds the packages (dist)
cd examples/next       # or examples/nuxt
npm install
npm run dev            # next dev, nuxt dev
npm run build && npm start      # Next: production build, then serve it
npm run build && npm run preview   # Nuxt
```

## Security updates

Dependabot security updates cover both apps through their lockfiles. When a transitive dependency has no fixed version reachable through the app's own dependencies (Dependabot reports `security_update_not_possible`, as it did for minimatch and tar in #72), pin it with `overrides` in that app's `package.json`, run `npm install` there and rebuild. `exclude-paths` and `open-pull-requests-limit` in `dependabot.yml` only affect version updates, so they cannot switch the example apps off for security updates.

## Smoke tests

`examples/smoke/smoke.spec.ts` is one spec, run against each app's production build in Chromium (`examples/playwright.config.ts`, one project per app). For every page it checks that the server markup has the glass element without a tier, that every glass reaches the `webgl2` tier with a canvas of its own, and that the console has no errors. It then clicks through the links and checks that the window was never reloaded and that the canvases on the page are exactly those of the page you are on, none left from one you left.

```sh
npx playwright install chromium   # once
npm run test:examples             # from the repository root, with both apps built
EXAMPLE=next npm run test:examples   # one app
```

CI runs one job per app (`examples` in `.github/workflows/ci.yml`). `tools/affected.ts` selects it when the core, the app's binding (React for Next, Vue for Nuxt) or the app's own files change, and both when the smoke spec or its config change.
