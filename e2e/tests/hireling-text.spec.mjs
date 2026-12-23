/* global game, Actor */
import { createActor, dialog, expect, openActorSheetTab, test } from "../support/foundry.mjs";

/** Prefix put on every ACKS string, so text that lacks it did not come from the language file. */
const MARK = "‡";

/** Create a linked character, so hiring is not stopped by its token settings. */
const createLinkedCharacter = (page, name, system = {}) =>
  createActor(page, { name, type: "character", system, prototypeToken: { actorLink: true } });

/** Hire one actor for another, and wait until it is done. */
const hire = (page, employerId, hirelingId) =>
  page.evaluate(({ employerId, hirelingId }) => game.actors.get(employerId).addHenchman(hirelingId), {
    employerId,
    hirelingId,
  });

/** Start a hire that opens a dialog, without waiting for the answer. */
const startHire = (page, employerId, hirelingId) =>
  page.evaluate(
    ({ employerId, hirelingId }) => {
      void game.actors.get(employerId).addHenchman(hirelingId);
    },
    { employerId, hirelingId },
  );

test.describe("hireling text comes from the language file", () => {
  test.beforeEach(async ({ page }) => {
    await page.evaluate((mark) => {
      const markAll = (strings) =>
        Object.fromEntries(
          Object.entries(strings).map(([key, value]) => [
            key,
            typeof value === "string" ? `${mark}${value}` : markAll(value),
          ]),
        );
      globalThis.originalAcksStrings = game.i18n.translations.ACKS;
      game.i18n.translations.ACKS = markAll(game.i18n.translations.ACKS);
    }, MARK);
  });

  test.afterEach(async ({ page }) => {
    await page.evaluate(() => {
      game.i18n.translations.ACKS = globalThis.originalAcksStrings;
      delete globalThis.originalAcksStrings;
    });
  });

  test("in the hire dialog", async ({ page }) => {
    const employerId = await createLinkedCharacter(page, "Aria");
    const hirelingId = await createLinkedCharacter(page, "Borin");

    await startHire(page, employerId, hirelingId);

    const hireDialog = dialog(page, "Borin");
    await expect(hireDialog.locator(".window-title")).toHaveText(`${MARK}Assign Borin as a Hireling of Aria?`);
    await expect(hireDialog.locator(".dialog-content")).toHaveText(new RegExp(`^\\s*${MARK}`));

    await hireDialog.locator('button[data-action="yes"]').click();
    await expect
      .poll(() => page.evaluate((id) => game.actors.get(id).system.retainer.managerid?.id, hirelingId))
      .toBe(employerId);
  });

  test("in the headings of the Hirelings tab", async ({ page }) => {
    const employerId = await createLinkedCharacter(page, "Aria");
    for (const category of ["henchman", "follower", "mercenary", "specialist"]) {
      const hirelingId = await createLinkedCharacter(page, `A ${category}`, { retainer: { enabled: true, category } });
      await hire(page, employerId, hirelingId);
    }

    const tab = await openActorSheetTab(page, employerId, "hirelings");

    for (const heading of ["Henchmen", "Followers", "Mercenaries", "Specialists"]) {
      await expect(tab.getByText(`${MARK}${heading}`, { exact: true })).toBeVisible();
    }
  });

  test("in the Modifiers window", async ({ page }) => {
    const lines = await page.evaluate(async () => {
      const actor = await Actor.implementation.create({ name: "Aria", type: "character" });
      await actor.update({ "system.scores.cha.value": 16 });
      const { default: CharacterModifiersInfo } =
        await import("/systems/acks/module/apps/character-modifiers-info.mjs");
      const app = await new CharacterModifiersInfo({
        attributes: actor.toObject().system.scores,
        actorName: actor.name,
      }).render({ force: true });
      const texts = [...app.element.querySelectorAll("li")].map((li) => li.textContent.trim());
      await app.close();
      return texts;
    });

    expect(lines.slice(-3)).toEqual([
      `${MARK}Maximum number of Henchmen: 6`,
      `${MARK}Hireling Loyalty: +2`,
      `${MARK}Hireling Morale: +2`,
    ]);
  });
});

test.describe("text that means any Hireling says so", () => {
  test("in the loyalty check", async ({ page }) => {
    const hirelingId = await createLinkedCharacter(page, "Borin");
    await page.evaluate((id) => {
      void game.actors.get(id).rollLoyalty();
    }, hirelingId);

    await expect(dialog(page, "Loyalty Check").locator(".window-title")).toHaveText("Hireling Loyalty Check");
  });

  test("in the errors shown when a hire is refused", async ({ page }) => {
    const employerId = await createLinkedCharacter(page, "Aria");
    const otherId = await createLinkedCharacter(page, "Cole");
    const hirelingId = await createLinkedCharacter(page, "Borin", { retainer: { enabled: true } });
    const monsterId = await createActor(page, { name: "Orc", type: "monster" });
    const errors = page.locator("#notifications .notification.error");

    await hire(page, monsterId, hirelingId);
    await expect(errors.filter({ hasText: "Hireling must be dropped on a character only" })).toBeVisible();

    await hire(page, employerId, "missing000000000");
    await expect(errors.filter({ hasText: "Only an actor in the world can be a Hireling" })).toBeVisible();

    await hire(page, otherId, hirelingId);
    await hire(page, employerId, hirelingId);
    await expect(errors.filter({ hasText: "Hireling already added to another actor" })).toBeVisible();
  });
});
