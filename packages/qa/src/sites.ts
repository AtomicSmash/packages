import type {
	Environment,
	Journey,
	QaConfig,
	ResolvedSite,
	SiteConfig,
} from "./types.js";
import { overlaysFor } from "./overlays.js";

/** The main site's name: the environment's own URL from smash.config.ts. */
export const MAIN_SITE = "main";

/**
 * Where a site lives on an environment, or undefined when it doesn't exist there.
 */
function siteLocation(site: SiteConfig, env: Environment) {
	const url = typeof site === "string" ? site : site.url;
	return typeof url === "string" ? url : url[env];
}

/**
 * Work out the base URL, test data and overlays of every site on an environment: the main site,
 * plus the multisite sites in .qa/qa.config.ts that exist there. Paths resolve against the
 * environment's domain.
 */
export function resolveSites(
	env: Environment,
	baseURL: string,
	{
		sites = {},
		data,
		overlays = [],
	}: Pick<QaConfig, "sites" | "data" | "overlays">,
): Record<string, ResolvedSite> {
	if (MAIN_SITE in sites) {
		throw new Error(
			`"${MAIN_SITE}" is the environment's own site, so it can't be listed in .qa/qa.config.ts \`sites\`.`,
		);
	}
	const envData = data?.[env] ?? {};
	const subsites = Object.entries(sites).flatMap(([name, site]) => {
		const location = siteLocation(site, env);
		if (location === undefined) {
			return [];
		}
		if (!/^(\/|https?:\/\/)/.test(location)) {
			throw new Error(
				`Site "${name}" needs a path starting with / or a full http(s) URL, not "${location}".`,
			);
		}
		const siteData = typeof site === "string" ? {} : site.data?.[env];
		return [
			[
				name,
				{
					baseURL: new URL(location, baseURL).href,
					data: { ...envData, ...siteData },
					overlays: overlaysFor(overlays, name, env),
				},
			] as const,
		];
	});
	return Object.fromEntries([
		[
			MAIN_SITE,
			{
				baseURL,
				data: envData,
				overlays: overlaysFor(overlays, MAIN_SITE, env),
			},
		],
		...subsites,
	]);
}

/**
 * Every site name a project declares, including the main site.
 */
export const siteNames = ({ sites = {} }: Pick<QaConfig, "sites">) => [
	MAIN_SITE,
	...Object.keys(sites),
];

/**
 * The site journeys without `sites` run on.
 */
export const defaultSite = ({ defaultSite }: Pick<QaConfig, "defaultSite">) =>
	defaultSite ?? MAIN_SITE;

/**
 * The sites a journey runs on out of those available. Journeys without `sites` run on the default site.
 */
export function journeySites(
	{ sites }: Pick<Journey, "sites">,
	available: string[],
	defaultSiteName = MAIN_SITE,
): string[] {
	const wanted = sites === "all" ? available : (sites ?? [defaultSiteName]);
	return wanted.filter((site) => available.includes(site));
}

/**
 * Throw when .qa/qa.config.ts `defaultSite`, or a journey's `sites`, names a site that isn't declared.
 */
export function assertKnownSites(
	journeys: Journey[],
	qaConfig: Pick<QaConfig, "sites" | "defaultSite">,
) {
	const known = siteNames(qaConfig);
	const defaultSiteName = defaultSite(qaConfig);
	const problems = [
		...(known.includes(defaultSiteName)
			? []
			: [`\`defaultSite\` is the unknown site "${defaultSiteName}"`]),
		...journeys.flatMap(({ name, sites }) =>
			sites === "all"
				? []
				: (sites ?? [])
						.filter((site) => !known.includes(site))
						.map((site) => `"${name}" runs on unknown site "${site}"`),
		),
	];
	if (problems.length) {
		throw new Error(
			`${problems.join("; ")}. Sites are listed in .qa/qa.config.ts \`sites\`: ${known.join(", ")}.`,
		);
	}
}

/**
 * Throw when the default site doesn't exist on an environment, since every journey without `sites`
 * would otherwise silently not run there.
 */
export function assertDefaultSiteExists(
	sites: Record<string, ResolvedSite>,
	defaultSiteName: string,
	env: Environment,
) {
	if (!(defaultSiteName in sites)) {
		throw new Error(
			`The default site "${defaultSiteName}" has no URL for ${env}. Add one to its \`url\` in .qa/qa.config.ts, or change \`defaultSite\`.`,
		);
	}
}

/**
 * Keep only the sites asked for, failing on names that don't exist on this environment.
 */
export function pickSites(
	sites: Record<string, ResolvedSite>,
	wanted: string[],
	env: Environment,
): Record<string, ResolvedSite> {
	const missing = wanted.filter((name) => !(name in sites));
	if (missing.length) {
		throw new Error(
			`No site named "${missing.join('", "')}" on ${env}. Sites on ${env}: ${Object.keys(sites).join(", ")}.`,
		);
	}
	return wanted.length
		? Object.fromEntries(
				Object.entries(sites).filter(([name]) => wanted.includes(name)),
			)
		: sites;
}
