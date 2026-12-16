/** Environments a journey can run against, as defined in smash.config.ts. */
export type Environment = "local" | "staging";

/** ARIA roles most often targeted by journeys. Any valid ARIA role string is accepted. */
export type AriaRole =
	| "button"
	| "link"
	| "heading"
	| "textbox"
	| "checkbox"
	| "radio"
	| "combobox"
	| "listbox"
	| "option"
	| "searchbox"
	| "spinbutton"
	| "tab"
	| "menuitem"
	| "dialog"
	| "navigation"
	| "img"
	| (string & {});

/** How a step finds an element. Healing edits these, never the intent of the step. */
export type Target =
	| { by: "role"; role: AriaRole; name?: string; exact?: boolean }
	| { by: "label"; label: string; exact?: boolean }
	| { by: "text"; text: string; exact?: boolean }
	| { by: "testId"; testId: string }
	| { by: "css"; selector: string };

/** A value read from the environment (e.g. `.env`) at run time. */
export type EnvValue = { env: string };

/** A value read from the per-environment `data` in .qa/qa.config.ts. */
export type DataValue = { data: string };

/** A literal string or a reference resolved at run time. */
export type Value = string | EnvValue | DataValue;

/** Where a step was declared, so reports can point at the exact line to heal. */
export type SourceLocation = { file: string; line: number; column: number };

/** A single journey step. Steps are plain data so they can be diffed, reported and healed. */
export type Step =
	| { action: "visit"; path: Value }
	| { action: "click"; target: Target }
	| { action: "fill"; target: Target; value: Value }
	| { action: "select"; target: Target; option: Value }
	| { action: "check"; target: Target; checked: boolean }
	| { action: "press"; key: string; target?: Target }
	| { action: "waitFor"; target: Target }
	| { action: "expectText"; text: Value }
	| { action: "expectVisible"; target: Target }
	| { action: "expectUrl"; path: Value }
	| { action: "expectTitle"; title: Value }
	| { action: "expectNoConsoleErrors" }
	| { action: "a11y" };

/** A step together with where it was declared. */
export type LocatedStep = Step & { location?: SourceLocation };

/** How an overlay is dismissed: click an element in it, or press a key such as Escape. */
export type OverlayDismissal = Target | { press: string };

/**
 * A modal that can cover the page at any point, such as a cookie banner or newsletter popup.
 * Journeys dismiss it automatically whenever it shows up.
 */
export type Overlay = {
	/** Identifies the overlay in reports and in a journey's `keepOverlays`. */
	name: string;
	/** The overlay itself, while it is showing. */
	detect: Target;
	dismiss: OverlayDismissal;
	/** Multisite sites it appears on. Defaults to every site. */
	sites?: string[];
	/** Environments it appears on. Defaults to every environment. */
	envs?: Environment[];
};

/** A user journey: the unit that `smash-qa run` executes and the skill heals. */
export type Journey = {
	name: string;
	/** Environments to run on. Defaults to every environment. */
	envs?: Environment[];
	/** Whether the journey creates or changes data (orders, form entries, accounts). */
	mutates?: boolean;
	tags?: string[];
	/** A WordPress role to run as, logged in as the `smash-qa-<role>` user. Logged out when omitted. */
	as?: string;
	/**
	 * Multisite sites to run on, by their name in .qa/qa.config.ts `sites`, or `"all"`.
	 * Defaults to .qa/qa.config.ts `defaultSite`.
	 */
	sites?: string[] | "all";
	/**
	 * Overlays from .qa/qa.config.ts to leave alone, by name, or `true` for all of them. For
	 * journeys that test an overlay itself, such as rejecting cookies.
	 */
	keepOverlays?: true | string[];
	steps: LocatedStep[];
	/** Where the journey was defined; set by `journey()`. */
	location?: SourceLocation;
};

/** What a journey file default-exports: one journey, or several related ones. */
export type JourneyExport = Journey | Journey[];

/** Named test data per environment, referenced in journeys with `data("key")`. */
export type EnvironmentData = Partial<
	Record<Environment, Record<string, string>>
>;

/**
 * A multisite site: a path on the environment's domain (subdirectory sites, e.g. `/shop/`) or a
 * full URL (subdomain or mapped-domain sites), either the same everywhere or per environment.
 */
export type SiteConfig =
	| string
	| {
			/** Leave an environment out when the site doesn't exist there; its journeys are skipped. */
			url: string | Partial<Record<Environment, string>>;
			/** Test data for this site, merged over the environment's `data`. */
			data?: EnvironmentData;
	  };

/** Per-project QA settings in .qa/qa.config.ts. */
export type QaConfig = {
	/** The journeys to run, usually one import per journey file. Comment one out to skip it. */
	journeys?: JourneyExport[];
	/** Named test data per environment, referenced in journeys with `data("key")`. */
	data?: EnvironmentData;
	/** Multisite sites journeys can run on, by name. The main site is always available as `main`. */
	sites?: Record<string, SiteConfig>;
	/** The site journeys without `sites` run on: `main` (the default) or a name from `sites`. */
	defaultSite?: string;
	/** Modals journeys dismiss whenever they show up, such as cookie banners and newsletter popups. */
	overlays?: Overlay[];
	/** Per-journey timeout in milliseconds. */
	timeout?: number;
};

/** A login cookie minted for a journey's `as` role, in Playwright's cookie shape. */
export type SessionCookie = {
	name: string;
	value: string;
	domain: string;
	path: string;
	expires: number;
	httpOnly: boolean;
	secure: boolean;
	sameSite: "Lax";
};

/** A site as it exists on the environment being run. */
export type ResolvedSite = {
	baseURL: string;
	data: Record<string, string>;
	/** The overlays that can show up on this site on this environment. */
	overlays: Overlay[];
};

/** Context handed from the CLI to the Playwright process for a single run. */
export type RunContext = {
	env: Environment;
	/** The environment's URL from smash.config.ts, which is also the main site's. */
	baseURL: string;
	httpCredentials?: { username: string; password: string };
	/** The sites this run covers, by name. */
	sites: Record<string, ResolvedSite>;
	/** The site journeys without `sites` run on. */
	defaultSite: string;
	/** Login cookies per site, then per role, for journeys with `as`. */
	sessions: Record<string, Record<string, SessionCookie[]>>;
	browsers: "chromium" | "all";
	timeout: number;
	qaDir: string;
	resultsDir: string;
	reportFile: string;
};
