/* global game */
import { createActor, enter, expect, openActorSheet, openActorSheetTab, test } from "../support/foundry.mjs";

/** Create a linked character. */
const createCharacter = (page, name, retainer = {}) =>
  createActor(page, { name, type: "character", prototypeToken: { actorLink: true }, system: { retainer } });

/** Create a Hireling in the service of an Employer. */
const createHireling = (page, managerid, name, retainer) =>
  createCharacter(page, name, { enabled: true, managerid, ...retainer });

/**
 * Read the lists on an open Hirelings tab, in the order shown.
 * @param {import("@playwright/test").Locator} tab
 * @returns {Promise<{category: string, names: string[]}[]>}
 */
const readLists = (tab) =>
  tab.locator("[data-category]").evaluateAll((lists) =>
    lists.map((list) => ({
      category: list.dataset.category,
      names: [...list.querySelectorAll('[data-action="hirelingShow"]')].map((name) => name.textContent.trim()),
    })),
  );

test.describe("the Follower category", () => {
  test("can be chosen on the Hireling's sheet", async ({ page }) => {
    const id = await createCharacter(page, "Borin", { enabled: true });
    const sheet = await openActorSheet(page, id);
    const category = sheet.locator('select[name="system.retainer.category"]');
    await expect(category).toHaveValue("henchman");
    await expect(category.locator('option[value="follower"]')).toHaveText("Follower");

    await enter(page, id, category, "follower");

    await expect(category).toHaveValue("follower");
    expect(await page.evaluate((id) => game.actors.get(id).toObject().system.retainer.category, id)).toBe("follower");
  });

  test("has its own list after Henchmen, hidden when empty, and counts in the total wages", async ({ page }) => {
    const employerId = await createCharacter(page, "Aria");
    await createHireling(page, employerId, "Sage", { category: "specialist", wage: 1 });
    await createHireling(page, employerId, "Archer", { category: "mercenary", wage: 10 });
    await createHireling(page, employerId, "Hero", { category: "henchman", wage: 100 });
    const tab = await openActorSheetTab(page, employerId, "hirelings");
    const others = [
      { category: "mercenary", names: ["Archer"] },
      { category: "specialist", names: ["Sage"] },
    ];
    const henchmen = { category: "henchman", names: ["Hero"] };
    expect(await readLists(tab)).toEqual([henchmen, ...others]);
    await expect(tab).toContainText(": 111 gp");

    await createHireling(page, employerId, "Pilgrim", { category: "follower", wage: 12.5, quantity: 2 });

    await expect
      .poll(() => readLists(tab))
      .toEqual([henchmen, { category: "follower", names: ["Pilgrim"] }, ...others]);
    await expect(tab.locator('[data-category="follower"]')).toContainText("Followers");
    await expect(tab).toContainText(": 136 gp");
  });
});
