/* global game */
import { createActor, expect, openActorSheetTab, test } from "../support/foundry.mjs";
import { readStored } from "../support/stored-data.mjs";

const VISUAL_SENSES = ["standard", "acuteVision", "blind", "lightlessVision", "nightVision", "shadowySenses"];
const OTHER_SENSES = [
  "acuteHearing",
  "acuteOlfaction",
  "echolocation",
  "aerialMechanoreception",
  "aquaticMechanoreception",
  "terrestrialMechanoreception",
  "webbedMechanoreception",
];

/**
 * One family of Senses of an actor as the page sees them, after Active Effects.
 * @param {import("@playwright/test").Page} page
 * @param {string} actorId
 * @param {"vision"|"other"} family
 */
function readSenses(page, actorId, family) {
  return page.evaluate(([id, key]) => structuredClone(game.actors.get(id).system.senses[key]), [actorId, family]);
}

/**
 * The sheet row of one Sense.
 * @param {import("@playwright/test").Locator} tab  The Primary Characteristics tab
 * @param {"vision"|"other"} family
 * @param {string} sense
 */
function senseRow(tab, family, sense) {
  return tab.locator(`.senses__table[data-family="${family}"] .senses__row[data-sense="${sense}"]`);
}

test.describe("Visual Senses", () => {
  test("a new creature has only Standard, with no range", async ({ page }) => {
    for (const type of ["character", "monster"]) {
      const id = await createActor(page, { name: `New ${type}`, type });
      const vision = await readSenses(page, id, "vision");
      for (const sense of VISUAL_SENSES) {
        expect(vision[sense], `${type} ${sense}`).toEqual({ enabled: sense === "standard", range: null });
      }

      const stored = await readStored(page, "Actor", id);
      expect(Object.keys(stored.system.senses.vision).sort()).toEqual([...VISUAL_SENSES].sort());

      const tab = await openActorSheetTab(page, id, "primaryCharacteristics");
      await expect(tab.locator('.senses__table[data-family="vision"] .senses__row')).toHaveCount(VISUAL_SENSES.length);
      await expect(senseRow(tab, "vision", "standard")).not.toHaveClass(/senses__row--off/);
      await expect(senseRow(tab, "vision", "blind")).toHaveClass(/senses__row--off/);
    }
  });

  test("a Visual Sense and its range set on the sheet are stored, and an empty range is unlimited", async ({
    page,
  }) => {
    for (const type of ["character", "monster"]) {
      const id = await createActor(page, { name: `Seer ${type}`, type });
      const tab = await openActorSheetTab(page, id, "primaryCharacteristics");
      const row = senseRow(tab, "vision", "lightlessVision");

      await row.locator('input[type="checkbox"]').check();
      await expect(row).not.toHaveClass(/senses__row--off/);
      await row.locator('input[type="number"]').fill("60");
      await row.locator('input[type="number"]').press("Tab");

      await expect(row.locator("label")).toHaveText("Lightless Vision (60')");
      expect((await readStored(page, "Actor", id)).system.senses.vision.lightlessVision).toEqual({
        enabled: true,
        range: 60,
      });

      // The range is kept while the sense is off
      await row.locator('input[type="checkbox"]').uncheck();
      await expect(row).toHaveClass(/senses__row--off/);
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
      const vision = await readSenses(page, id, "vision");
      expect(vision.nightVision).toEqual({ enabled: true, range: 90 });
      expect(vision.standard).toEqual({ enabled: true, range: null });
      expect(vision.acuteVision).toEqual({ enabled: true, range: 120 });

      const stored = (await readStored(page, "Actor", id)).system.senses.vision;
      expect(stored.nightVision).toEqual({ enabled: false, range: 30 });
      expect(stored.acuteVision).toEqual({ enabled: false, range: null });

      const tab = await openActorSheetTab(page, id, "primaryCharacteristics");
      const row = senseRow(tab, "vision", "nightVision");
      await expect(row.locator('input[type="checkbox"]')).not.toBeChecked();
      await expect(row.locator('input[type="number"]')).toHaveValue("30");
      await expect(row.locator("label")).toHaveText("Night Vision (30')");
      await expect(row.locator(".senses__effective")).toHaveText("Night Vision (90')");
      await expect(row).not.toHaveClass(/senses__row--off/);
      await expect(senseRow(tab, "vision", "standard").locator(".senses__effective")).toHaveCount(0);
    }
  });
});

