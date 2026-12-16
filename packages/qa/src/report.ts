import type { Candidate } from "./runtime/candidates.js";
import type { Environment, LocatedStep, SourceLocation } from "./types.js";

/** What kind of failure happened, as a starting point for deciding drift vs. bug. */
export type FailureClass =
	| "locator-not-found"
	| "locator-ambiguous"
	| "blocked-by-overlay"
	| "assertion-mismatch"
	| "navigation"
	| "http-error"
	| "config"
	| "timeout"
	| "unknown";

/** Evidence gathered from the page while a journey ran and at the moment it failed. */
export type Diagnostics = {
	url?: string;
	title?: string;
	documentStatus?: number;
	consoleErrors: string[];
	failedRequests: { url: string; status: number; method: string }[];
	serverErrorMarkers: string[];
	ariaSnapshot?: string;
	candidates: Candidate[];
};

/** Details of the step a journey failed on. */
export type StepFailure = {
	index: number;
	description: string;
	step: LocatedStep;
	isAssertion: boolean;
	failureClass: FailureClass;
	message: string;
	/** Factual signals that point towards a real bug rather than test drift. */
	bugSignals: string[];
	diagnostics: Diagnostics;
};

/** The result of one journey on one browser project. */
export type JourneyResult = {
	name: string;
	file: string;
	project: string;
	mutates: boolean;
	tags: string[];
	/** The WordPress role the journey ran as, if logged in. */
	as?: string;
	/** The site the journey ran on, by its name in .qa/qa.config.ts; `main` for the main site. */
	site: string;
	status: "passed" | "failed" | "skipped" | "timedOut" | "interrupted";
	durationMs: number;
	/** Overlays from .qa/qa.config.ts that were dismissed during the journey, by name. */
	overlaysDismissed?: string[];
	failure?: StepFailure;
	error?: string;
	screenshots: string[];
	trace?: string;
};

/**
 * One problem, however many sites and browsers it failed on: the same journey failing at the same
 * step in the same way. Triage and report issues, not individual results.
 */
export type Issue = {
	journey: string;
	file: string;
	/** The failing step; missing when the journey failed outside a step, e.g. a timeout. */
	step?: { index: number; description: string; location?: SourceLocation };
	failureClass: FailureClass;
	/** The message from the first occurrence. Others may differ only by site URL. */
	message: string;
	/** Sites it failed on. */
	sites: string[];
	/** Sites where the same journey passed in this run. */
	passedOn: string[];
	/** Browser projects it failed in. */
	projects: string[];
	/** Every bug signal seen across its occurrences. */
	bugSignals: string[];
	/** Indexes into the report's `journeys` for each occurrence's full evidence. */
	results: number[];
};

/** The machine-readable report written by `smash-qa run`, read by the self-healing skill. */
export type RunReport = {
	env: Environment;
	baseURL: string;
	/** The base URL of each site the run covered, by name. */
	sites: Record<string, string>;
	/** The site journeys without `sites` ran on. */
	defaultSite: string;
	startedAt: string;
	finishedAt: string;
	status: "passed" | "failed" | "timedout" | "interrupted";
	summary: { passed: number; failed: number; skipped: number; issues: number };
	/** Every journey result, one per journey, site and browser. */
	journeys: JourneyResult[];
	/** Failed results grouped into distinct problems. */
	issues: Issue[];
};

/** Name of the test attachment that carries a {@link StepFailure} from the test to the reporter. */
export const FAILURE_ATTACHMENT = "smash-qa-failure";

/** Name of the test attachment that carries the names of the overlays a journey dismissed. */
export const OVERLAYS_ATTACHMENT = "smash-qa-overlays";

/** Name of the test annotation that carries journey metadata to the reporter. */
export const JOURNEY_ANNOTATION = "smash-qa-journey";
