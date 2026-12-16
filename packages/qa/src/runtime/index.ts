import type {
	Journey,
	JourneyExport,
	LocatedStep,
	ResolvedSite,
	RunContext,
} from "../types.js";
import type { PageEvidence } from "./evidence.js";
import type { StepContext } from "./execute.js";
import type { Page, TestInfo } from "@playwright/test";
import { activeOverlays } from "../overlays.js";
import { flattenJourneys, journeyFile } from "../project.js";
import {
	FAILURE_ATTACHMENT,
	JOURNEY_ANNOTATION,
	OVERLAYS_ATTACHMENT,
} from "../report.js";
import { journeySites } from "../sites.js";
import { readRunContext } from "./context.js";
import { describeStep } from "./describe.js";
import { describeFailure, trackPage } from "./evidence.js";
import { executeStep } from "./execute.js";
import { installOverlays } from "./overlays.js";
import { test } from "@playwright/test";

/**
 * Run one journey step as a reported test step, attaching failure evidence if it fails.
 */
async function runStep(
	page: Page,
	[index, step]: [number, LocatedStep],
	stepContext: StepContext,
	evidence: PageEvidence,
	testInfo: TestInfo,
): Promise<void> {
	await test.step(
		describeStep(step),
		async () => {
			try {
				await executeStep(page, step, stepContext);
			} catch (error) {
				const failure = await describeFailure(
					page,
					step,
					index,
					error,
					evidence,
				);
				await testInfo.attach(FAILURE_ATTACHMENT, {
					body: JSON.stringify(failure),
					contentType: "application/json",
				});
				throw error;
			}
		},
		{ location: step.location },
	);
}

/**
 * Register a journey on one site as a Playwright test, dismissing the site's overlays whenever
 * they show up and running each step as a reported test step.
 */
function registerJourneyOnSite(
	journey: Journey,
	file: string,
	[site, { baseURL, data, overlays }]: [string, ResolvedSite],
	context: RunContext,
): void {
	test(
		journey.name,
		{
			tag: journey.tags?.map((tag) => (tag.startsWith("@") ? tag : `@${tag}`)),
			annotation: {
				type: JOURNEY_ANNOTATION,
				description: JSON.stringify({
					file,
					mutates: journey.mutates ?? false,
					tags: journey.tags ?? [],
					as: journey.as,
					site,
				}),
			},
		},
		async ({ page }, testInfo) => {
			test.skip(
				journey.envs !== undefined && !journey.envs.includes(context.env),
				`Journey is not enabled for ${context.env}`,
			);
			if (journey.as) {
				await page
					.context()
					.addCookies(context.sessions[site]?.[journey.as] ?? []);
			}
			const evidence = trackPage(page);
			const dismissed = new Set<string>();
			await installOverlays(page, activeOverlays(overlays, journey), (name) =>
				dismissed.add(name),
			);
			const stepContext = {
				baseURL,
				data,
				consoleErrors: evidence.consoleErrors,
			};
			try {
				for (const entry of journey.steps.entries()) {
					await runStep(page, entry, stepContext, evidence, testInfo);
				}
			} finally {
				if (dismissed.size) {
					await testInfo.attach(OVERLAYS_ATTACHMENT, {
						body: JSON.stringify([...dismissed]),
						contentType: "application/json",
					});
				}
			}
		},
	);
}

/**
 * Register a journey once for each site it runs on. Sites other than the default one are grouped
 * under their name, so the same journey can run on several sites without a title clash.
 */
function registerJourney(journey: Journey, file: string): void {
	const context = readRunContext();
	const sites = journeySites(
		journey,
		Object.keys(context.sites),
		context.defaultSite,
	);
	Object.entries(context.sites)
		.filter(([name]) => sites.includes(name))
		.forEach((site) => {
			const [name] = site;
			const register = () => {
				registerJourneyOnSite(journey, file, site, context);
			};
			if (name === context.defaultSite) {
				register();
			} else {
				test.describe(name, register);
			}
		});
}

/**
 * Register the named journeys from a source module as Playwright tests.
 * Called from the specs that `smash-qa run` generates; not intended for use in journey files.
 */
export function registerJourneys(
	journeys: JourneyExport[],
	sourceFile: string,
	names: string[],
): void {
	flattenJourneys(journeys)
		.filter(({ name }) => names.includes(name))
		.forEach((journey) => {
			registerJourney(journey, journeyFile(journey, sourceFile));
		});
}
