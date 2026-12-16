import type { JourneyResult, RunReport, StepFailure } from "../report.js";
import type {
	FullResult,
	Reporter,
	TestCase,
	TestResult,
} from "@playwright/test/reporter";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, relative } from "node:path";
import {
	FAILURE_ATTACHMENT,
	JOURNEY_ANNOTATION,
	OVERLAYS_ATTACHMENT,
} from "../report.js";
import { groupIssues } from "../issues.js";
import { MAIN_SITE } from "../sites.js";
import { readRunContext } from "./context.js";

/**
 * Playwright reporter that writes the machine-readable report the self-healing skill reads.
 */
export default class SmashQaReporter implements Reporter {
	private readonly startedAt = new Date().toISOString();
	private readonly journeys: JourneyResult[] = [];

	/**
	 * Record the outcome of a journey, including the failure evidence attached by the runtime.
	 */
	onTestEnd(test: TestCase, result: TestResult): void {
		const meta = JSON.parse(
			test.annotations.find(({ type }) => type === JOURNEY_ANNOTATION)
				?.description ?? "{}",
		) as Partial<
			Pick<JourneyResult, "file" | "mutates" | "tags" | "as" | "site">
		>;
		const attachment = (attachmentName: string) =>
			result.attachments.find(({ name }) => name === attachmentName)?.body;
		const failureBody = attachment(FAILURE_ATTACHMENT);
		const overlaysBody = attachment(OVERLAYS_ATTACHMENT);
		const toRelative = (path: string) => relative(process.cwd(), path);

		this.journeys.push({
			name: test.title,
			file: meta.file ?? toRelative(test.location.file),
			project: test.parent.project()?.name ?? "unknown",
			mutates: meta.mutates ?? false,
			tags: meta.tags ?? [],
			...(meta.as ? { as: meta.as } : {}),
			site: meta.site ?? MAIN_SITE,
			status: result.status,
			durationMs: result.duration,
			...(overlaysBody
				? {
						overlaysDismissed: JSON.parse(overlaysBody.toString()) as string[],
					}
				: {}),
			...(failureBody
				? { failure: JSON.parse(failureBody.toString()) as StepFailure }
				: {}),
			...(result.error?.message && !failureBody
				? { error: result.error.message }
				: {}),
			screenshots: result.attachments
				.filter(({ contentType, path }) => contentType === "image/png" && path)
				.map(({ path }) => toRelative(path ?? "")),
			...(() => {
				const trace = result.attachments.find(({ name }) => name === "trace");
				return trace?.path ? { trace: toRelative(trace.path) } : {};
			})(),
		});
	}

	/**
	 * Write the run report once every journey has finished.
	 */
	onEnd(result: FullResult): void {
		const context = readRunContext();
		const issues = groupIssues(this.journeys);
		const count = (status: JourneyResult["status"][]) =>
			this.journeys.filter((journey) => status.includes(journey.status)).length;
		const report: RunReport = {
			env: context.env,
			baseURL: context.baseURL,
			sites: Object.fromEntries(
				Object.entries(context.sites).map(([name, { baseURL }]) => [
					name,
					baseURL,
				]),
			),
			defaultSite: context.defaultSite,
			startedAt: this.startedAt,
			finishedAt: new Date().toISOString(),
			status: result.status,
			summary: {
				passed: count(["passed"]),
				failed: count(["failed", "timedOut", "interrupted"]),
				skipped: count(["skipped"]),
				issues: issues.length,
			},
			journeys: this.journeys,
			issues,
		};
		mkdirSync(dirname(context.reportFile), { recursive: true });
		writeFileSync(
			context.reportFile,
			`${JSON.stringify(report, null, "\t")}\n`,
		);
	}

	/**
	 * Keep Playwright's own console output; this reporter only writes a file.
	 */
	printsToStdio(): boolean {
		return false;
	}
}
