/* global foundry, game */
import { createActor, enter, expect, openActorSheet, placeToken, test } from "../support/foundry.mjs";

/**
 * Create a character with DEX 16 (+2 modifier) and no other Armor Class modifier.
 * @param {import("@playwright/test").Page} page
 * @param {string} name
 * @returns {Promise<string>}
 */
function createDexterousCharacter(page, name) {
  return createActor(page, { name, type: "character", system: { scores: { dex: { value: 16 } } } });
}

/**
 * Give a character equipped copies of Equipment compendium entries, in the given order,
 * and read its Armor Class.
 * @param {import("@playwright/test").Page} page
 * @param {string} actorId
 * @param {string[]} itemNames  names of entries in the Equipment compendium
 * @returns {Promise<{value: number, shield: number}>}
 */
function equipFromCompendium(page, actorId, itemNames) {
  return page.evaluate(
    async ({ id, names }) => {
      const pack = game.packs.get("acks.acks-all-equipment");
      const index = await pack.getIndex();
      const items = [];
      for (const name of names) {
        const data = (await pack.getDocument(index.getName(name)._id)).toObject();
        data.system.equipped = true;
        items.push(data);
      }
      const actor = game.actors.get(id);
      await actor.createEmbeddedDocuments("Item", items);
      return { value: actor.system.ac.value, shield: actor.system.ac.shield };
    },
    { id: actorId, names: itemNames },
  );
}

test.describe("armor class", () => {
  // Lamellar Armor AC 5, Leather Armor AC 2, Shield (Metal) AC 1, Heavy Helmet has no AC value.

  test("equipping a Heavy Helmet keeps the AC of armor and shield, in any item order", async ({ page }) => {
    const helmetLast = await createDexterousCharacter(page, "Helmet Last");
    const helmetFirst = await createDexterousCharacter(page, "Helmet First");

    const last = await equipFromCompendium(page, helmetLast, ["Lamellar Armor", "Shield (Metal)", "Heavy Helmet"]);
    const first = await equipFromCompendium(page, helmetFirst, ["Heavy Helmet", "Lamellar Armor", "Shield (Metal)"]);

    expect(last).toEqual({ value: 8, shield: 1 });
    expect(first).toEqual({ value: 8, shield: 1 });
  });

  test("the AC of every equipped armor is added together", async ({ page }) => {
    const actorId = await createDexterousCharacter(page, "Layered Fighter");

    const ac = await equipFromCompendium(page, actorId, ["Leather Armor", "Lamellar Armor"]);

    expect(ac).toEqual({ value: 9, shield: 0 });
  });

  test("equipped armor with an AC of 0 or none adds nothing", async ({ page }) => {
    const actorId = await createDexterousCharacter(page, "Bare Fighter");

    const ac = await page.evaluate(async (id) => {
      const actor = game.actors.get(id);
      await actor.createEmbeddedDocuments("Item", [
        { name: "Zero Armor", type: "armor", system: { type: "light", equipped: true, ac: { value: 0 } } },
        { name: "Blank Armor", type: "armor", system: { type: "light", equipped: true, ac: { value: null } } },
        { name: "Blank Shield", type: "armor", system: { type: "shield", equipped: true, ac: { value: null } } },
      ]);
      return { value: actor.system.ac.value, shield: actor.system.ac.shield };
    }, actorId);

    expect(ac).toEqual({ value: 2, shield: 0 });
  });

  test("unequipping everything leaves DEX and the AC modifier", async ({ page }) => {
    const actorId = await createDexterousCharacter(page, "Unarmored Fighter");
    await equipFromCompendium(page, actorId, ["Lamellar Armor", "Shield (Metal)", "Heavy Helmet"]);

    const ac = await page.evaluate(async (id) => {
      const actor = game.actors.get(id);
      await actor.update({ "system.ac.mod": 1 });
      const updates = actor.items.map((item) => ({ _id: item.id, "system.equipped": false }));
      await actor.updateEmbeddedDocuments("Item", updates);
      return { value: actor.system.ac.value, shield: actor.system.ac.shield };
    }, actorId);

    expect(ac).toEqual({ value: 3, shield: 0 });
  });
});

/**
 * The Armor Class an actor holds: what is stored and what is prepared.
 * @param {import("@playwright/test").Page} page
 * @param {string} id
 */
function readAC(page, id) {
  return page.evaluate((id) => {
    const actor = game.actors.get(id);
    const { base, value } = actor.system.ac;
    return { stored: actor._source.system.ac, base, value };
  }, id);
}

/** Give an actor an Active Effect with one change. */
function addEffect(page, actorId, change) {
  return page.evaluate(
    ({ id, change }) =>
      game.actors
        .get(id)
        .createEmbeddedDocuments("ActiveEffect", [{ name: "Ward", type: "base", system: { changes: [change] } }]),
    { id: actorId, change },
  );
}

/** DEX 16 gives +2. */
const QUICK = { scores: { dex: { value: 16 } } };

/** The same AC data for both types; a character has no base of its own, so it is dropped. */
const AC_CASES = [
  { type: "monster", stored: { base: 5, mod: 1 }, base: 5, value: 8 },
  { type: "character", stored: { mod: 1 }, base: 0, value: 3 },
];

