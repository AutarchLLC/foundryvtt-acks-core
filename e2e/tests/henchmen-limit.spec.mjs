/* global game, getComputedStyle */
import { createActor, dialog, expect, openActorSheetTab, test } from "../support/foundry.mjs";
import { hire, startHire } from "../support/hirelings.mjs";

/** CHA scores by the henchmen limit they give, 4 + CHA modifier. */
const CHA_FOR_LIMIT = { 1: 3, 4: 10, 5: 13 };

const createEmployer = (page, limit = 4) =>
  createActor(page, {
    name: "Aria",
    type: "character",
    prototypeToken: { actorLink: true },
    // a new character's sheet has no Modifiers button
    flags: { acks: { isNew: false } },
    system: { scores: { cha: { value: CHA_FOR_LIMIT[limit] } } },
  });

/** Create a creature with the Hireling tweak on; pass `managerid` to have it serve an Employer already. */
const createHireling = (page, name, retainer = {}) =>
  createActor(page, {
    name,
    type: "character",
    prototypeToken: { actorLink: true },
    system: { retainer: { enabled: true, ...retainer } },
  });

const updateActor = (page, id, changes) =>
  page.evaluate(
    ([id, changes]) =>
      game.actors
        .get(id)
        .update(changes)
        .then(() => {}),
    [id, changes],
  );

const employerId = (page, id) => page.evaluate((id) => game.actors.get(id).employerId, id);

const OVER_LIMIT = /over-limit/;

test.describe("the Henchmen heading", () => {
  /** Open the Hirelings tab and return the Henchmen list's heading. */
  const openHeading = async (page, id) =>
    (await openActorSheetTab(page, id, "hirelings")).locator('[data-category="henchman"] .list-header .item__name');

  test("shows the count and limit, highlighted only over the limit", async ({ page }) => {
    const aria = await createEmployer(page);
    await createHireling(page, "Borin", { managerid: aria });
    const guards = await createHireling(page, "Guards", { managerid: aria, quantity: 3 });
    const heading = await openHeading(page, aria);
    await expect(heading).toHaveText("Henchmen (4 / 4)");
    await expect(heading).not.toHaveClass(OVER_LIMIT);
    const plainColor = await heading.evaluate((el) => getComputedStyle(el).color);

    await updateActor(page, guards, { "system.retainer.quantity": 4 });
    await expect(heading).toHaveText("Henchmen (5 / 4)");
    await expect(heading).toHaveClass(OVER_LIMIT);
    await expect(heading).not.toHaveCSS("color", plainColor);
  });

  test("follows the Employer's CHA", async ({ page }) => {
    const aria = await createEmployer(page);
    await createHireling(page, "Guards", { managerid: aria, quantity: 5 });
    const heading = await openHeading(page, aria);
    await expect(heading).toHaveClass(OVER_LIMIT);

    await updateActor(page, aria, { "system.scores.cha.value": CHA_FOR_LIMIT[5] });
    await expect(heading).toHaveText("Henchmen (5 / 5)");
    await expect(heading).not.toHaveClass(OVER_LIMIT);

    await updateActor(page, aria, { "system.scores.cha.value": CHA_FOR_LIMIT[1] });
    await expect(heading).toHaveText("Henchmen (5 / 1)");
    await expect(heading).toHaveClass(OVER_LIMIT);
  });

  test("and the Modifiers window give the same limit when an Active Effect changes CHA", async ({ page }) => {
    const aria = await createEmployer(page);
    await createHireling(page, "Guards", { managerid: aria, quantity: 5 });
    const heading = await openHeading(page, aria);
    await expect(heading).toHaveText("Henchmen (5 / 4)");

    await page.evaluate(async (id) => {
      const changes = [{ key: "system.scores.cha.value", type: "add", value: 3 }];
      await game.actors.get(id).createEmbeddedDocuments("ActiveEffect", [{ name: "Charm", system: { changes } }]);
    }, aria);
    await expect(heading).toHaveText("Henchmen (5 / 5)");
    await expect(heading).not.toHaveClass(OVER_LIMIT);

    await page.locator('.sheet.acks [data-action="showModifiersSummary"]').click();
    const modifiers = page.locator(".info-sheet").filter({ has: page.locator(".modifiers-info") });
    try {
      await expect(modifiers).toContainText("Maximum number of Henchmen: 5");
    } finally {
      await modifiers.locator('[data-action="close"]').click();
    }
  });

  test("counts only the Henchman category", async ({ page }) => {
    const aria = await createEmployer(page);
    await createHireling(page, "Borin", { managerid: aria });
    for (const category of ["follower", "mercenary", "specialist"]) {
      await createHireling(page, category, { managerid: aria, category, quantity: 10 });
    }
    const cole = await createHireling(page, "Cole", { managerid: aria, quantity: 2 });
    const heading = await openHeading(page, aria);
    await expect(heading).toHaveText("Henchmen (3 / 4)");

    await updateActor(page, cole, { "system.retainer.category": "follower" });
    await expect(heading).toHaveText("Henchmen (1 / 4)");
  });
});

test.describe("hiring over the henchmen limit", () => {
  const warnings = (page) => page.locator("#notifications .notification.warning");

  test("succeeds and warns once per hire, but not at the limit", async ({ page }) => {
    const aria = await createEmployer(page);
    await createHireling(page, "Guards", { managerid: aria, quantity: 3 });

    const borin = await createHireling(page, "Borin");
    await hire(page, aria, borin);
    expect(await employerId(page, borin)).toBe(aria);
    await expect(warnings(page)).toHaveCount(0);

    // over the limit, then further over it
    const cole = await createHireling(page, "Cole");
    await hire(page, aria, cole);
    expect(await employerId(page, cole)).toBe(aria);
    await expect(warnings(page)).toHaveCount(1);
    await expect(warnings(page)).toContainText("Aria has 5 Henchmen, more than the limit of 4");

    const wolves = await createHireling(page, "Wolves", { quantity: 2 });
    await hire(page, aria, wolves);
    expect(await employerId(page, wolves)).toBe(aria);
    await expect(warnings(page)).toHaveCount(2);
    await expect(warnings(page).filter({ hasText: "Aria has 7 Henchmen" })).toHaveCount(1);
  });

  test("warns after the hire dialog is confirmed", async ({ page }) => {
    const aria = await createEmployer(page);
    const guards = await createHireling(page, "Guards", { enabled: false, quantity: 5 });
    await startHire(page, aria, guards);
    const confirm = dialog(page, "Guards").locator('button[data-action="yes"]');
    await expect(confirm).toBeVisible();
    await expect(warnings(page)).toHaveCount(0);

    await confirm.click();
    await expect(warnings(page)).toHaveCount(1);
    expect(await employerId(page, guards)).toBe(aria);
  });

  test("never warns for another category", async ({ page }) => {
    const aria = await createEmployer(page);
    await createHireling(page, "Guards", { managerid: aria, quantity: 9 });
    for (const category of ["follower", "mercenary", "specialist"]) {
      const id = await createHireling(page, category, { category, quantity: 10 });
      await hire(page, aria, id);
      expect(await employerId(page, id)).toBe(aria);
    }
    await expect(warnings(page)).toHaveCount(0);
  });
});
