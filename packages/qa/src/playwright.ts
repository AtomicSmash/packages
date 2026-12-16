import type { StdioOptions } from "node:child_process";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";

/** Browser engines each `--browsers` choice runs in. */
export const BROWSER_ENGINES = {
	chromium: ["chromium"],
	all: ["chromium", "firefox", "webkit"],
} as const;

export type BrowserChoice = keyof typeof BROWSER_ENGINES;

/**
 * Path to the Playwright CLI bundled with this package, so projects never install Playwright themselves.
 */
export const playwrightCli = createRequire(import.meta.url).resolve(
	"@playwright/test/cli",
);

/**
 * Run the bundled Playwright CLI with the given arguments and resolve with its exit code.
 */
export function runPlaywrightCli(
	args: string[],
	{ stdio, env }: { stdio: StdioOptions; env?: NodeJS.ProcessEnv },
) {
	return new Promise<number>((done, fail) => {
		spawn(process.execPath, [playwrightCli, ...args], { stdio, env })
			.on("error", fail)
			.on("exit", (code) => {
				done(code ?? 1);
			});
	});
}

/**
 * Download the browsers a run needs if they're missing; a no-op once they're installed.
 * Output goes to stderr so `--json` output on stdout stays parseable.
 */
export async function ensureBrowsers(browsers: BrowserChoice) {
	const exitCode = await runPlaywrightCli(
		["install", ...BROWSER_ENGINES[browsers]],
		{ stdio: ["ignore", process.stderr, "inherit"] },
	);
	if (exitCode !== 0) {
		throw new Error(
			`Couldn't install Playwright browsers (exit code ${exitCode.toString()}).`,
		);
	}
}
