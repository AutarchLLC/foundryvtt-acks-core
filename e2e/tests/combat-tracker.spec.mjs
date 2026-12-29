/* global canvas, foundry, game, ui */
import { createActor, expect, placeToken, test } from "../support/foundry.mjs";

/** Console errors logged during the current test. */
let consoleErrors;
let onConsole;

test.beforeEach(async ({ page }) => {
  consoleErrors = [];
  onConsole = (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  };
  page.on("console", onConsole);
});

test.afterEach(async ({ page }) => {
  page.off("console", onConsole);
  expect(consoleErrors, "errors in the console").toEqual([]);
});

/**
 * Put one combatant per name into an active combat and show the combat tracker.
 * @param {import("@playwright/test").Page} page
 * @param {string[]} names
 * @returns {Promise<string[]>} the token ids
 */
async function openTracker(page, names) {
  const tokenIds = [];
  for (const [index, name] of names.entries()) {
    const actorId = await createActor(page, { name, type: "character" });
    tokenIds.push(await placeToken(page, actorId, { token: { name, x: 200 + 200 * index } }));
  }
  await page.evaluate(async (tokenIds) => {
    const tokens = tokenIds.map((id) => canvas.scene.tokens.get(id));
    await foundry.documents.TokenDocument.implementation.createCombatants(tokens);
    await game.combat.activate();
    ui.sidebar.expand();
    ui.sidebar.changeTab("combat", "primary");
  }, tokenIds);
  return tokenIds;
}

test.describe("combat tracker controls", () => {
  for (const [label, status] of [
    ["Readied", "readied"],
    ["Delayed", "delayed"],
    ["Done", "done"],
    ["Slumbering", "slumbering"],
  ]) {
    test(`${label} turns its status on and off`, async ({ page }) => {
      const [tokenId] = await openTracker(page, ["Aria"]);
      const control = page.locator("#combat [data-combatant-id]").getByRole("button", { name: label, exact: true });
      const hasStatus = () =>
        page.evaluate(({ tokenId, status }) => canvas.tokens.get(tokenId).actor.statuses.has(status), {
          tokenId,
          status,
        });

      await control.click();
      await expect(control).toHaveClass(/\bactive\b/);
      expect(await hasStatus()).toBe(true);

      await control.click();
      await expect(control).not.toHaveClass(/\bactive\b/);
      expect(await hasStatus()).toBe(false);
    });
  }

  test("Casting is marked on and off", async ({ page }) => {
    await openTracker(page, ["Aria"]);
    const control = page.locator("#combat [data-combatant-id]").getByRole("button", { name: "Casting", exact: true });
    await control.click();
    await expect(control).toHaveClass(/\bactive\b/);
    await control.click();
    await expect(control).not.toHaveClass(/\bactive\b/);
  });

  test("the group control groups the controlled tokens", async ({ page }) => {
    const tokenIds = await openTracker(page, ["Aria", "Borin"]);
    await page.evaluate((ids) => {
      for (const id of ids) canvas.tokens.get(id).control({ releaseOthers: false });
    }, tokenIds);

    await page.locator('#combat [data-control="create-group"]').click();

    await expect(page.locator("#combat [data-combatant-id] strong.name")).toHaveText([/\[G0\]/, /\[G0\]/]);
  });
});
