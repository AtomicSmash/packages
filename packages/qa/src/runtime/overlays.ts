import type { Overlay } from "../types.js";
import type { Locator, Page } from "@playwright/test";
import { toLocator } from "./execute.js";

/**
 * The overlay's visible element. Hidden copies are skipped, since consent plugins often render
 * several banners and show only one.
 */
const overlayLocator = (page: Page, { detect }: Overlay) =>
	toLocator(page, detect).filter({ visible: true }).first();

/**
 * Dismiss a showing overlay by clicking its dismiss target inside it, or by pressing its key.
 * Presets list several possible buttons, so the first visible one is clicked.
 */
async function dismiss(page: Page, shown: Locator, { dismiss }: Overlay) {
	if ("press" in dismiss) {
		await page.keyboard.press(dismiss.press);
		return;
	}
	await toLocator(shown, dismiss).filter({ visible: true }).first().click();
}

/**
 * Dismiss each overlay whenever it covers the page before an action or assertion, for the rest
 * of the page's life, calling `onDismiss` with its name each time.
 */
export async function installOverlays(
	page: Page,
	overlays: Overlay[],
	onDismiss: (name: string) => void,
): Promise<void> {
	await Promise.all(
		overlays.map((overlay) =>
			page.addLocatorHandler(overlayLocator(page, overlay), async (shown) => {
				await dismiss(page, shown, overlay);
				onDismiss(overlay.name);
			}),
		),
	);
}

/**
 * Dismiss the overlays that show up within `timeout` ms, returning the names of those dismissed.
 * For one-off page loads that run no steps, such as `smash-qa inspect`.
 */
export async function dismissShownOverlays(
	page: Page,
	overlays: Overlay[],
	timeout = 3_000,
): Promise<string[]> {
	const dismissed = await Promise.all(
		overlays.map(async (overlay) => {
			const shown = overlayLocator(page, overlay);
			try {
				await shown.waitFor({ state: "visible", timeout });
			} catch {
				return [];
			}
			await dismiss(page, shown, overlay);
			await shown.waitFor({ state: "hidden", timeout });
			return [overlay.name];
		}),
	);
	return dismissed.flat();
}
