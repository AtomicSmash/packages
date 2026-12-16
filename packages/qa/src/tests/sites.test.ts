import { describe, expect, test } from "vitest";
import { button, css, role } from "../journey";
import { overlay } from "../overlays";
import {
	assertDefaultSiteExists,
	assertKnownSites,
	defaultSite,
	journeySites,
	pickSites,
	resolveSites,
	siteNames,
} from "../sites";

const qaConfig = {
	data: { local: { product: "/product/main/", coupon: "QA" } },
	sites: {
		shop: "/shop/",
		trade: {
			url: {
				local: "https://trade.site.test",
				staging: "https://trade.staging.example.com",
			},
			data: { local: { product: "/product/trade/" } },
		},
		archive: { url: { local: "/archive/" } },
	},
};

describe("resolveSites()", () => {
	test("adds the main site and resolves paths and URLs, merging site data over the environment's", () => {
		expect(resolveSites("local", "https://site.test", qaConfig)).toEqual({
			main: {
				baseURL: "https://site.test",
				data: { product: "/product/main/", coupon: "QA" },
				overlays: [],
			},
			shop: {
				baseURL: "https://site.test/shop/",
				data: { product: "/product/main/", coupon: "QA" },
				overlays: [],
			},
			trade: {
				baseURL: "https://trade.site.test/",
				data: { product: "/product/trade/", coupon: "QA" },
				overlays: [],
			},
			archive: {
				baseURL: "https://site.test/archive/",
				data: { product: "/product/main/", coupon: "QA" },
				overlays: [],
			},
		});
	});

	test("leaves out sites that don't exist on the environment", () => {
		expect(
			Object.keys(
				resolveSites("staging", "https://staging.example.com", qaConfig),
			),
		).toEqual(["main", "shop", "trade"]);
	});

	test("works without any sites", () => {
		expect(resolveSites("local", "https://site.test", {})).toEqual({
			main: { baseURL: "https://site.test", data: {}, overlays: [] },
		});
	});

	test("gives each site the overlays that appear on it on the environment", () => {
		const cookies = overlay({
			name: "cookies",
			detect: css("#banner"),
			dismiss: button("Accept"),
		});
		const newsletter = overlay({
			name: "newsletter",
			detect: role("dialog"),
			dismiss: { press: "Escape" },
			sites: ["shop"],
			envs: ["staging"],
		});
		const sites = resolveSites("staging", "https://staging.example.com", {
			...qaConfig,
			overlays: [cookies, newsletter],
		});
		expect(
			Object.fromEntries(
				Object.entries(sites).map(([name, { overlays }]) => [
					name,
					overlays.map(({ name }) => name),
				]),
			),
		).toEqual({
			main: ["cookies"],
			shop: ["cookies", "newsletter"],
			trade: ["cookies"],
		});
	});

	test("rejects a site called main and locations that aren't paths or URLs", () => {
		expect(() =>
			resolveSites("local", "https://site.test", { sites: { main: "/" } }),
		).toThrow('"main" is the environment\'s own site');
		expect(() =>
			resolveSites("local", "https://site.test", { sites: { shop: "shop" } }),
		).toThrow('Site "shop" needs a path starting with /');
	});
});

describe("journeySites()", () => {
	const available = ["main", "shop", "trade"];

	test("defaults to the main site", () => {
		expect(journeySites({}, available)).toEqual(["main"]);
		expect(journeySites({}, ["shop"])).toEqual([]);
	});

	test("runs on every available site with all", () => {
		expect(journeySites({ sites: "all" }, available)).toEqual(available);
	});

	test("keeps only the listed sites that are available", () => {
		expect(journeySites({ sites: ["trade", "archive"] }, available)).toEqual([
			"trade",
		]);
	});
});

test("siteNames() lists the main site first", () => {
	expect(siteNames(qaConfig)).toEqual(["main", "shop", "trade", "archive"]);
	expect(siteNames({})).toEqual(["main"]);
});

test("assertKnownSites() names journeys that use undeclared sites", () => {
	const journeys = [
		{ name: "Home", sites: "all" as const, steps: [] },
		{ name: "Trade", sites: ["trade"], steps: [] },
		{ name: "Typo", sites: ["shpo"], steps: [] },
	];
	expect(() => {
		assertKnownSites(journeys.slice(0, 2), qaConfig);
	}).not.toThrow();
	expect(() => {
		assertKnownSites(journeys, qaConfig);
	}).toThrow('"Typo" runs on unknown site "shpo"');
	expect(() => {
		assertKnownSites([], { ...qaConfig, defaultSite: "shpo" });
	}).toThrow('`defaultSite` is the unknown site "shpo"');
});

describe("default site", () => {
	test("is main unless qa.config.ts sets one", () => {
		expect(defaultSite({})).toBe("main");
		expect(defaultSite({ defaultSite: "shop" })).toBe("shop");
	});

	test("is where journeys without sites run", () => {
		expect(journeySites({}, ["main", "shop"], "shop")).toEqual(["shop"]);
		expect(journeySites({ sites: ["main"] }, ["main", "shop"], "shop")).toEqual(
			["main"],
		);
	});

	test("must exist on the environment being run", () => {
		const staging = resolveSites(
			"staging",
			"https://staging.example.com",
			qaConfig,
		);
		expect(() => {
			assertDefaultSiteExists(staging, "shop", "staging");
		}).not.toThrow();
		expect(() => {
			assertDefaultSiteExists(staging, "archive", "staging");
		}).toThrow('The default site "archive" has no URL for staging.');
	});
});

describe("pickSites()", () => {
	const sites = resolveSites(
		"staging",
		"https://staging.example.com",
		qaConfig,
	);

	test("keeps every site when none are asked for", () => {
		expect(pickSites(sites, [], "staging")).toBe(sites);
	});

	test("keeps only the sites asked for", () => {
		expect(Object.keys(pickSites(sites, ["shop"], "staging"))).toEqual([
			"shop",
		]);
	});

	test("fails on sites that aren't on the environment", () => {
		expect(() => pickSites(sites, ["archive"], "staging")).toThrow(
			'No site named "archive" on staging. Sites on staging: main, shop, trade.',
		);
	});
});