test.describe("Other Senses", () => {
  test("a new creature has no Other Senses, and the sheet lists them all switched off", async ({ page }) => {
    for (const type of ["character", "monster"]) {
      const id = await createActor(page, { name: `Plain ${type}`, type });
      const other = await readSenses(page, id, "other");
      expect(Object.keys(other).sort()).toEqual([...OTHER_SENSES].sort());
      for (const sense of OTHER_SENSES) {
        expect(other[sense], `${type} ${sense}`).toEqual({ enabled: false, range: null });
      }

      const stored = await readStored(page, "Actor", id);
      expect(Object.keys(stored.system.senses.other).sort()).toEqual([...OTHER_SENSES].sort());

      const tab = await openActorSheetTab(page, id, "primaryCharacteristics");
      const table = tab.locator('.senses__table[data-family="other"]');
      await expect(table.locator("thead th").first()).toHaveText("Other Senses");
      await expect(table.locator(".senses__row")).toHaveCount(OTHER_SENSES.length);
      await expect(table.locator(".senses__row--off")).toHaveCount(OTHER_SENSES.length);
      await expect(senseRow(tab, "other", "webbedMechanoreception").locator("label")).toHaveText(
        "Webbed Mechanoreception",
      );
    }
  });

  test("an Other Sense and its range set on the sheet are stored", async ({ page }) => {
    for (const type of ["character", "monster"]) {
      const id = await createActor(page, { name: `Bat ${type}`, type });
      const tab = await openActorSheetTab(page, id, "primaryCharacteristics");
      const row = senseRow(tab, "other", "echolocation");

      // The label switches its own row, not the Visual Sense of the other table
      await row.locator("label").click();
      await expect(row.locator('input[type="checkbox"]')).toBeChecked();
      await expect(row).not.toHaveClass(/senses__row--off/);
      await row.locator('input[type="number"]').fill("60");
      await row.locator('input[type="number"]').press("Tab");

      await expect(row.locator("label")).toHaveText("Echolocation (60')");
      const stored = (await readStored(page, "Actor", id)).system.senses;
      expect(stored.other.echolocation).toEqual({ enabled: true, range: 60 });
      expect(stored.vision.standard).toEqual({ enabled: true, range: null });
    }
  });

  test("Active Effects switch Other Senses and change ranges without storing them", async ({ page }) => {
    for (const type of ["character", "monster"]) {
      const id = await createActor(page, {
        name: `Spider ${type}`,
        type,
        effects: [
          {
            name: "Spider Sense",
            system: {
              changes: [
                { key: "system.senses.other.webbedMechanoreception.enabled", type: "override", value: "true" },
                // An unlimited range is larger than any number, so a downgrade limits it
                { key: "system.senses.other.webbedMechanoreception.range", type: "downgrade", value: "30" },
                { key: "system.senses.other.acuteHearing.enabled", type: "override", value: "true" },
              ],
            },
          },
        ],
      });
      const other = await readSenses(page, id, "other");
      expect(other.webbedMechanoreception).toEqual({ enabled: true, range: 30 });
      expect(other.acuteHearing).toEqual({ enabled: true, range: null });

      const stored = (await readStored(page, "Actor", id)).system.senses.other;
      expect(stored.webbedMechanoreception).toEqual({ enabled: false, range: null });

      const tab = await openActorSheetTab(page, id, "primaryCharacteristics");
      const row = senseRow(tab, "other", "webbedMechanoreception");
      await expect(row.locator('input[type="checkbox"]')).not.toBeChecked();
      await expect(row.locator(".senses__effective")).toHaveText("Webbed Mechanoreception (30')");
      await expect(row).not.toHaveClass(/senses__row--off/);
      await expect(senseRow(tab, "other", "acuteHearing").locator(".senses__effective")).toHaveText("Acute Hearing");
    }
  });
});
