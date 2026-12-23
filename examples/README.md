# Example apps

Six apps that use the published shape of the packages, the way an app of yours would:

| App                      | Framework                        | Package                                                      |
| ------------------------ | -------------------------------- | ------------------------------------------------------------ |
| [angular](angular)       | Angular 22, `@angular/ssr`       | `@skylence-ai/liquidglass-angular`                           |
| [astro](astro)           | Astro 7, islands of React 19     | `@skylence-ai/liquidglass`, `@skylence-ai/liquidglass-react` |
| [next](next)             | Next.js 16, App Router, React 19 | `@skylence-ai/liquidglass-react`                             |
| [nuxt](nuxt)             | Nuxt 4, Vue 3.5                  | `@skylence-ai/liquidglass-vue`                               |
| [solidstart](solidstart) | SolidStart 2, Solid 1.9          | `@skylence-ai/liquidglass-solid`                             |
| [sveltekit](sveltekit)   | SvelteKit 3, Svelte 5            | `@skylence-ai/liquidglass-svelte`                            |

The pages are the same in every app: Glass, Button, Card, Switch, Components, Lean and Sweep.

Each page has one component over its own backdrop: a canvas painted in the page (Glass, Button, Card), or a flat colour (Switch, which draws no backdrop). Components has one of each of the others, over one canvas. The apps share the layout idea: a header with the links between pages, which is a client-side navigation (`<Link>` in Next, `<NuxtLink>` in Nuxt, a plain `<a>` in SvelteKit, `routerLink` in Angular, `<A>` in SolidStart, a plain `<a>` under `<ClientRouter />` in Astro). The server renders the CSS material (`glass.css`, `data-glass`); the glass draws in the browser once the page has hydrated.

## Run one

