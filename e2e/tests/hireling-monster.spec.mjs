/* global DataTransfer, DragEvent, foundry, game */
import { createActor, dialog, enter, expect, openActorSheet, openActorSheetTab, test } from "../support/foundry.mjs";
import { readStored } from "../support/stored-data.mjs";

/** What a list shows in a column the Hireling has no value for. */
const DASH = "—";

const createCharacter = (page, name, system = {}) =>
  createActor(page, { name, type: "character", prototypeToken: { actorLink: true }, system });

/** Create a monster; with a `managerid` in `retainer` it is a Hireling already. */
const createMonster = (page, name, { retainer = {}, ...system } = {}) =>
  createActor(page, { name, type: "monster", system: { ...system, retainer } });

const updateActor = (page, id, changes) =>
  page.evaluate(
    ([id, changes]) =>
      game.actors
        .get(id)
        .update(changes)
        .then(() => {}),
    [id, changes],
  );

const storedRetainer = async (page, id) => (await readStored(page, "Actor", id)).system.retainer;

const errorMessage = (page, text) => page.locator("#notifications .notification.error").filter({ hasText: text });

/** Drop an actor on another actor's open sheet, and wait until the sheet has handled it. */
const dropActor = (page, targetId, uuid) =>
  page.evaluate(
    async ([targetId, uuid]) => {
      const { sheet } = game.actors.get(targetId);
      const dataTransfer = new DataTransfer();
      dataTransfer.setData("text/plain", JSON.stringify({ type: "Actor", uuid }));
      const handled = new Promise((resolve) => {
        const original = sheet._onDropActor;
        sheet._onDropActor = async function (...args) {
          delete sheet._onDropActor;
          const result = original.apply(this, args);
          resolve();
          return result;
        };
      });
      sheet.element.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer }));
      await handled;
    },
    [targetId, uuid],
  );

/** The row of a Hireling on an open Hirelings tab. */
const row = (tab, hirelingId) => tab.locator(`[data-item-id="${hirelingId}"]`);

/**
 * Text of the columns of a Hireling's row, by the end of their class name.
 * @param {import("@playwright/test").Locator} hirelingRow
 * @returns {Promise<Record<string, string>>}
 */
const readColumns = (hirelingRow) =>
  hirelingRow.evaluate((element) =>
    Object.fromEntries(
      ["class", "loyalty", "morale", "wage", "level", "exp-current", "exp-next"].map((key) => [
        key,
        element.querySelector(`.item__${key}`).textContent.trim(),
      ]),
    ),
  );

test.describe("hiring a monster", () => {
  test("by dropping it asks first, then turns on the tweak and links its token", async ({ page }) => {
    const employerId = await createCharacter(page, "Aria");
    const monsterId = await createMonster(page, "Ogre");
    const tab = await openActorSheetTab(page, employerId, "hirelings");

    await dropActor(page, employerId, `Actor.${monsterId}`);
    await dialog(page, "Assign Ogre as a Hireling of Aria?").locator('button[data-action="yes"]').click();

    await expect(row(tab.locator('[data-category="henchman"]'), monsterId)).toContainText("Ogre");
    const stored = await readStored(page, "Actor", monsterId);
    expect(stored.system.retainer).toMatchObject({ enabled: true, managerid: employerId, category: "henchman" });
    expect(stored.prototypeToken.actorLink).toBe(true);
  });

  test("is refused while it serves another Employer", async ({ page }) => {
    const ariaId = await createCharacter(page, "Aria");
    const coleId = await createCharacter(page, "Cole");
    const monsterId = await createMonster(page, "Ogre", { retainer: { enabled: true, managerid: ariaId } });
    await openActorSheet(page, coleId);

    await dropActor(page, coleId, `Actor.${monsterId}`);

    await expect(errorMessage(page, "Hireling already added to another actor")).toBeVisible();
    expect((await storedRetainer(page, monsterId)).managerid).toBe(ariaId);
  });

  test("from a compendium is refused with the reason", async ({ page }) => {
    const employerId = await createCharacter(page, "Aria");
    await openActorSheet(page, employerId);
    const uuid = await page.evaluate(async () => {
      const { CompendiumCollection } = foundry.documents.collections;
      const pack = await CompendiumCollection.createCompendium({ type: "Actor", label: "Beasts", name: "beasts" });
      const ogre = await game.actors.documentClass.create({ name: "Ogre", type: "monster" }, { pack: pack.collection });
      return ogre.uuid;
    });
    try {
      await dropActor(page, employerId, uuid);
      await expect(errorMessage(page, "Import it into the world")).toBeVisible();
    } finally {
      await page.evaluate(() => game.packs.get("world.beasts").deleteCompendium());
    }
  });

  test("a monster can't be an Employer: dropping an actor on it hires nothing", async ({ page }) => {
    const monsterId = await createMonster(page, "Ogre");
    const others = [
      await createCharacter(page, "Borin", { retainer: { enabled: true } }),
      await createMonster(page, "Goblin", { retainer: { enabled: true } }),
    ];
    await openActorSheet(page, monsterId);

    for (const id of others) {
      const before = await readStored(page, "Actor", id);
      await dropActor(page, monsterId, `Actor.${id}`);
      expect(await readStored(page, "Actor", id)).toEqual(before);
    }
    await expect(page.locator("dialog.application")).toHaveCount(0);
  });
});

