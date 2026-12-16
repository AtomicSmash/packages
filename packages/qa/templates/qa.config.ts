import { defineQaConfig } from "@atomicsmash/qa";
import homepage from "./journeys/homepage.journey.ts";

export default defineQaConfig({
	/**
	 * The journeys `smash-qa run` runs. Comment a line out to skip that file's journeys.
	 */
	journeys: [homepage],

	/**
	 * Per-environment test data, referenced in journeys with data("key").
	 * Purchase journeys must point at test products, never real stock.
	 */
	data: {
		local: {
			// product: "/product/qa-test-product/",
		},
		staging: {
			// product: "/product/qa-test-product/",
		},
	},

	/**
	 * Modals journeys dismiss whenever they show up, such as cookie banners and newsletter popups.
	 * Use a preset for a known consent plugin, or overlay() for anything else, and import them
	 * from "@atomicsmash/qa". Find targets with `npx smash-qa inspect / --keep-overlays`.
	 */
	overlays: [
		// cookieYes(),
		// overlay({ name: "newsletter", detect: role("dialog", "Join our newsletter"), dismiss: button("Close") }),
	],

	/**
	 * Multisite only: the network's other sites, as a path (subdirectory sites) or a URL per
	 * environment. Journeys opt in with sites: ["shop"] or sites: "all"; the rest run on
	 * defaultSite (main unless set).
	 */
	// defaultSite: "shop",
	// sites: {
	// 	shop: "/shop/",
	// 	trade: { url: { local: "https://trade.example.test", staging: "https://trade.staging.example.com" } },
	// },
});
