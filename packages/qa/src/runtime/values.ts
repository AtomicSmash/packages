import type { Value } from "../types.js";

/**
 * Resolve a literal, `env()` or `data()` value for the current run, failing loudly when it is missing.
 */
export function resolveValue(
	value: Value,
	{
		data,
		environment = process.env,
	}: { data: Record<string, string>; environment?: NodeJS.ProcessEnv },
): string {
	if (typeof value === "string") {
		return value;
	}
	if ("env" in value) {
		const resolved = environment[value.env];
		if (resolved === undefined) {
			throw new Error(
				`Environment variable "${value.env}" is not set. Add it to the project's .env file.`,
			);
		}
		return resolved;
	}
	const resolved = data[value.data];
	if (resolved === undefined) {
		throw new Error(
			`Test data "${value.data}" is not defined for this environment in .qa/qa.config.ts.`,
		);
	}
	return resolved;
}

/**
 * Describe a value for step titles and reports without leaking secrets from the environment.
 */
export function describeValue(value: Value): string {
	if (typeof value === "string") {
		return `"${value}"`;
	}
	return "env" in value ? `env(${value.env})` : `data(${value.data})`;
}

/**
 * Resolve a journey path against a site's base URL. Paths stay inside a subdirectory site, so `/cart/`
 * on `https://example.test/shop/` is `https://example.test/shop/cart/`. Full URLs are left alone.
 */
export function siteURL(baseURL: string, path: string): string {
	const base = baseURL.endsWith("/") ? baseURL : `${baseURL}/`;
	return new URL(path.replace(/^\/+/, ""), base).href;
}

/**
 * Turn a page's URL path into one relative to the site, the inverse of {@link siteURL}.
 * Paths outside a subdirectory site are returned unchanged, so they never match a site path.
 */
export function sitePath(baseURL: string, pathname: string): string {
	const basePath = new URL(baseURL).pathname.replace(/\/+$/, "");
	const isInside =
		basePath && (pathname === basePath || pathname.startsWith(`${basePath}/`));
	return isInside ? pathname.slice(basePath.length) || "/" : pathname;
}

/**
 * Check a URL path against an expected path, where a trailing `*` matches any suffix.
 */
export function pathMatches(actualPath: string, expectedPath: string): boolean {
	const trim = (path: string) => path.replace(/(.)\/+$/, "$1");
	return expectedPath.endsWith("*")
		? actualPath.startsWith(expectedPath.slice(0, -1))
		: trim(actualPath) === trim(expectedPath);
}
