import type { Overlay } from "./types.js";
import { css } from "./journey.js";
import { overlay } from "./overlays.js";

/** Options that override a preset's defaults, e.g. `dismiss` to reject cookies instead of accepting them. */
export type PresetOptions = Partial<Overlay>;

/**
 * Turn an overlay's defaults into a preset that takes overrides.
 */
const preset =
	(defaults: Overlay) =>
	(options: PresetOptions = {}): Overlay =>
		overlay({ ...defaults, ...options });

/** CookieYes (the `cookie-law-info` plugin, v3 banners), accepting all cookies. */
export const cookieYes = preset({
	name: "cookieyes",
	detect: css(".cky-consent-container"),
	dismiss: css('[data-cky-tag="accept-button"]'),
});

/** Complianz (the `complianz-gdpr` plugin), accepting all cookies. */
export const complianz = preset({
	name: "complianz",
	detect: css(".cmplz-cookiebanner.cmplz-show:not(.cmplz-hidden)"),
	dismiss: css(".cmplz-accept"),
});

/** Cookiebot, accepting all cookies. It only shows on domains registered for the site's Cookiebot ID. */
export const cookiebot = preset({
	name: "cookiebot",
	detect: css("#CybotCookiebotDialog"),
	dismiss: css(
		"#CybotCookiebotDialogBodyLevelButtonLevelOptinAllowAll, #CybotCookiebotDialogBodyLevelButtonAccept, #CybotCookiebotDialogBodyButtonAccept",
	),
});

/** Borlabs Cookie (v3, and v2's bar and box layouts), accepting all cookies. */
export const borlabs = preset({
	name: "borlabs",
	detect: css(
		"#BorlabsCookieBox .brlbs-cmpnt-dialog, #BorlabsCookieBox ._brlbs-bar-wrap, #BorlabsCookieBox ._brlbs-box-wrap",
	),
	dismiss: css(".brlbs-btn-accept-all, a[data-cookie-accept-all]"),
});

/** OneTrust, accepting all cookies. */
export const oneTrust = preset({
	name: "onetrust",
	detect: css("#onetrust-banner-sdk"),
	dismiss: css("#onetrust-accept-btn-handler"),
});