test.describe("releasing a monster", () => {
  test("from the list keeps the tweak on", async ({ page }) => {
    const employerId = await createCharacter(page, "Aria");
    const monsterId = await createMonster(page, "Ogre", { retainer: { enabled: true, managerid: employerId } });
    const tab = await openActorSheetTab(page, employerId, "hirelings");

    await row(tab, monsterId).locator('[data-action="hirelingDelete"]').click();
    if (await page.evaluate(() => game.settings.get("acks", "confirmDeletion"))) {
      await page.locator('dialog.application button[data-action="yes"]').click();
    }

    await expect(row(tab, monsterId)).toHaveCount(0);
    expect(await storedRetainer(page, monsterId)).toMatchObject({ enabled: true, managerid: null });
  });

  test("happens when its tweak is turned off", async ({ page }) => {
    const employerId = await createCharacter(page, "Aria");
    const monsterId = await createMonster(page, "Ogre", { retainer: { enabled: true, managerid: employerId } });
    const tab = await openActorSheetTab(page, employerId, "hirelings");
    await expect(row(tab, monsterId)).toHaveCount(1);

    await updateActor(page, monsterId, { "system.retainer.enabled": false });

    await expect(row(tab, monsterId)).toHaveCount(0);
    expect((await storedRetainer(page, monsterId)).managerid).toBeNull();
  });
});

test.describe("a hired monster's sheet", () => {
  test("shows its Employer and category with the tweak on only", async ({ page }) => {
    const employerId = await createCharacter(page, "Aria");
    const monsterId = await createMonster(page, "Ogre");
    const header = (await openActorSheet(page, monsterId)).locator(".sheet-header");
    const employer = header.locator('input[id$="-employerName"]');
    const category = header.locator('select[name="system.retainer.category"]');
    await expect(employer).toHaveCount(0);
    await expect(category).toHaveCount(0);

    await updateActor(page, monsterId, { "system.retainer": { enabled: true, managerid: employerId } });

    await expect(employer).toHaveValue("Aria");
    await expect(category).toHaveValue("henchman");
  });

  test("changing the category moves it to the matching list", async ({ page }) => {
    const employerId = await createCharacter(page, "Aria");
    const monsterId = await createMonster(page, "Ogre", { retainer: { enabled: true, managerid: employerId } });
    const tab = await openActorSheetTab(page, employerId, "hirelings");
    const header = (await openActorSheet(page, monsterId)).locator(".sheet-header");

    await enter(page, monsterId, header.locator('select[name="system.retainer.category"]'), "mercenary");

    await expect(row(tab.locator('[data-category="mercenary"]'), monsterId)).toHaveCount(1);
    await expect(tab.locator('[data-category="henchman"]')).toHaveCount(0);
  });
});

test.describe("a monster in the Hirelings lists", () => {
  test("shows dashes where it has no value, and its Experience only if it can earn any", async ({ page }) => {
    const employerId = await createCharacter(page, "Aria");
    const retainer = { enabled: true, managerid: employerId, loyalty: 1, wage: 12.5 };
    const monsterId = await createMonster(page, "Ogre", {
      retainer,
      details: { morale: 1, xp: { value: 0, next: 6000 } },
      scores: { cha: { value: 16 } },
    });
    const fighterId = await createCharacter(page, "Borin", {
      retainer,
      details: { class: "Fighter", level: 2, xp: { value: 2100, next: 4000 } },
    });
    const tab = await openActorSheetTab(page, employerId, "hirelings");

    // the morale is the total its roll adds: 1 stored, 2 from CHA
    const columns = { class: DASH, loyalty: "1", morale: "3", wage: "12.5", level: DASH };
    expect(await readColumns(row(tab, monsterId))).toEqual({ ...columns, "exp-current": DASH, "exp-next": DASH });
    expect(await readColumns(row(tab, fighterId))).toEqual({
      ...columns,
      class: "Fighter",
      morale: "0",
      level: "2",
      "exp-current": "2100",
      "exp-next": "4000",
    });
    await expect(tab).not.toContainText(/undefined|NaN|\[object Object\]/);

    await updateActor(page, monsterId, { "system.canEarnXp": true });

    await expect(row(tab, monsterId).locator(".item__exp-next")).toHaveText("6000");
    expect(await readColumns(row(tab, monsterId))).toEqual({ ...columns, "exp-current": "0", "exp-next": "6000" });
  });

  test("counts in the total wages, by its quantity", async ({ page }) => {
    const employerId = await createCharacter(page, "Aria");
    const monsterId = await createMonster(page, "Ogre", {
      retainer: { enabled: true, managerid: employerId, wage: 12.5 },
    });
    const tab = await openActorSheetTab(page, employerId, "hirelings");
    await expect(tab).toContainText(": 12.5 gp");

    const quantity = row(tab, monsterId).locator('[data-name="system.retainer.quantity"]');
    await quantity.fill("3");
    await quantity.press("Tab");

    await expect(tab).toContainText(": 37.5 gp");
  });

  for (const [action, title] of [
    ["hirelingLoyalty", "Loyalty Check"],
    ["hirelingMorale", "Morale"],
  ]) {
    test(`${action} rolls for the monster`, async ({ page }) => {
      const employerId = await createCharacter(page, "Aria");
      const monsterId = await createMonster(page, "Ogre", { retainer: { enabled: true, managerid: employerId } });
      const tab = await openActorSheetTab(page, employerId, "hirelings");

      await row(tab, monsterId).locator(`[data-action="${action}"]`).click();
      await dialog(page, title).locator("button[data-action]").filter({ hasText: "Roll" }).first().click();

      await expect.poll(() => page.evaluate(() => game.messages.contents.at(-1)?.speaker.alias)).toBe("Ogre");
    });
  }
});
