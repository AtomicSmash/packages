import type { FailureClass, Issue, JourneyResult } from "./report.js";

/** A result together with its index in the report's `journeys`. */
type Occurrence = { result: JourneyResult; index: number };

/** Result statuses that count as a failure. */
const FAILED_STATUSES: JourneyResult["status"][] = [
	"failed",
	"timedOut",
	"interrupted",
];

/**
 * The failure class of a result, falling back to its status when it failed outside a step.
 */
const failureClassOf = ({ failure, status }: JourneyResult): FailureClass =>
	failure?.failureClass ?? (status === "timedOut" ? "timeout" : "unknown");

/**
 * What makes two failed results the same problem: the journey, the step it failed on and how.
 * Site, browser and message are left out, because messages often contain the site's URL.
 */
const issueKey = (result: JourneyResult) =>
	JSON.stringify([
		result.file,
		result.name,
		result.failure?.index ?? null,
		failureClassOf(result),
	]);

/**
 * Distinct values in first-seen order.
 */
const unique = <T>(values: T[]) => [...new Set(values)];

/**
 * Build an issue from every occurrence of one problem, noting the sites where the journey passed.
 */
function toIssue(occurrences: Occurrence[], results: JourneyResult[]): Issue[] {
	const [first] = occurrences;
	if (!first) {
		return [];
	}
	const { result } = first;
	const sites = unique(occurrences.map(({ result }) => result.site));
	const passedOn = unique(
		results
			.filter(
				({ file, name, status }) =>
					file === result.file && name === result.name && status === "passed",
			)
			.map(({ site }) => site),
	).filter((site) => !sites.includes(site));
	return [
		{
			journey: result.name,
			file: result.file,
			...(result.failure
				? {
						step: {
							index: result.failure.index,
							description: result.failure.description,
							location: result.failure.step.location,
						},
					}
				: {}),
			failureClass: failureClassOf(result),
			message: result.failure?.message ?? result.error ?? "",
			sites,
			passedOn,
			projects: unique(occurrences.map(({ result }) => result.project)),
			bugSignals: unique(
				occurrences.flatMap(({ result }) => result.failure?.bugSignals ?? []),
			),
			results: occurrences.map(({ index }) => index),
		},
	];
}

/**
 * Group failed results into issues, so a journey that fails the same way on several sites or
 * browsers is triaged, healed and reported once.
 */
export function groupIssues(results: JourneyResult[]): Issue[] {
	const groups = new Map<string, Occurrence[]>();
	results.forEach((result, index) => {
		if (FAILED_STATUSES.includes(result.status)) {
			const key = issueKey(result);
			groups.set(key, [...(groups.get(key) ?? []), { result, index }]);
		}
	});
	return [...groups.values()].flatMap((occurrences) =>
		toIssue(occurrences, results),
	);
}
