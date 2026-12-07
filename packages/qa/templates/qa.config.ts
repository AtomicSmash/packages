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
