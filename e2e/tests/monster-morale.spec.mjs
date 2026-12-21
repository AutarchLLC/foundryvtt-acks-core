/* global game */
import { createActor, expect, openActorSheet, test } from "../support/foundry.mjs";

test.describe("monster morale", () => {
  /**
   * Create a monster and read its morale total and its stored morale.
   * @param {import("@playwright/test").Page} page
   * @param {object} system  System data of the monster
   * @returns {Promise<{total: number, stored: number}>}
   */
  async function morale(page, system) {
    const id = await createActor(page, { name: "Morale Monster", type: "monster", system });
    return page.evaluate((id) => {
      const actor = game.actors.get(id);
      return { total: actor.system.details.morale, stored: actor._source.system.details.morale };
    }, id);
  }

  test("the CHA modifier adds to the stored morale; the stored value is kept", async ({ page }) => {
    expect(await morale(page, { details: { morale: 0 }, scores: { cha: { value: 16 } } })).toEqual({
      total: 2,
      stored: 0,
    });
  });

  test("the morale total is clamped to −6…+4", async ({ page }) => {
    expect((await morale(page, { details: { morale: 3 }, scores: { cha: { value: 18 } } })).total).toBe(4);
    expect((await morale(page, { details: { morale: -5 }, scores: { cha: { value: 3 } } })).total).toBe(-6);
  });

  test("a Mindless monster gets no CHA modifier", async ({ page }) => {
    const result = await morale(page, {
      intelligence: "mindless",
      details: { morale: -1 },
      scores: { cha: { value: 16 } },
    });
    expect(result.total).toBe(-1);
  });

  test("default Attributes leave the morale as stored", async ({ page }) => {
    expect(await morale(page, { details: { morale: -2 } })).toEqual({ total: -2, stored: -2 });
  });

  test("the morale roll adds the morale total", async ({ page }) => {
    const id = await createActor(page, {
      name: "Brave Hound",
      type: "monster",
      system: { details: { morale: 0 }, scores: { cha: { value: 16 } } },
    });

    const formula = await page.evaluate(async (id) => {
      const skipKey = game.settings.get("acks", "skip-dialog-key");
      const roll = await game.actors.get(id).rollMorale({ event: { [skipKey]: true } });
      return roll.formula;
    }, id);

    expect(formula).toBe("2d6 + 2");
  });

  test("the monster header edits the stored morale and shows the total in a tooltip", async ({ page }) => {
    const id = await createActor(page, {
      name: "Proud Lion",
      type: "monster",
      system: { details: { morale: 1 }, scores: { cha: { value: 16 } } },
    });
    const sheet = await openActorSheet(page, id);
    const moraleInput = sheet.locator('input[name="system.details.morale"]');
    await expect(moraleInput).toHaveValue("1");
    await expect(moraleInput).toHaveAttribute("data-tooltip", /: 3$/);

    // Submitting the sheet must not store the derived total back
    await sheet.locator('input[name="system.initiative.manual"]').fill("2");
    await sheet.locator('input[name="system.initiative.manual"]').press("Enter");
    await expect.poll(() => page.evaluate((id) => game.actors.get(id).system.initiative.manual, id)).toBe(2);
    expect(await page.evaluate((id) => game.actors.get(id)._source.system.details.morale, id)).toBe(1);

    await moraleInput.fill("-1");
    await moraleInput.press("Enter");
    await expect.poll(() => page.evaluate((id) => game.actors.get(id)._source.system.details.morale, id)).toBe(-1);
    expect(await page.evaluate((id) => game.actors.get(id).system.details.morale, id)).toBe(1);
  });
});
