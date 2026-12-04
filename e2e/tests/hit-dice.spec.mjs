/* global Actor, game */
import { createActor, expect, openActorSheet, test } from "../support/foundry.mjs";
import { migrateWorldFrom, readStored, reloadWorld, storeRaw } from "../support/stored-data.mjs";

/**
 * The stored Hit Dice of an actor.
 * @param {import("@playwright/test").Page} page
 * @param {string} id
 * @returns {Promise<THitDice>}
 */
function storedHitDice(page, id) {
  return page.evaluate((id) => game.actors.get(id)._source.system.hitDice, id);
}

test.describe("Hit Dice data", () => {
  test("a new creature has HD 1 on a d8, with 4 of 4 Hit Points", async ({ page }) => {
    for (const type of ["character", "monster"]) {
      const id = await createActor(page, { name: `New ${type}`, type });
      const system = await page.evaluate((id) => game.actors.get(id)._source.system, id);
      expect(system.hitDice).toEqual({ count: 1, divisor: 1, die: 8, modifier: 0 });
      expect(system.hp).toMatchObject({ value: 4, max: 4, temp: 0 });
      expect(system.hp).not.toHaveProperty("hd");
    }
  });

  test("a divisor is accepted only with a count of 1", async ({ page }) => {
    const id = await createActor(page, { name: "Counted Beast", type: "monster" });
    /**
     * Update the Hit Dice and return what is stored and the derived count text.
     * @param {object} changes  Changes to `system.hitDice`
     */
    const tryUpdate = (changes) =>
      page.evaluate(
        async ({ id, changes }) => {
          const actor = game.actors.get(id);
          try {
            await actor.update({ system: { hitDice: changes } });
          } catch {
            // rejected by validation
          }
          const { count, divisor } = actor._source.system.hitDice;
          return { count, divisor, countText: actor.system.hitDice.countText };
        },
        { id, changes },
      );

    expect(await tryUpdate({ count: 1, divisor: 2 })).toEqual({ count: 1, divisor: 2, countText: "1/2" });
    // HD 3 with a divisor means nothing in the rules
    expect(await tryUpdate({ count: 3 })).toEqual({ count: 1, divisor: 2, countText: "1/2" });
    expect(await tryUpdate({ count: 2, divisor: 4 })).toEqual({ count: 1, divisor: 2, countText: "1/2" });
    expect(await tryUpdate({ count: 3, divisor: 1 })).toEqual({ count: 3, divisor: 1, countText: "3" });
    expect(await tryUpdate({ divisor: 2 })).toEqual({ count: 3, divisor: 1, countText: "3" });
  });

  test("a creature cannot be created with a divisor and a count above 1", async ({ page }) => {
    const created = await page.evaluate(async () => {
      try {
        await Actor.implementation.create({
          name: "Impossible Beast",
          type: "monster",
          system: { hitDice: { count: 3, divisor: 2 } },
        });
      } catch {
        // rejected by validation
      }
      return game.actors.getName("Impossible Beast")?.id ?? null;
    });
    expect(created).toBeNull();
  });
});

test.describe("Hit Dice on the sheet", () => {
  for (const type of ["character", "monster"]) {
    test(`the ${type} header edits count, Hit Die and modifier and shows rules notation`, async ({ page }) => {
      const id = await createActor(page, { name: `Edited ${type}`, type });
      const sheet = await openActorSheet(page, id);
      const count = sheet.locator('input[name="system.hitDice.count"]');
      const die = sheet.locator('input[name="system.hitDice.die"]');
      const modifier = sheet.locator('input[name="system.hitDice.modifier"]');
      const notation = sheet.locator(".hit-dice__notation");

      // Wait for each change to be stored: the sheet re-renders after every submit and would drop a value typed meanwhile
      const enter = async (input, value, expected) => {
        await input.fill(value);
        await input.press("Enter");
        await expect.poll(() => storedHitDice(page, id)).toMatchObject(expected);
      };

      await enter(count, "2", { count: 2 });
      await enter(modifier, "2", { count: 2, divisor: 1, die: 8, modifier: 2 });
      await expect(notation).toHaveText("HD 2+2");

      await enter(count, "3", { count: 3 });
      await enter(die, "12", { die: 12 });
      await enter(modifier, "0", { count: 3, divisor: 1, die: 12, modifier: 0 });
      await expect(notation).toHaveText("HD 3 (d12)");

      await enter(count, "1/2", { count: 1, divisor: 2 });
      await expect(count).toHaveValue("1/2");
      await expect(notation).toHaveText("HD 1/2 (d12)");

      await enter(count, "4", { count: 4, divisor: 1 });
      await expect(count).toHaveValue("4");

      for (const invalid of ["1.5", "2/3", "0", "abc"]) {
        await count.fill(invalid);
        await count.press("Enter");
        await expect(page.locator("#notifications .notification.error").last()).toBeVisible();
        expect(await storedHitDice(page, id)).toMatchObject({ count: 4, divisor: 1 });
      }
    });
  }

  test("the Temporary Hit Points input stores hp.temp", async ({ page }) => {
    const id = await createActor(page, { name: "Blessed Fighter", type: "character" });
    const sheet = await openActorSheet(page, id);
    const temp = sheet.locator('input[name="system.hp.temp"]');
    await temp.fill("6");
    await temp.press("Enter");
    await expect.poll(() => page.evaluate((id) => game.actors.get(id)._source.system.hp.temp, id)).toBe(6);
  });
});

test.describe("Hit Dice migration", () => {
  /** Old Hit Dice formulas and the Hit Dice migration 13 makes of them */
  const CASES = [
    ["2d8+2", { count: 2, divisor: 1, die: 8, modifier: 2 }],
    ["1d8-1", { count: 1, divisor: 1, die: 8, modifier: -1 }],
    ["3d12", { count: 3, divisor: 1, die: 12, modifier: 0 }],
    ["1d4", { count: 1, divisor: 1, die: 4, modifier: 0 }],
    ["1", { count: 1, divisor: 1, die: 8, modifier: 0 }],
  ];
  const actorId = (index) => `hitDiceActor${String(index).padStart(4, "0")}`;

  test("old Hit Dice formulas become count, Hit Die and modifier after migrating and reloading", async ({ page }) => {
    await storeRaw(
      page,
      "Actor",
      CASES.map(([hd], index) => ({
        _id: actorId(index),
        name: `Old HD ${hd}`,
        type: index % 2 ? "character" : "monster",
        system: { _schemaVersion: 12, hp: { hd, value: 7, max: 9, bhr: "1d3" } },
      })),
    );

    await migrateWorldFrom(page, 12);
    await reloadWorld(page);

    for (const [index, [, hitDice]] of CASES.entries()) {
      const stored = await readStored(page, "Actor", actorId(index));
      expect(stored.system.hitDice).toEqual(hitDice);
      expect(stored.system.hp).not.toHaveProperty("hd");
      expect(stored.system.hp).toMatchObject({ value: 7, max: 9 });
      expect(await storedHitDice(page, actorId(index))).toEqual(hitDice);
    }
  });
});