test.describe("armor class data", () => {
  for (const { type, ...expected } of AC_CASES) {
    test(`a ${type}'s total is base + DEX + modifier, and is never stored`, async ({ page }) => {
      const id = await createActor(page, {
        name: `Warded ${type}`,
        type,
        system: { ...QUICK, ac: { base: 5, mod: 1 } },
      });
      expect(await readAC(page, id)).toEqual(expected);

      // saving totals back, alone, with the modifier or as the whole AC, changes nothing
      await page.evaluate(async (id) => {
        const actor = game.actors.get(id);
        await actor.update({ "system.ac.value": actor.system.ac.value });
        await actor.update({ system: { ac: { value: actor.system.ac.value, mod: actor.system.ac.mod } } });
        await actor.update({ "system.ac": actor.system.toObject().ac });
      }, id);
      expect(await readAC(page, id)).toEqual(expected);

      await page.evaluate((id) => game.actors.get(id).update({ "system.ac.base": 6 }), id);
      const change = type === "monster" ? 1 : 0;
      expect((await readAC(page, id)).value).toBe(expected.value + change);
      expect((await readAC(page, id)).stored).toEqual(type === "monster" ? { base: 6, mod: 1 } : { mod: 1 });
    });

    test(`effects change a ${type}'s base before the total and its value after it`, async ({ page }) => {
      const id = await createActor(page, {
        name: `Blessed ${type}`,
        type,
        system: { ...QUICK, ac: { base: 5, mod: 1 } },
      });

      await addEffect(page, id, { key: "system.ac.base", type: "add", value: 2, phase: "initial" });
      expect(await readAC(page, id)).toEqual({ ...expected, base: expected.base + 2, value: expected.value + 2 });

      await addEffect(page, id, { key: "system.ac.value", type: "add", value: 3, phase: "final" });
      expect((await readAC(page, id)).value).toBe(expected.value + 5);

      await addEffect(page, id, { key: "system.ac.value", type: "override", value: 20, phase: "final" });
      expect(await readAC(page, id)).toMatchObject({ stored: expected.stored, value: 20 });
    });
  }

  test("a monster's empty base counts as 0", async ({ page }) => {
    const id = await createActor(page, { name: "Bare Cat", type: "monster", system: { ...QUICK, ac: { base: 5 } } });
    const input = (await openActorSheet(page, id)).locator('input[name="system.ac.base"]');
    await input.fill("");
    await input.press("Tab");
    await expect.poll(() => readAC(page, id)).toEqual({ stored: { base: 0, mod: 0 }, base: 0, value: 2 });
  });

  test("the monster header shows the stored base, not one changed by an effect", async ({ page }) => {
    const id = await createActor(page, { name: "Hazy Cat", type: "monster", system: { ac: { base: 4 } } });
    await addEffect(page, id, { key: "system.ac.base", type: "add", value: 2, phase: "initial" });
    const sheet = await openActorSheet(page, id);
    const input = sheet.locator('input[name="system.ac.base"]');
    await expect(input).toHaveValue("4");
    await expect(input).toHaveAttribute("data-tooltip", "Stat block AC. Total with all modifiers: 6");

    await enter(page, id, sheet.locator('input[name="system.initiative.manual"]'), "2");
    expect((await readAC(page, id)).stored).toEqual({ base: 4, mod: 0 });
    await input.fill("7");
    await input.press("Tab");
    await expect.poll(() => readAC(page, id)).toEqual({ stored: { base: 7, mod: 0 }, base: 9, value: 9 });
  });

  test("the character header, party overview and attack throws show the total", async ({ page }) => {
    const heroId = await createActor(page, {
      name: "Shown Hero",
      type: "character",
      system: { ...QUICK, ac: { mod: 1 } },
      items: [{ name: "Chain", type: "armor", system: { ac: { value: 4 }, type: "medium", equipped: true } }],
      flags: { acks: { party: true } },
    });
    const catId = await createActor(page, {
      name: "Shown Cat",
      type: "monster",
      system: { ...QUICK, ac: { base: 5, mod: 1 } },
    });

    const sheet = await openActorSheet(page, heroId);
    await expect(sheet.locator('input[data-tooltip="Armor Class"]')).toHaveValue("7");

    await page.evaluate(async () => {
      const { default: PartyOverview } = await import("/systems/acks/module/apps/party-overview-app.mjs");
      await new PartyOverview().render({ force: true });
    });
    const overview = page.locator(".party-overview-app");
    await expect(overview.locator('[data-tooltip="Armor Class"]')).toHaveText("7");
    await page.evaluate(() =>
      [...foundry.applications.instances.values()]
        .find((app) => app.element?.classList.contains("party-overview-app"))
        .close({ animate: false }),
    );

    await placeToken(page, catId);
    const label = await page.evaluate(async (id) => {
      const { getTargetLabels } = await import("/systems/acks/module/throw/target-visibility.mjs");
      return getTargetLabels(game.actors.get(id), game.scenes.viewed.tokens.contents[0], 0).shown.target;
    }, heroId);
    expect(label).toContain("AC 8");
  });

  test("saving the total back on an unlinked token changes nothing", async ({ page }) => {
    const id = await createActor(page, { name: "Token Cat", type: "monster", system: { ...QUICK, ac: { base: 5 } } });
    await placeToken(page, id);
    const updateAndRead = (changes) =>
      page.evaluate(
        async ({ id, changes }) => {
          const { actor } = game.scenes.viewed.tokens.find((token) => token.actorId === id);
          await actor.update(changes);
          return { base: actor.system.ac.base, value: actor.system.ac.value };
        },
        { id, changes },
      );
    expect(await updateAndRead({ "system.ac.value": 7 })).toEqual({ base: 5, value: 7 });
    expect(await updateAndRead({ "system.ac.base": 6 })).toEqual({ base: 6, value: 8 });
  });
});
