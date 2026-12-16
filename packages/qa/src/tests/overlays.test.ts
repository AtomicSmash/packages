import type { Journey, Overlay } from "../types";
import { describe, expect, test } from "vitest";
import { button, css } from "../journey";
import {
	activeOverlays,
	assertKnownOverlays,
	overlay,
	overlaysFor,
} from "../overlays";
import { borlabs, complianz, cookiebot, cookieYes, oneTrust } from "../presets";

const cookies = overlay({
	name: "cookies",
	detect: css("#banner"),
	dismiss: button("Accept"),
});
const newsletter = overlay({
	name: "newsletter",
	detect: css("#newsletter"),
	dismiss: { press: "Escape" },
	sites: ["shop"],
	envs: ["staging"],
});
const overlays = [cookies, newsletter];

/**
 * Build a minimal journey for validation tests.
 */
const journey = (keepOverlays?: Journey["keepOverlays"]): Journey => ({
	name: "Checkout",
	steps: [],
	keepOverlays,
});

const names = (list: Overlay[]) => list.map(({ name }) => name);

test("overlaysFor() keeps overlays without limits and those matching the site and environment", () => {
	expect(names(overlaysFor(overlays, "shop", "staging"))).toEqual([
		"cookies",
		"newsletter",
	]);
	expect(names(overlaysFor(overlays, "shop", "local"))).toEqual(["cookies"]);
	expect(names(overlaysFor(overlays, "main", "staging"))).toEqual(["cookies"]);
});

test("activeOverlays() leaves out the overlays a journey keeps", () => {
	expect(names(activeOverlays(overlays, journey()))).toEqual([
		"cookies",
		"newsletter",
	]);
	expect(names(activeOverlays(overlays, journey(["cookies"])))).toEqual([
		"newsletter",
	]);
	expect(activeOverlays(overlays, journey(true))).toEqual([]);
});

describe("assertKnownOverlays()", () => {
	test("accepts known names and sites", () => {
		expect(() => {
			assertKnownOverlays([journey(["cookies"]), journey(true)], overlays, [
				"main",
				"shop",
			]);
		}).not.toThrow();
	});

	test("lists every problem at once", () => {
		expect(() => {
			assertKnownOverlays(
				[journey(["popup"])],
				[...overlays, { ...cookies, sites: ["trade"] }],
				["main", "shop"],
			);
		}).toThrow(
			'two overlays are named "cookies"; overlay "cookies" is on unknown site "trade"; "Checkout" keeps unknown overlay "popup". Overlays are listed in .qa/qa.config.ts `overlays`: cookies, newsletter, cookies.',
		);
	});
});

test("presets are overlays whose defaults can be overridden", () => {
	expect(cookieYes()).toEqual({
		name: "cookieyes",
		detect: css(".cky-consent-container"),
		dismiss: css('[data-cky-tag="accept-button"]'),
	});
	expect(
		cookieYes({
			dismiss: css('[data-cky-tag="reject-button"]'),
			sites: ["shop"],
		}),
	).toMatchObject({
		name: "cookieyes",
		dismiss: css('[data-cky-tag="reject-button"]'),
		sites: ["shop"],
	});
	expect(
		[complianz, cookiebot, borlabs, oneTrust].map((preset) => preset().name),
	).toEqual(["complianz", "cookiebot", "borlabs", "onetrust"]);
});
