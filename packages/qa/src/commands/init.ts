import { existsSync } from "node:fs";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { getProjectPaths } from "../project.js";

const TEMPLATES_DIR = new URL("../../templates/", import.meta.url);

const FILES = [
	["qa.config.ts", ".qa/qa.config.ts"],
	["memory.md", ".qa/memory.md"],
	["journeys/homepage.journey.ts", ".qa/journeys/homepage.journey.ts"],
] as const;

const IGNORE_LINE = ".qa/run/";

/** Lines older versions added, which ignored the committed QA files too. */
const LEGACY_IGNORE_LINES = [".qa/", "/.qa/", ".qa"];

/**
 * Git-ignore `.qa/run/` so generated run files stay out of git while the rest of `.qa/` is
 * committed, dropping any legacy line that ignored the whole folder.
 */
async function ignoreRunDirectory() {
	const lines = existsSync(".gitignore")
		? (await readFile(".gitignore", "utf8")).split("\n")
		: [];
	if (lines.some((line) => line.trim() === IGNORE_LINE)) {
		return false;
	}
	const kept = lines.filter(
		(line) => !LEGACY_IGNORE_LINES.includes(line.trim()),
	);
	while (kept.at(-1) === "") {
		kept.pop();
	}
	await writeFile(".gitignore", `${[...kept, IGNORE_LINE].join("\n")}\n`);
	return true;
}

export const command = "init";
export const describe =
	"Set up the .qa/ folder with an example journey, test data config and memory file.";

/**
 * Scaffold the QA files without overwriting anything that already exists.
 */
export async function handler() {
	await mkdir(getProjectPaths().journeysDir, { recursive: true });
	for (const [template, destination] of FILES) {
		if (existsSync(destination)) {
			console.log(`Skipped ${destination} (already exists)`);
			continue;
		}
		await mkdir(dirname(destination), { recursive: true });
		await copyFile(new URL(template, TEMPLATES_DIR), join(destination));
		console.log(`Created ${destination}`);
	}
	if (await ignoreRunDirectory()) {
		console.log(`Added ${IGNORE_LINE} to .gitignore`);
	}
	console.log(`
Next steps:
  1. If the local site isn't https://<projectName>.test, add local: { url } to smash.config.ts
  2. On a multisite network, list its other sites in .qa/qa.config.ts \`sites\` (/as-qa:setup does this for you)
  3. npx smash-qa run --env local (downloads Chromium on first run)`);
}
