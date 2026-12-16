import type { Environment } from "../types.js";
import type { ArgumentsCamelCase, Argv } from "yargs";
import { getSmashConfig } from "@atomicsmash/smash-config";
import { ENVIRONMENTS, resolveEnvironment } from "../environment.js";
import { ensureBrowsers } from "../playwright.js";
import { loadQaConfig } from "../project.js";
import { findServerErrorMarkers } from "../runtime/classify.js";
import { dismissShownOverlays } from "../runtime/overlays.js";
import { siteURL } from "../runtime/values.js";
import { createSessions } from "../session.js";
import { defaultSite, pickSites, resolveSites } from "../sites.js";

type InspectArguments = {
	path: string;
	env: Environment;
	site?: string;
	as?: string;
	keepOverlays: boolean;
	json: boolean;
};

export const command = "inspect <path>";
export const describe =
	"Print a page's accessibility tree so journeys can target real roles and names.";

/**
 * Define the inspect command's arguments.
 */
export function builder(yargs: Argv) {
	return yargs
		.positional("path", {
			type: "string",
			demandOption: true,
			describe: "Path relative to the site's base URL, e.g. /checkout",
		})
		.option("env", {
			alias: "e",
			choices: ENVIRONMENTS,
			default: "local",
			describe: "Environment from smash.config.ts to inspect",
		})
		.option("site", {
			alias: "s",
			type: "string",
			describe:
				"Multisite site from .qa/qa.config.ts `sites` to inspect (main is the main site). Defaults to `defaultSite`",
		})
		.option("as", {
			type: "string",
			describe:
				"WordPress role to view the page as, logged in as the smash-qa-<role> user",
		})
		.option("keep-overlays", {
			type: "boolean",
			default: false,
			describe:
				"Leave the overlays in .qa/qa.config.ts open, to find targets for a new or broken overlay",
		})
		.option("json", {
			type: "boolean",
			default: false,
			describe: "Print the result as JSON",
		});
}

/**
 * Open a page in Chromium, logged in as a role if asked, dismiss the site's overlays unless asked
 * not to, and gather its status, title and aria snapshot.
 */
async function inspectPage(args: InspectArguments) {
	const { chromium } = await import("@playwright/test");
	const [smashConfig, qaConfig] = await Promise.all([
		getSmashConfig(2),
		loadQaConfig(),
	]);
	const environment = resolveEnvironment(args.env, smashConfig);
	const site = args.site ?? defaultSite(qaConfig);
	const sites = pickSites(
		resolveSites(args.env, environment.baseURL, qaConfig),
		[site],
		args.env,
	);
	const { baseURL = environment.baseURL, overlays = [] } = sites[site] ?? {};
	const sessions = args.as
		? await createSessions(
				args.env,
				[{ site, baseURL, role: args.as }],
				smashConfig,
			)
		: {};
	await ensureBrowsers("chromium");
	const browser = await chromium.launch();
	try {
		const page = await browser.newPage({
			httpCredentials: environment.httpCredentials,
			ignoreHTTPSErrors: args.env === "local",
		});
		await page.context().addCookies(Object.values(sessions[site] ?? {}).flat());
		const consoleErrors: string[] = [];
		page.on("console", (message) => {
			if (message.type() === "error") consoleErrors.push(message.text());
		});
		const response = await page.goto(siteURL(baseURL, args.path));
		const overlaysDismissed = args.keepOverlays
			? []
			: await dismissShownOverlays(page, overlays);
		return {
			url: page.url(),
			status: response?.status(),
			overlaysDismissed,
			title: await page.title(),
			consoleErrors,
			serverErrorMarkers: findServerErrorMarkers(await page.content()),
			ariaSnapshot: await page.locator("body").ariaSnapshot(),
		};
	} finally {
		await browser.close();
	}
}

/**
 * Print a page's status, title and aria snapshot, as text or JSON.
 */
export async function handler(args: ArgumentsCamelCase<InspectArguments>) {
	try {
		const result = await inspectPage(args);
		if (args.json) {
			console.log(JSON.stringify(result, null, "\t"));
			return;
		}
		console.log(
			[
				`URL: ${result.url}`,
				`Status: ${String(result.status)}`,
				`Title: ${result.title}`,
				...(result.overlaysDismissed.length
					? [`Overlays dismissed: ${result.overlaysDismissed.join(", ")}`]
					: []),
				...result.serverErrorMarkers.map((marker) => `Server error: ${marker}`),
				...result.consoleErrors.map((error) => `Console error: ${error}`),
				"",
				result.ariaSnapshot,
			].join("\n"),
		);
	} catch (error) {
		console.error(error instanceof Error ? error.message : error);
		process.exitCode = 2;
	}
}
