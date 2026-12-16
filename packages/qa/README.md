# @atomicsmash/qa

Declarative user-journey QA tests on top of Playwright. Environments come from `smash.config.ts`, and every run writes a report the `/as-qa` Claude skills use to fix tests or report real bugs.

## Setup

Needs Node 22.18 or later. Run from the site root (the folder with `smash.config.ts`):

```sh
npm install --save-dev @atomicsmash/qa
npx smash-qa init
npx smash-qa run --env local
```

Playwright comes with the package, so the site doesn't need it as a dependency. `run` and `inspect` download the browsers they need the first time (Chromium, plus Firefox and WebKit for `--browsers all`). On Linux CI you may also need to run `npx playwright install-deps` once for the system libraries.

`init` creates `.qa/qa.config.ts`, a homepage journey in `.qa/journeys/`, `.qa/memory.md`, and git-ignores `.qa/run/`, where runs write their output.

### Claude skills

Install the `as-qa` plugin from the [Atomic Smash marketplace](https://github.com/AtomicSmash/atomic-smash-claude-marketplace) by running these in Claude Code:

```
/plugin marketplace add AtomicSmash/atomic-smash-claude-marketplace
/plugin install as-qa@atomic-smash
```

This adds `/as-qa:setup` (sets up QA on a site, including multisite sites, and can stand in for `init` above), `/as-qa:write-journey` (writes a journey from a description) and `/as-qa:run-journeys` (runs journeys, heals drifted tests and reports real bugs). Run `/plugin` to check it's installed and enabled.

The skills' source lives in the marketplace repo. `packages/qa/skills` is a symlink to it, so you can edit them alongside the package. For it to resolve, clone the marketplace next to this repo:

```sh
# From the folder that contains this repo
git clone git@github.com:AtomicSmash/atomic-smash-claude-marketplace.git
```

If the link is missing, recreate it from `packages/qa`:

```sh
ln -s ../../../atomic-smash-claude-marketplace/plugins/as-qa/skills skills
```

### Before release

To try unreleased changes, install packed tarballs instead. Don't use `npm link` or `file:`, as Playwright then loads twice and fails.

```sh
# In this repo
npm run build
npm pack -w @atomicsmash/smash-config -w @atomicsmash/qa --pack-destination ~/smash-qa-packs

# In the site
npm install --no-save ~/smash-qa-packs/*.tgz
npx smash-qa init
```

`--no-save` leaves `package.json` untouched, so a plain `npm install` removes the packages again. After changing the package, repeat both steps.

## Writing journeys

One file per area of the site, default-exporting a journey or an array of them:

```ts
// .qa/journeys/account.journey.ts
import {
	button,
	click,
	expect,
	field,
	fill,
	heading,
	journey,
	visit,
} from "@atomicsmash/qa";

export default [
	journey({
		name: "Search finds products",
		steps: [
			visit("/"),
			fill(field("Search"), "shirt"),
			click(button("Search")),
			expect.url("/?s=shirt*"),
		],
	}),
	journey({
		name: "Customer sees their account",
		as: "customer",
		steps: [visit("/my-account/"), expect.visible(heading("My account"))],
	}),
];
```

Then add it to `.qa/qa.config.ts`. Only listed journeys run:

```ts
import { defineQaConfig } from "@atomicsmash/qa";
import account from "./journeys/account.journey.ts";
import homepage from "./journeys/homepage.journey.ts";

export default defineQaConfig({
	journeys: [homepage, account],
});
```

Journey names must be unique. Imports between QA files need the `.ts` extension.

### Building blocks

- **Targets:** `button`, `link`, `heading`, `field` (by label), `text`, `role`, `testId`, `css`. Prefer role and label targets.
- **Actions:** `visit`, `click`, `fill`, `select`, `check`, `press`, `waitFor`, `a11y`.
- **Assertions:** `expect.text`, `expect.visible`, `expect.url` (trailing `*` matches any suffix), `expect.title`, `expect.noConsoleErrors`.
- **Values:** `env("NAME")` reads from the environment or `.env`. `data("key")` reads per-environment data from `qa.config.ts`'s `data` option.
- **Options:** `envs: ["local", "staging"]` limits where a journey runs. `mutates: true` marks journeys that change data. `as: "<role>"` runs logged in. `sites: ["shop"]` or `sites: "all"` runs on multisite sites. `keepOverlays: ["cookies"]` (or `true`) leaves overlays open.

### Assertions and Playwright

`expect` here is not Playwright's `expect`. The five assertions above are the only ones, and there is no step that hands you the `page` to write raw Playwright code. Steps are plain data so that reports can point at the failing line and `/as-qa:run-journeys` can heal a target without changing what the step checks.

Under the hood each assertion runs a Playwright web-first assertion, so it waits and retries until the timeout:

| Step                       | Runs                                                     |
| -------------------------- | -------------------------------------------------------- |
| `expect.text(t)`           | `expect(page.getByText(t).first()).toBeVisible()`        |
| `expect.visible(target)`   | `expect(locator).toBeVisible()`                          |
| `expect.url(path)`         | `expect.poll(...)` on the URL path, relative to the site |
| `expect.title(t)`          | `expect(page).toHaveTitle(/t/)` (contains, not exact)    |
| `expect.noConsoleErrors()` | No console errors or uncaught exceptions so far          |

Not available yet, among others: negation (`not.toBeVisible`, `toBeHidden`), `toHaveCount`, `toHaveValue`, `toBeChecked`, `toBeEnabled`/`toBeDisabled`, `toHaveAttribute`, `toHaveText` on a specific element, and screenshot comparison. `expect.text` checks the whole page, so to check text inside one element, target the element itself, e.g. `expect.visible(role("alert", "Coupon applied"))`.

### Overlays

Cookie banners, newsletter popups and other modals can cover the page at any point. List them once in `.qa/qa.config.ts` and every journey dismisses them whenever they show up, before any step or assertion they would get in the way of. Don't add "accept cookies" steps to journeys.

```ts
import {
	button,
	cookieYes,
	defineQaConfig,
	overlay,
	role,
} from "@atomicsmash/qa";

export default defineQaConfig({
	journeys: [homepage, checkout],
	overlays: [
		cookieYes(),
		overlay({
			name: "newsletter",
			detect: role("dialog", "Join our newsletter"),
			dismiss: button("Close"),
			// Optional: only on these sites and environments.
			sites: ["shop"],
			envs: ["staging"],
		}),
	],
});
```

`detect` is the overlay while it's showing. `dismiss` is a target to click, looked up inside the overlay, or `{ press: "Escape" }`. Find both with `smash-qa inspect / --keep-overlays`, which leaves the overlays open; without the flag, `inspect` dismisses them first and says which it dismissed.

Presets for common consent plugins accept all cookies:

| Preset        | Name        | For                                                                                 |
| ------------- | ----------- | ----------------------------------------------------------------------------------- |
| `cookieYes()` | `cookieyes` | CookieYes (`cookie-law-info` v3+; not its legacy v1/v2 bar)                         |
| `complianz()` | `complianz` | Complianz (`complianz-gdpr`)                                                        |
| `cookiebot()` | `cookiebot` | Cookiebot. It only shows on domains registered for the site's ID, often not `.test` |
| `borlabs()`   | `borlabs`   | Borlabs Cookie v3 (v2 selectors are unverified)                                     |
| `oneTrust()`  | `onetrust`  | OneTrust                                                                            |

Their selectors were checked against the plugins' shipped code in December 2026.

Each takes the same options as `overlay()` to override its defaults, e.g. `cookieYes({ dismiss: css('[data-cky-tag="reject-button"]') })` to reject instead, or `complianz({ sites: ["shop"] })`.

A journey that tests an overlay itself, such as rejecting cookies, keeps it open with `keepOverlays: ["cookieyes"]`, or `keepOverlays: true` for all of them.

Each result in the report lists the `overlaysDismissed` during the journey. A click blocked by something that isn't a listed overlay fails as `blocked-by-overlay`: add that modal to `overlays` instead of changing the step.

### Logged-in journeys

`as: "customer"` logs in with WP-CLI, so no credentials are needed. It creates (or reuses) a `smash-qa-customer` user and loads a 2-hour session cookie before the first step. On staging, WP-CLI runs over SSH using `staging.ssh` from `smash.config.ts`. If the role doesn't exist, the run stops with a setup error.

### Multisite

List the network's sites in `.qa/qa.config.ts`. The main site is always there as `main`.

```ts
export default defineQaConfig({
	journeys: [homepage, trade],
	// Optional: where journeys without `sites` run. Defaults to main.
	defaultSite: "shop",
	sites: {
		// Subdirectory site: a path on each environment's domain.
		shop: "/shop/",
		// Subdomain or mapped-domain site: a full URL per environment.
		trade: {
			url: {
				local: "https://trade.example.test",
				staging: "https://trade.staging.example.com",
			},
			data: { local: { product: "/product/trade-qa-product/" } },
		},
	},
});
```

Journeys without `sites` run on `defaultSite`. Running each journey on one site is usually enough. Set `sites: ["trade"]` for journeys about a particular site, and `sites: "all"` only for things every site must do, such as the homepage loading. `run` stops with a setup error if `defaultSite` has no URL on the environment, unless `--site` picks the sites. Paths in `visit()` and `expect.url()` are relative to the site, so `visit("/cart/")` opens `/shop/cart/` on `shop`.

A site's `data` is merged over the environment's `data`. If a site has no URL for an environment, its journeys are skipped there. Logged-in journeys log in on each site, and the `smash-qa-<role>` user is added to that site with the role if needed.

## Commands

| Command                                                                                        | What it does                                                     |
| ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| `smash-qa init`                                                                                | Scaffold `.qa/` without overwriting anything.                    |
| `smash-qa run [filters..] --env local\|staging [--site <a,b>] [--browsers all]`                | Run journeys (optionally filtered by name, file or site).        |
| `smash-qa inspect <path> --env local\|staging [--site <name>] [--as <role>] [--keep-overlays]` | Print a page's accessibility tree, to find real roles and names. |
| `smash-qa list`                                                                                | List configured journeys.                                        |

Add `--json` to any command for machine-readable output. `run` exits `0` if all passed, `1` if any failed, `2` on a setup or config error.

Environments: `local` uses `local.url` (default `https://{projectName}.test`); `staging` uses `staging.url` and `staging.httpAuth`.

## The report

Each run writes `.qa/run/results/<run>/report.json` and `.qa/run/latest-report.json`.

`journeys` has one result per journey, site and browser. `issues` groups failed results into distinct problems: the same journey failing at the same step in the same way. Each issue lists the `sites` it failed on, the sites it passed on (`passedOn`), the browsers, and the indexes of its results, so a problem on five sites is triaged once. The printed summary shows one line per issue.

For each failed result it records:

- the `site` it ran on (`main` for the main site)
- the failing step and its `file:line`
- a `failureClass`: `locator-not-found`, `locator-ambiguous`, `blocked-by-overlay`, `assertion-mismatch`, `navigation`, `http-error`, `config`, `timeout` or `unknown`
- `bugSignals`: 5xx responses, PHP/WordPress errors, console errors, or a missing element with nothing similar on the page
- `diagnostics`: URL, title, console errors, failed requests, aria snapshot, and `candidates` (likely replacements for a missing target, e.g. `button("Add to cart")`)
- screenshot and trace paths
