import type { JourneyResult, StepFailure } from "../report";
import { expect, test } from "vitest";
import { groupIssues } from "../issues";

/**
 * A step failure at the given step, with the given bug signals.
 */
const failure = (
	index: number,
	failureClass: StepFailure["failureClass"] = "locator-not-found",
	bugSignals: string[] = [],
): StepFailure => ({
	index,
	description: `step ${index.toString()}`,
	step: {
		action: "click",
		target: { by: "role", role: "button", name: "Buy" },
		location: { file: "/site/qa/journeys/shop.journey.ts", line: 9, column: 3 },
	},
	isAssertion: false,
	failureClass,
	message: "not found",
	bugSignals,
	diagnostics: {
		consoleErrors: [],
		failedRequests: [],
		serverErrorMarkers: [],
		candidates: [],
	},
});

/**
 * A journey result on a site and browser.
 */
const result = (
	site: string,
	overrides: Partial<JourneyResult> = {},
): JourneyResult => ({
	name: "Buy a product",
	file: ".qa/journeys/shop.journey.ts",
	project: "local__Chrome",
	mutates: false,
	tags: [],
	site,
	status: "failed",
	durationMs: 1,
	failure: failure(2),
	screenshots: [],
	...overrides,
});

test("the same step failing on several sites and browsers is one issue", () => {
	const results = [
		result("main", { status: "passed", failure: undefined }),
		result("shop", { failure: failure(2, "locator-not-found", ["HTTP 500"]) }),
		result("trade"),
		result("shop", { project: "local__Firefox" }),
	];
	expect(groupIssues(results)).toEqual([
		{
			journey: "Buy a product",
			file: ".qa/journeys/shop.journey.ts",
			step: {
				index: 2,
				description: "step 2",
				location: {
					file: "/site/qa/journeys/shop.journey.ts",
					line: 9,
					column: 3,
				},
			},
			failureClass: "locator-not-found",
			message: "not found",
			sites: ["shop", "trade"],
			passedOn: ["main"],
			projects: ["local__Chrome", "local__Firefox"],
			bugSignals: ["HTTP 500"],
			results: [1, 2, 3],
		},
	]);
});

test("different steps, failure classes or journeys are separate issues", () => {
	const issues = groupIssues([
		result("shop"),
		result("trade", { failure: failure(4) }),
		result("main", { failure: failure(2, "assertion-mismatch") }),
		result("shop", { name: "Search finds products" }),
	]);
	expect(issues.map(({ sites }) => sites)).toEqual([
		["shop"],
		["trade"],
		["main"],
		["shop"],
	]);
});

test("failures outside a step group by journey and status", () => {
	const timedOut = {
		status: "timedOut" as const,
		failure: undefined,
		error: "Test timeout of 60000ms exceeded.",
	};
	const [issue, ...rest] = groupIssues([
		result("shop", timedOut),
		result("trade", timedOut),
		result("main", { status: "skipped", failure: undefined }),
	]);
	expect(rest).toEqual([]);
	expect(issue).toMatchObject({
		failureClass: "timeout",
		message: "Test timeout of 60000ms exceeded.",
		sites: ["shop", "trade"],
		passedOn: [],
	});
	expect(issue).not.toHaveProperty("step");
});