The apps are not part of the root workspaces: each has its own `package-lock.json`, so the root `npm install` stays the size it is. They install the packages from this repository as copies of what npm would ship (`file:` dependencies and `install-links=true` in the app's `.npmrc`), so the packages must be built first, and a rebuilt package needs `npm install` again in the app.

```sh
npm install            # in the repository root
npm run build          # builds the packages (dist)
cd examples/next       # or another app's folder
npm install
npm run dev
npm run build && npm start         # the production build, then serve it
npm run build && npm run preview   # Nuxt
```

The build of every app checks its types, so a prop that a package renamed fails there. Nuxt is the exception: a value of the wrong type fails, and a prop the component does not have passes, since Vue hands it on as an attribute.

## Astro: the core in plain scripts, and islands

Astro is a host for the bindings and has none of its own. Its app makes the glass of six pages with the core alone (`createGlass` and `createSwitch` in a page's `<script>`, on the markup in `packages/core/README.md`), and Components is one island of React (`client:load`). Late islands, linked from the home page, has two that hydrate later: one when the browser is idle (`client:idle`), one when it is scrolled into view (`client:visible`). Until then an island is the server's markup in the CSS material, and it takes no more than that: the glass is made when the island mounts, whenever that is.

The app has Astro's router on (`<ClientRouter />`), and the router is what it has code for. It changes the page by swapping the document: the body, what the head holds and the attributes of `<html>`. It unmounts nothing, except its islands, and a page's script runs once in the life of the window and not again on the next visit. So an app does three things:

- Glass made by a script is made on `astro:page-load` and let go (`destroy()`) on `astro:before-swap`: `onPage` in `astro/src/scripts/on-page.ts`, which every page of the core uses. Islands need none of it.
- The theme goes along: on `astro:before-swap` the layout copies `data-theme` to the new document's `<html>`, which the server rendered without one. The script in the head that reads `localStorage` does not run again, and on `astro:after-swap` it would find nothing where storage is blocked.
- What every page shares (the theme toggle) listens on the document, which stays.

A sweep and the router's page change do not fully go together. `navigate()` starts a view transition of its own, a page runs one at a time, and the router has no option to go without: the sweep's transition is skipped as the router's begins, the page cross-fades as on any other link, and the wave then crosses the new page instead of revealing it. `transition:animate="none"` changes the cross-fade to a cut and nothing else. The sweep's `change` waits for `astro:page-load` after `navigate()`, which is done a moment before it: the wave takes its picture of the new page then, and a page whose script has not run has nothing painted yet. The other apps' routers start no transition, and there the wave reveals the page.

## Security updates

Dependabot security updates cover the apps through their lockfiles. When a transitive dependency has no fixed version reachable through the app's own dependencies (Dependabot reports `security_update_not_possible`, as it did for minimatch and tar in #72), pin it with `overrides` in that app's `package.json`, run `npm install` there and rebuild. `exclude-paths` and `open-pull-requests-limit` in `dependabot.yml` only affect version updates, so they cannot switch the example apps off for security updates.

Overrides in use (minimatch and tar in `examples/nuxt/package.json`, css-select and css-what in `examples/astro/package.json`, parse5 in `examples/solidstart/package.json` and the root `package.json`; `package.json` cannot hold comments, so they are documented here):

| Package    | Override   | Advisories                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Parent that pins the old version                                                                                     | Remove when                                                                                                                                                            |
| ---------- | ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| minimatch  | `^11.0.10` | GHSA-c859-jr93-m5j4 (fixed in 11.0.8), GHSA-g3hv-75wg-m249 (fixed in 11.0.1), plus the newer `<= 11.0.9` advisory behind the 11.0.10 floor                                                                                                                                                                                                                                                                                                                                                                                                   | `readdir-glob@3.0.0` (`^10.2.2`), pulled in by `archiver@8.0.0` through `nitropack`                                  | `archiver` takes `readdir-glob@4` (already `^11.0.1`) or `readdir-glob` widens its range to 11, so `npm ls minimatch` shows no copy below 11.0.10 without the override |
| tar        | `^8.0.2`   | GHSA-25mm-r35j-6hgm, GHSA-343g-5v7x-x325, GHSA-3wwj-8j6r-q339, GHSA-4pf9-5fpx-xmr6, GHSA-5qxq-cgm8-6j7r, GHSA-6wwr-g865-f46r, GHSA-72fp-85cc-g945, GHSA-7c32-79xj-j3jp, GHSA-9239-v992-p74f, GHSA-98v3-7xjr-fg83, GHSA-9hmx-4f52-v64x, GHSA-ffhw-4r4q-5cwv, GHSA-gvrf-jx37-rjv5, GHSA-hqgx-p3r3-2cfg, GHSA-jmj2-9c5q-vw73, GHSA-mhqm-9wj8-w7r4, GHSA-mpg7-vg3p-wc3m, GHSA-p96f-8xj2-g85p, GHSA-qv2w-fc3h-pm27, GHSA-rgjp-p5j7-w36x, GHSA-wpwg-r92p-fjjh, GHSA-xm6h-2993-3ch9 (all fixed in 8.0.0 except GHSA-7c32-79xj-j3jp, fixed in 8.0.2) | `@mapbox/node-pre-gyp@2.0.3` (`^7.4.0`), pulled in by `@vercel/nft` through `nitropack`                              | `@mapbox/node-pre-gyp` accepts `tar@^8` and the lockfile resolves tar 8.0.2 or later without the override                                                              |
| parse5     | `^8.1.1`   | GHSA-wp8c-jm64-5g84 (fixed in 8.1.1, no fix in 7)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | `babel-plugin-jsx-dom-expressions@0.40.14` (`^7.1.2`), pulled in by `vite-plugin-solid` through `babel-preset-solid` | `babel-plugin-jsx-dom-expressions` takes parse5 8.1.1 or later, so the lockfile resolves it without the override                                                       |
| css-what   | `^8.1.0`   | GHSA-4x64-245j-54h4, GHSA-2xp8-p559-r942, GHSA-9j36-46c5-8qff (all in 8.0.0 and older)                                                                                                                                                                                                                                                                                                                                                                                                                                                       | `svgo@4.1.0` (`^7.0.0`), pulled in by `astro`                                                                        | `svgo` takes css-what 8.1.0 or later                                                                                                                                   |
| css-select | `^7.0.0`   | GHSA-42h4-gpjh-8xhf, GHSA-qx47-vpjg-465w, GHSA-f3vc-4w2g-4762, GHSA-5pwf-qwq7-cwxj, GHSA-pvqx-4ghw-x6gp, GHSA-67qx-9g9r-35qr, all of domutils 4.0.2 and older, which css-select 6 asks for and 7 does not                                                                                                                                                                                                                                                                                                                                    | `svgo@4.1.0` (`^6.0.0`), pulled in by `astro`                                                                        | `svgo` takes css-select 7                                                                                                                                              |

To check whether an override can go: delete it, run `npm install` and `npm audit` in its app, and keep the deletion if both stay clean. The other apps have no overrides.

## Smoke tests

`examples/smoke/smoke.spec.ts` is one spec, run against each app's production build in Chromium (`examples/playwright.config.ts`, one project per app). For every page it checks that the server markup has the glass element without a tier, that every glass reaches the `webgl2` tier with a canvas of its own, and that the console has no errors and no warnings. It then clicks through the links and checks that the window was never reloaded and that the canvases on the page are exactly those of the page you are on, none left from one you left. On the Components page it opens and shuts the dialog, the menu and the select, then leaves by a link with a toast and a popover open and checks that neither stays. `examples/smoke/astro.spec.ts` runs for Astro alone: its late islands, the theme across a swap, and the wave on the page the router brought in.

```sh
npx playwright install chromium   # once
npm run test:examples             # from the repository root, with every app built
EXAMPLE=next npm run test:examples   # one app
```

Every app has a theme toggle in the shared header (`turnTheme`): it turns the page into the other theme behind a wave, and keeps the theme in `localStorage` (`liquidglass-theme`); a script in the document head puts it back on `<html data-theme>` before first paint, so a reload shows no flash of the other theme. The Sweep page has a glass button that navigates to Card behind a wave (`useSweepNavigate` in Next, `sweepNavigate` in Nuxt, which waits for `page:finish`, and the core's `sweepPage` with a `change` that awaits the router: `goto` in SvelteKit, `navigateByUrl` and then `ApplicationRef.whenStable` in Angular, `navigate` and then `useIsRouting` turning false in SolidStart, `navigate` and then `astro:page-load` in Astro, where the wave crosses the new page and does not reveal it, see above). The smoke spec checks that the wave is on the page while the theme turns and the new theme is set, that the wave and its WebGL context are gone afterwards with the glass still drawn and no canvas left over, that reduced motion cross-fades with no wave, that the Sweep button changes the route as a client-side navigation, and that the theme stays across a reload (read on `<html>` before hydration), also with storage blocked.

CI runs one job per app (`examples` in `.github/workflows/ci.yml`). `tools/affected.ts` selects it when the core, the app's binding (React for Next, Vue for Nuxt, Svelte for SvelteKit, Angular for its own, Solid for SolidStart, React for Astro) or the app's own files change, and every app when the smoke spec or its config change. A test that passed only on its retry is listed in the job summary, and a pull request that changes the smoke spec runs it five times more, without retries.
