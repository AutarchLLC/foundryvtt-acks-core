/* global Actor, game, Item */
import { createActor, expect, openActorSheet, openActorSheetTab, test } from "../support/foundry.mjs";
import { migrateWorldFrom, readStored, reloadWorld, storeRaw } from "../support/stored-data.mjs";

/**
 * Encumbrance Level and exploration speed of a new character at each carried weight (in sixths of a stone).
 * The character carries one item of 1/6 stone with the weight as its Quantity.
 * @param {import("@playwright/test").Page} page
 * @param {{system?: object, effects?: object[]}} data  Extra character data
 * @param {number[]} weights6
 * @return {Promise<{actorId: string, levels: {weight6: number, level: number, speed: number}[]}>}
 */
function levelsAt(page, data, weights6) {
  return page.evaluate(
    async ({ data, weights6 }) => {
      const actor = await Actor.implementation.create({
        name: "Porter",
        type: "character",
        system: { scores: { str: { value: 10 } }, ...data.system },
        items: [{ name: "Sand", type: "item", system: { weight6: 1, quantity: 0 } }],
        effects: data.effects ?? [],
      });
      const sand = actor.items.getName("Sand");
      const levels = [];
      for (const weight6 of weights6) {
        await sand.update({ "system.quantity": weight6 });
        levels.push({
          weight6,
          level: actor.system.encumbrance.level,
          speed: actor.system.movement.walking.exploration,
        });
      }
      return { actorId: actor.id, levels };
    },
    { data, weights6 },
  );
}

test.describe("character encumbrance", () => {
  test("a character's Encumbrance Level changes at 5, 7, 10 and 20 stone", async ({ page }) => {
    const { levels } = await levelsAt(page, {}, [0, 30, 31, 42, 43, 60, 61, 120, 121]);

    expect(levels).toEqual([
      { weight6: 0, level: 0, speed: 120 },
      { weight6: 30, level: 0, speed: 120 },
      { weight6: 31, level: 1, speed: 90 },
      { weight6: 42, level: 1, speed: 90 },
      { weight6: 43, level: 2, speed: 60 },
      { weight6: 60, level: 2, speed: 60 },
      { weight6: 61, level: 3, speed: 30 },
      { weight6: 120, level: 3, speed: 30 },
      { weight6: 121, level: 4, speed: 0 },
    ]);
  });

  test("the STR modifier adds to the Maximum Load only", async ({ page }) => {
    const { levels } = await levelsAt(page, { system: { scores: { str: { value: 18 } } } }, [43, 138, 139]);

    expect(levels.map(({ level }) => level)).toEqual([2, 3, 4]);
  });

  test("a character's Walking Speed is slowed by the level's share, rounded down", async ({ page }) => {
    const { levels } = await levelsAt(
      page,
      { system: { movement: { walking: { speed: 150 } } } },
      [30, 31, 43, 61, 121],
    );

    expect(levels.map(({ speed }) => speed)).toEqual([150, 112, 75, 37, 0]);
  });

  test("an Active Effect on Normal Load moves every breakpoint, and Normal Load is never stored", async ({ page }) => {
    const houseRule = {
      name: "Sturdy Back",
      system: { changes: [{ key: "system.encumbrance.normalLoad6", type: "add", value: "6" }] },
    };
    // Normal Load 6 stone: Low above 36, Medium above 50.4, High above 72, Overburdened above 144 sixths.
    const { actorId, levels } = await levelsAt(page, { effects: [houseRule] }, [36, 37, 50, 51, 72, 73, 144, 145]);
    expect(levels.map(({ level }) => level)).toEqual([0, 1, 1, 2, 2, 3, 3, 4]);

    const stored = await readStored(page, "Actor", actorId);
    expect(stored.system.encumbrance ?? {}).not.toHaveProperty("normalLoad6");
    expect(await page.evaluate((id) => game.actors.get(id).system.encumbrance.max, actorId)).toBe(24);
  });

  test("the header shows carried weight and Maximum Load, with the level as tooltip", async ({ page }) => {
    const actorId = await createActor(page, {
      name: "Overloaded",
      type: "character",
      system: { scores: { str: { value: 10 } } },
      items: [{ name: "Anvil", type: "item", system: { weight6: 6, quantity: 21 } }],
    });
    const sheet = await openActorSheet(page, actorId);

    const value = sheet.locator(".encumbrance-value");
    await expect(value).toHaveText("21 / 20");
    await expect(value).toHaveAttribute("data-tooltip", "Overburdened");
    await expect(value).toHaveClass(/overburdened/);
  });

  test("a character's Normal Load is shown read-only on the Primary Characteristics tab", async ({ page }) => {
    const actorId = await createActor(page, { name: "Load Fighter", type: "character" });
    const tab = await openActorSheetTab(page, actorId, "primaryCharacteristics");

    const normalLoad = tab.locator(".normal-load");
    await expect(normalLoad.locator(".stone-weight__stones")).toHaveValue("5");
    await expect(normalLoad.locator(".stone-weight__stones")).toBeDisabled();
    await expect(normalLoad.locator(".stone-weight__sixths")).toBeDisabled();
    await expect(normalLoad.locator("input[type=hidden]")).toHaveCount(0);
  });
});

