import { expect, test } from "vitest";
import {
	loginBatches,
	parseSession,
	toPlaywrightCookies,
	wpCommand,
} from "../session";

const staging = (overrides: { port?: number; webRoot?: string } = {}) => ({
	staging: {
		url: "staging.example.com",
		webRoot: overrides.webRoot ?? "/www/site/public",
		dbPrefix: "wp_",
		uploadsPath: "wp-content/uploads",
		ssh: { username: "deploy", host: "1.2.3.4", port: overrides.port },
	},
});

const sshOptions = [
	"-o",
	"BatchMode=yes",
	"-o",
	"StrictHostKeyChecking=accept-new",
];

test("runs WP-CLI directly on local", () => {
	expect(wpCommand("local", staging(), ["eval-file", "-"])).toEqual({
		command: "wp",
		args: ["eval-file", "-"],
	});
});

test("runs WP-CLI over SSH in the web root on staging", () => {
	expect(
		wpCommand("staging", staging(), ["eval-file", "-", "customer"]),
	).toEqual({
		command: "ssh",
		args: [
			...sshOptions,
			"deploy@1.2.3.4",
			"cd /www/site/public && wp eval-file - customer",
		],
	});
});

test("passes the SSH port and skips cd without a web root", () => {
	expect(
		wpCommand("staging", staging({ port: 22022, webRoot: "" }), [
			"cli",
			"info",
		]),
	).toEqual({
		command: "ssh",
		args: [...sshOptions, "-p", "22022", "deploy@1.2.3.4", "wp cli info"],
	});
});

const session = {
	expires: 1_900_000_000,
	cookies: [
		{ name: "wordpress_logged_in_abc", value: "li", paths: ["/", "/"] },
		{
			name: "wordpress_sec_abc",
			value: "sa",
			paths: ["/wp-admin", "/wp-content/plugins"],
		},
	],
};

test("sets domain and secure flag from the base URL, one cookie per distinct path", () => {
	expect(toPlaywrightCookies(session, "https://site.test")).toEqual([
		expect.objectContaining({
			name: "wordpress_logged_in_abc",
			value: "li",
			domain: "site.test",
			path: "/",
			expires: 1_900_000_000,
			secure: true,
			httpOnly: true,
		}),
		expect.objectContaining({ name: "wordpress_sec_abc", path: "/wp-admin" }),
		expect.objectContaining({
			name: "wordpress_sec_abc",
			path: "/wp-content/plugins",
		}),
	]);
});

test("marks cookies insecure on http and defaults an empty path to /", () => {
	expect(
		toPlaywrightCookies(
			{ expires: 1, cookies: [{ name: "c", value: "v", paths: [""] }] },
			"http://staging.example.com",
		),
	).toEqual([
		expect.objectContaining({
			domain: "staging.example.com",
			path: "/",
			secure: false,
		}),
	]);
});

test("finds the session among PHP notices printed to stdout", () => {
	const stdout = [
		"Notice: Function _load_textdomain_just_in_time was called incorrectly.",
		'SMASH_QA_SESSION:{"expires":1,"cookies":[]}',
		"Warning: Cannot modify header information",
	].join("\n");
	expect(parseSession(stdout)).toEqual({ expires: 1, cookies: [] });
});

test("fails clearly when WP-CLI returns no session", () => {
	expect(() => parseSession("Notice: nothing useful")).toThrow(
		"WP-CLI didn't return a session.",
	);
});

test("drops cookie paths that aren't site paths, e.g. a URL built without a host", () => {
	expect(
		toPlaywrightCookies(
			{
				expires: 1,
				cookies: [
					{
						name: "c",
						value: "v",
						paths: ["https:///wp-content/plugins", "/wp/wp-admin"],
					},
				],
			},
			"https://site.test",
		).map(({ path }) => path),
	).toEqual(["/wp/wp-admin"]);
});

test("groups logins by role, one site after another, without repeats", () => {
	const login = (role: string, site: string) => ({
		role,
		site,
		baseURL: `https://${site}.test`,
	});
	expect(
		loginBatches([
			login("customer", "main"),
			login("editor", "main"),
			login("customer", "shop"),
			login("customer", "main"),
		]),
	).toEqual([
		[login("customer", "main"), login("customer", "shop")],
		[login("editor", "main")],
	]);
});
