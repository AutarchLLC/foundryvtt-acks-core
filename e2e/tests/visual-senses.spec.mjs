/* global game */
import { createActor, expect, openActorSheetTab, test } from "../support/foundry.mjs";
import { readStored } from "../support/stored-data.mjs";

const SENSES = ["standard", "acuteVision", "blind", "lightlessVision", "nightVision", "shadowySenses"];

/**
 * Visual Senses of an actor as the page sees them, after Active Effects.
 * @param {import("@playwright/test").Page} page
 * @param {string} actorId
 */
function readVision(page, actorId) {
  return page.evaluate((id) => structuredClone(game.actors.get(id).system.senses.vision), actorId);
}

test.describe("Visual Senses", () => {
  test("a new creature has only Standard, with no range", async ({ page }) => {
    for (const type of ["character", "monster"]) {
      const id = await createActor(page, { name: `New ${type}`, type });
      const vision = await readVision(page, id);
      for (const sense of SENSES) {
        expect(vision[sense], `${type} ${sense}`).toEqual({ enabled: sense === "standard", range: null });
      }

      const stored = await readStored(page, "Actor", id);
      expect(Object.keys(stored.system.senses.vision).sort()).toEqual([...SENSES].sort());

      const tab = await openActorSheetTab(page, id, "primaryCharacteristics");
      await expect(tab.locator(".vision__row")).toHaveCount(SENSES.length);
      await expect(tab.locator('.vision__row[data-sense="standard"]')).not.toHaveClass(/vision__row--off/);
      await expect(tab.locator('.vision__row[data-sense="blind"]')).toHaveClass(/vision__row--off/);
    }
  });

  test("a Visual Sense and its range set on the sheet are stored, and an empty range is unlimited", async ({
    page,
  }) => {
    for (const type of ["character", "monster"]) {
      const id = await createActor(page, { name: `Seer ${type}`, type });
      const tab = await openActorSheetTab(page, id, "primaryCharacteristics");
      const row = tab.locator('.vision__row[data-sense="lightlessVision"]');

      await row.locator('input[type="checkbox"]').check();
      await expect(row).not.toHaveClass(/vision__row--off/);
      await row.locator('input[type="number"]').fill("60");
      await row.locator('input[type="number"]').press("Tab");

      await expect(row.locator("label")).toHaveText("Lightless Vision (60')");
      expect((await readStored(page, "Actor", id)).system.senses.vision.lightlessVision).toEqual({
        enabled: true,
        range: 60,
      });

      // The range is kept while the sense is off
      await row.locator('input[type="checkbox"]').uncheck();
      await expect(row).toHaveClass(/vision__row--off/);
      expect((await readStored(page, "Actor", id)).system.senses.vision.lightlessVision).toEqual({
        enabled: false,
        range: 60,
      });

      await row.locator('input[type="number"]').fill("");
      await row.locator('input[type="number"]').press("Tab");
      await expect(row.locator("label")).toHaveText("Lightless Vision");
      expect((await readStored(page, "Actor", id)).system.senses.vision.lightlessVision.range).toBeNull();
    }
  });

  test("Active Effects switch Visual Senses and change ranges without storing them", async ({ page }) => {
    for (const type of ["character", "monster"]) {
      const id = await createActor(page, {
        name: `Enchanted ${type}`,
        type,
        system: { senses: { vision: { nightVision: { range: 30 } } } },
        effects: [
          {
            name: "Eyes of the Owl",
            system: {
              changes: [
                { key: "system.senses.vision.nightVision.enabled", type: "override", value: "true" },
                { key: "system.senses.vision.nightVision.range", type: "upgrade", value: "90" },
                // An unlimited range stays unlimited under an upgrade, and a downgrade limits it
                { key: "system.senses.vision.standard.range", type: "upgrade", value: "60" },
                { key: "system.senses.vision.acuteVision.enabled", type: "override", value: "true" },
                { key: "system.senses.vision.acuteVision.range", type: "downgrade", value: "120" },
              ],
            },
          },
        ],
      });
      const vision = await readVision(page, id);
      expect(vision.nightVision).toEqual({ enabled: true, range: 90 });
      expect(vision.standard).toEqual({ enabled: true, range: null });
      expect(vision.acuteVision).toEqual({ enabled: true, range: 120 });

      const stored = (await readStored(page, "Actor", id)).system.senses.vision;
      expect(stored.nightVision).toEqual({ enabled: false, range: 30 });
      expect(stored.acuteVision).toEqual({ enabled: false, range: null });

      const tab = await openActorSheetTab(page, id, "primaryCharacteristics");
      const row = tab.locator('.vision__row[data-sense="nightVision"]');
      await expect(row.locator('input[type="checkbox"]')).not.toBeChecked();
      await expect(row.locator('input[type="number"]')).toHaveValue("30");
      await expect(row.locator("label")).toHaveText("Night Vision (30')");
      await expect(row.locator(".vision__effective")).toHaveText("Night Vision (90')");
      await expect(row).not.toHaveClass(/vision__row--off/);
      await expect(tab.locator('.vision__row[data-sense="standard"] .vision__effective')).toHaveCount(0);
    }
  });
});