/**
 * Encumbrance Level, Maximum Load and speeds of a new monster at each Encumbrance (in stone). The monster carries
 * one item of 1 stone with the weight as its Quantity.
 * @param {import("@playwright/test").Page} page
 * @param {object} system  Monster system data
 * @param {number[]} stones
 * @return {Promise<{actorId: string, levels: {stones: number, level: number, max: number, speed: number}[]}>}
 */
function monsterLevelsAt(page, system, stones) {
  return page.evaluate(
    async ({ system, stones }) => {
      const actor = await Actor.implementation.create({
        name: "Beast of Burden",
        type: "monster",
        system,
        items: [{ name: "Stone Block", type: "item", system: { weight6: 6, quantity: 0 } }],
      });
      const block = actor.items.getName("Stone Block");
      const levels = [];
      for (const weight of stones) {
        await block.update({ "system.quantity": weight });
        levels.push({
          stones: weight,
          level: actor.system.encumbrance.level,
          max: actor.system.encumbrance.max,
          speed: actor.system.movement.walking.exploration,
        });
      }
      return { actorId: actor.id, levels };
    },
    { system, stones },
  );
}

test.describe("monster encumbrance", () => {
  test("a non-Humanoid monster goes from Unencumbered to Medium to Overburdened", async ({ page }) => {
    // giant tiger beetle: Normal Load 250 stone, Speed 150'
    const system = { encumbrance: { normalLoad6: 250 * 6 }, movement: { walking: { speed: 150 } } };
    const { levels } = await monsterLevelsAt(page, system, [0, 250, 251, 500, 501]);

    expect(levels).toEqual([
      { stones: 0, level: 0, max: 500, speed: 150 },
      { stones: 250, level: 0, max: 500, speed: 150 },
      { stones: 251, level: 2, max: 500, speed: 75 },
      { stones: 500, level: 2, max: 500, speed: 75 },
      { stones: 501, level: 4, max: 500, speed: 0 },
    ]);
  });

  test("a monster that is only Humanoid passes through every level on the character breakpoints", async ({ page }) => {
    // cyclops: Normal Load 90 stone, Speed 90'; Low ends at 1.4 × 90 = 126 stone, as for characters (docs/adr/0009)
    const system = {
      creatureTypes: [{ type: "humanoid", subtype: "" }],
      encumbrance: { normalLoad6: 90 * 6 },
      movement: { walking: { speed: 90 } },
    };
    const { levels } = await monsterLevelsAt(page, system, [90, 100, 126, 127, 180, 200, 360, 361]);

    expect(levels.map(({ stones, level, speed }) => ({ stones, level, speed }))).toEqual([
      { stones: 90, level: 0, speed: 90 },
      { stones: 100, level: 1, speed: 67 },
      { stones: 126, level: 1, speed: 67 },
      { stones: 127, level: 2, speed: 45 },
      { stones: 180, level: 2, speed: 45 },
      { stones: 200, level: 3, speed: 22 },
      { stones: 360, level: 3, speed: 22 },
      { stones: 361, level: 4, speed: 0 },
    ]);
  });

  test("a Humanoid monster with another Creature Type reaches Low at 1.5 times its Normal Load", async ({ page }) => {
    // Normal Load 90 stone, Speed 90': Low up to 135 stone, Medium up to 180, High up to 360
    const system = {
      creatureTypes: [
        { type: "humanoid", subtype: "" },
        { type: "monstrosity", subtype: "" },
      ],
      encumbrance: { normalLoad6: 90 * 6 },
      movement: { walking: { speed: 90 } },
    };
    const { levels } = await monsterLevelsAt(page, system, [90, 91, 135, 136, 180, 181, 360, 361]);

    expect(levels.map(({ stones, level, speed }) => ({ stones, level, speed }))).toEqual([
      { stones: 90, level: 0, speed: 90 },
      { stones: 91, level: 1, speed: 67 },
      { stones: 135, level: 1, speed: 67 },
      { stones: 136, level: 2, speed: 45 },
      { stones: 180, level: 2, speed: 45 },
      { stones: 181, level: 3, speed: 22 },
      { stones: 360, level: 3, speed: 22 },
      { stones: 361, level: 4, speed: 0 },
    ]);
  });

  test("STR moves a monster's Maximum Load by a tenth of its Normal Load per modifier point", async ({ page }) => {
    // mule: Normal Load 20 stone, STR 13 (+1) → 2 × 20 + 2 = 42 stone
    const mule = await monsterLevelsAt(
      page,
      { encumbrance: { normalLoad6: 20 * 6 }, scores: { str: { value: 13 } } },
      [20, 21, 42, 43],
    );
    expect(mule.levels.map(({ level, max }) => ({ level, max }))).toEqual([
      { level: 0, max: 42 },
      { level: 2, max: 42 },
      { level: 2, max: 42 },
      { level: 4, max: 42 },
    ]);

    // dragon turtle: Normal Load 2,300 stone, STR 18 (+3) → 4,600 + 690 (the formula, not the book's 414)
    const turtle = await monsterLevelsAt(
      page,
      { encumbrance: { normalLoad6: 2300 * 6 }, scores: { str: { value: 18 } } },
      [0],
    );
    expect(turtle.levels[0].max).toBe(5290);

    // not rounded: Normal Load 25 stone, STR +1 → 50 + 2.5 = 52.5 stone
    const ox = await monsterLevelsAt(
      page,
      { encumbrance: { normalLoad6: 25 * 6 }, scores: { str: { value: 13 } } },
      [52, 53],
    );
    expect(ox.levels.map(({ level, max }) => ({ level, max }))).toEqual([
      { level: 2, max: 52.5 },
      { level: 4, max: 52.5 },
    ]);
  });

  test("a Humanoid monster's STR adjustment is rounded to the nearest stone, halves towards zero", async ({ page }) => {
    // Normal Load 12 stone, STR +1: 12 / 5 = 2.4 → 2. Normal Load 17.5 stone: +1 → 3.5 → 3; STR 3 (−3) → −10.5 → −10
    const humanoid = [{ type: "humanoid", subtype: "" }];
    const max = async (normalLoad6, str) =>
      (await monsterLevelsAt(page, { creatureTypes: humanoid, encumbrance: { normalLoad6 }, scores: { str } }, [0]))
        .levels[0].max;

    expect(await max(12 * 6, { value: 13 })).toBe(48 + 2);
    expect(await max(105, { value: 13 })).toBe(70 + 3);
    expect(await max(105, { value: 3 })).toBe(70 - 10);
  });

  test("STR below average lowers a monster's Maximum Load, above which it is Overburdened", async ({ page }) => {
    // Normal Load 10 stone, STR 3 (−3): 2 × 10 − 3 = 17 stone
    const { levels } = await monsterLevelsAt(
      page,
      { encumbrance: { normalLoad6: 10 * 6 }, scores: { str: { value: 3 } } },
      [10, 11, 17, 18],
    );

    expect(levels.map(({ level, max }) => ({ level, max }))).toEqual([
      { level: 0, max: 17 },
      { level: 2, max: 17 },
      { level: 2, max: 17 },
      { level: 4, max: 17 },
    ]);
  });

  test("a monster's stored Speed stays as typed when its Encumbrance changes", async ({ page }) => {
    const system = { encumbrance: { normalLoad6: 10 * 6 }, movement: { walking: { speed: 120 } } };
    const { actorId, levels } = await monsterLevelsAt(page, system, [15]);

    expect(levels[0]).toMatchObject({ level: 2, speed: 60 });
    expect((await readStored(page, "Actor", actorId)).system.movement.walking.speed).toBe(120);
  });

  test("weapons add their weight, natural attacks nothing; only Carried Money adds Encumbrance", async ({ page }) => {
    const actorId = await createActor(page, {
      name: "Armed Ogre",
      type: "monster",
      items: [
        { name: "Claw", type: "weapon", system: { weight6: 0 } },
        { name: "Sword", type: "weapon", system: { weight6: 1 } },
        { name: "Gold", type: "money", system: { coppervalue: 100, quantity: 2000, quantitybank: 5000 } },
      ],
    });

    // 1/6 stone sword + 2 stone of carried coins; the 5,000 banked coins weigh nothing
    expect(await page.evaluate((id) => game.actors.get(id).system.encumbrance.value6, actorId)).toBe(13);
  });

  test("a new monster has no Money", async ({ page }) => {
    const actorId = await createActor(page, { name: "Pauper Wolf", type: "monster" });

    expect(
      await page.evaluate((id) => game.actors.get(id).items.filter((i) => i.type === "money").length, actorId),
    ).toBe(0);
  });

  test("the monster sheet has an Inventory tab after Entry, with its items and encumbrance bar", async ({ page }) => {
    const actorId = await createActor(page, {
      name: "Pack Mule",
      type: "monster",
      system: { encumbrance: { normalLoad6: 20 * 6 } },
      items: [
        { name: "Saddlebags", type: "item", system: { weight6: 6, quantity: 25 } },
        { name: "Hoof", type: "weapon", system: { weight6: 0 } },
      ],
    });
    const sheet = await openActorSheet(page, actorId);
    const tabIds = await sheet.locator("nav [data-tab]").evaluateAll((tabs) => tabs.map((t) => t.dataset.tab));
    expect(tabIds.indexOf("inventory")).toBe(tabIds.indexOf("entry") + 1);

    const tab = await openActorSheetTab(page, actorId, "inventory");
    await expect(tab.locator("li[data-item-id]", { hasText: "Saddlebags" })).toBeVisible();
    await expect(tab.locator("li[data-item-id]", { hasText: "Hoof" })).toBeVisible();
    const bar = tab.locator("[data-encumbrance-level]");
    await expect(bar).toHaveAttribute("data-encumbrance-level", "2");
    await expect(bar).toContainText("Medium Encumbrance");
    // a non-Humanoid has no Low or High Encumbrance: only the Medium marker
    await expect(bar.locator("[data-breakpoint]")).toHaveCount(1);
    await expect(bar.locator('[data-breakpoint="mid"]')).toHaveCount(1);
    // the encumbrance bar is on the Inventory tab only
    await expect(sheet.locator("[data-encumbrance-level]")).toHaveCount(1);
  });

  test("the Coins section appears on the monster sheet only when the monster has Money", async ({ page }) => {
    const actorId = await createActor(page, { name: "Dragon", type: "monster" });
    const tab = await openActorSheetTab(page, actorId, "inventory");
    await expect(tab.locator('[data-section="coins"]')).toHaveCount(0);
    await expect(tab.locator('[data-action="itemCreate"][data-type="money"]')).toHaveCount(0);

    // what dropping a Money item from the sidebar on the sheet does
    await page.evaluate(async (id) => {
      const gold = await Item.implementation.create({
        name: "Gold",
        type: "money",
        system: { coppervalue: 100, quantity: 499 },
      });
      await game.actors.get(id).sheet._onDropItem(new DragEvent("drop"), gold);
    }, actorId);
    const coins = tab.locator('[data-section="coins"]');
    await expect(coins).toBeVisible();
    await expect(coins.locator("li[data-item-id]", { hasText: "Gold" })).toBeVisible();
    expect(await page.evaluate((id) => game.actors.get(id).items.getName("Gold").system.quantity, actorId)).toBe(500);
    // only full thousands of coins weigh anything
    await expect(coins.locator(".list-header")).toContainText("(0 stones)");
    await page.evaluate((id) => game.actors.get(id).items.getName("Gold").update({ "system.quantity": 2500 }), actorId);
    await expect(coins.locator(".list-header")).toContainText("(2 stones)");
    await expect(coins.locator('[data-action="itemCreate"][data-type="money"]')).toHaveCount(1);
  });

  test("a monster stores a Normal Load edited on the sheet", async ({ page }) => {
    const actorId = await createActor(page, { name: "Mule", type: "monster" });
    expect((await readStored(page, "Actor", actorId)).system.encumbrance.normalLoad6).toBe(30);

    const tab = await openActorSheetTab(page, actorId, "primaryCharacteristics");
    await tab.locator(".normal-load .stone-weight__stones").fill("20");
    await tab.locator(".normal-load .stone-weight__stones").press("Tab");
    await expect
      .poll(() => page.evaluate((id) => game.actors.get(id).system.encumbrance.normalLoad6, actorId))
      .toBe(120);

    await page.evaluate((id) => game.actors.get(id).sheet.close(), actorId);
    await reloadWorld(page);
    expect((await readStored(page, "Actor", actorId)).system.encumbrance.normalLoad6).toBe(120);
    expect(await page.evaluate((id) => game.actors.get(id).system.encumbrance.level, actorId)).toBe(0);
  });
});

test.describe("encumbrance migration", () => {
  test("a character's stored maximum and forced maximum are deleted", async ({ page }) => {
    const id = "forcedMaxChar001";
    await storeRaw(page, "Actor", [
      {
        _id: id,
        name: "Forced Max",
        type: "character",
        system: { _schemaVersion: 9, scores: { str: { value: 10 } }, encumbrance: { max: 20, forcemax: 30 } },
      },
    ]);

    await migrateWorldFrom(page, 9);
    await reloadWorld(page);

    const stored = await readStored(page, "Actor", id);
    expect(stored.system._schemaVersion).toBeGreaterThanOrEqual(10);
    expect(stored.system.encumbrance ?? {}).not.toHaveProperty("max");
    expect(stored.system.encumbrance ?? {}).not.toHaveProperty("forcemax");
    expect(await page.evaluate((id) => game.actors.get(id).system.encumbrance.max, id)).toBe(20);
  });
});
