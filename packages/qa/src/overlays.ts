import type { Environment, Journey, Overlay } from "./types.js";

/**
 * Define a modal journeys dismiss whenever it shows up, such as a cookie banner or newsletter
 * popup. List it in .qa/qa.config.ts `overlays`.
 */
export const overlay = (definition: Overlay): Overlay => definition;

/**
 * The overlays that can show up on a site on an environment.
 */
export const overlaysFor = (
	overlays: Overlay[],
	site: string,
	env: Environment,
): Overlay[] =>
	overlays.filter(
		({ sites, envs }) =>
			(!sites || sites.includes(site)) && (!envs || envs.includes(env)),
	);

/**
 * The overlays a journey dismisses: all of them, minus those it keeps.
 */
export const activeOverlays = (
	overlays: Overlay[],
	{ keepOverlays }: Pick<Journey, "keepOverlays">,
): Overlay[] =>
	keepOverlays === true
		? []
		: overlays.filter(({ name }) => !keepOverlays?.includes(name));

/**
 * Throw when overlay names repeat, an overlay names an unknown site, or a journey keeps an
 * overlay that isn't declared.
 */
export function assertKnownOverlays(
	journeys: Journey[],
	overlays: Overlay[],
	knownSites: string[],
) {
	const names = overlays.map(({ name }) => name);
	const problems = [
		...names
			.filter((name, index) => names.indexOf(name) !== index)
			.map((name) => `two overlays are named "${name}"`),
		...overlays.flatMap(({ name, sites = [] }) =>
			sites
				.filter((site) => !knownSites.includes(site))
				.map((site) => `overlay "${name}" is on unknown site "${site}"`),
		),
		...journeys.flatMap(({ name, keepOverlays }) =>
			keepOverlays === true
				? []
				: (keepOverlays ?? [])
						.filter((kept) => !names.includes(kept))
						.map((kept) => `"${name}" keeps unknown overlay "${kept}"`),
		),
	];
	if (problems.length) {
		throw new Error(
			`${problems.join("; ")}. Overlays are listed in .qa/qa.config.ts \`overlays\`${names.length ? `: ${names.join(", ")}` : ""}.`,
		);
	}
}
