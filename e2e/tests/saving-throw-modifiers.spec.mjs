/* global CONFIG, game */
import { createActor, dialog, expect, latestChatMessage, openActorSheetTab, test } from "../support/foundry.mjs";

/** `CONFIG.Dice.randomUniform` value that rolls a 10 on a d20 (Foundry maps `1 - u` onto the faces) */
const ROLLS_10 = 0.5;

/** Localised Saving Throw names, as in the roll dialog title */
const SAVE_NAMES = { death: "Death", paralysis: "Paralysis", blast: "Blast", spell: "Spells" };

/**
 * Give an actor an item that carries an Active Effect with the given changes.
 * @param {import("@playwright/test").Page} page
 * @param {string} actorId
 * @param {string} name - name of the item and its effect
 * @param {{key: string, type: string, value: number}[]} changes
 * @returns {Promise<void>}
 */
async function addItemWithEffect(page, actorId, name, changes) {
  await page.evaluate(
    async ({ id, name, changes }) => {
      await game.actors
        .get(id)
        .createEmbeddedDocuments("Item", [
          { name, type: "item", effects: [{ name, transfer: true, system: { changes } }] },
        ]);
    },
    { id: actorId, name, changes },
  );
}

/**
 * Click a Saving Throw on the actor's sheet and roll it from the roll dialog, with the d20 fixed at 10.
 * @param {import("@playwright/test").Page} page
 * @param {string} actorId
 * @param {string} category - Saving Throw category, e.g. "death"
 * @param {string} [situational] - situational modifier typed into the roll dialog
 * @returns {Promise<{total: number, modifiers: {label: string, value: string}[]}>} the chat card's total and breakdown
 */
async function makeSavingThrow(page, actorId, category, situational = "") {
  const tab = await openActorSheetTab(page, actorId, "attributes");
  await page.evaluate((uniform) => {
    globalThis.acksOriginalRandomUniform = CONFIG.Dice.randomUniform;
    CONFIG.Dice.randomUniform = () => uniform;
  }, ROLLS_10);
  try {
    await tab.locator(`[data-action="makeSavingThrow"][data-save="${category}"]`).click();
    const rollDialog = dialog(page, `${SAVE_NAMES[category]} Save`);
    if (situational) await rollDialog.locator('input[name="bonus"]').fill(situational);
    await rollDialog.locator('button[data-action="ok"]').click();
    await expect(rollDialog).toBeHidden();
  } finally {
    await page.evaluate(() => {
      CONFIG.Dice.randomUniform = globalThis.acksOriginalRandomUniform;
    });
  }

  const message = await latestChatMessage(page);
  await expect(message).toContainText(`${SAVE_NAMES[category]} Save`);
  const total = Number(await message.locator(".dice-total").textContent());
  const modifiers = await message.locator("[data-roll-modifier]").evaluateAll((items) =>
    items.map((item) => {
      const [label, value] = item.querySelectorAll("span");
      return { label: label.textContent, value: value.textContent };
    }),
  );
  return { total, modifiers };
}

const DEATH_WARD = [{ key: "system.saves.death.mod", type: "add", value: 2 }];

test.describe("saving throw modifiers", () => {
  for (const type of ["character", "monster"]) {
    test(`an effect on the Death modifier changes only the ${type}'s Death roll`, async ({ page }) => {
      const actorId = await createActor(page, { name: `Warded ${type}`, type });

      await addItemWithEffect(page, actorId, "Amulet of Life", DEATH_WARD);

      const death = await makeSavingThrow(page, actorId, "death");
      const paralysis = await makeSavingThrow(page, actorId, "paralysis");
      expect(death.total).toBe(12);
      expect(death.modifiers).toContainEqual({ label: "Amulet of Life", value: "+2" });
      expect(paralysis.total).toBe(10);
      expect(paralysis.modifiers.map((m) => m.label)).not.toContain("Amulet of Life");
    });
  }

  test("one effect's all-saves and per-category changes show as one line", async ({ page }) => {
    const actorId = await createActor(page, { name: "Cursed Cleric", type: "character" });

    await addItemWithEffect(page, actorId, "Grave Charm", [
      { key: "system.save.mod", type: "add", value: -1 },
      { key: "system.saves.death.mod", type: "add", value: 3 },
    ]);

    const death = await makeSavingThrow(page, actorId, "death");
    const blast = await makeSavingThrow(page, actorId, "blast");
    expect(death.total).toBe(12);
    expect(death.modifiers).toEqual([{ label: "Grave Charm", value: "+2" }]);
    expect(blast.total).toBe(9);
    expect(blast.modifiers).toEqual([{ label: "Grave Charm", value: "-1" }]);
  });

  test("a monster adds its WIL, Actor Tweaks and situational modifiers, each on a line", async ({ page }) => {
    const actorId = await createActor(page, {
      name: "Stubborn Ogre",
      type: "monster",
      system: { save: { mod: 1 }, scores: { wis: { value: 16 } } },
    });

    const spell = await makeSavingThrow(page, actorId, "spell", "3");

    expect(spell.total).toBe(16);
    expect(spell.modifiers).toEqual([
      { label: "WIL Modifier", value: "+2" },
      { label: "All Saving Throws Modifier", value: "+1" },
      { label: "Situational Modifier", value: "+3" },
    ]);
  });
});
