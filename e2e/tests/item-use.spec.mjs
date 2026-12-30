/* global Actor, game, Item */
import { expect, test } from "../support/foundry.mjs";

/**
 * Create a character with one item and start using it. `used` on the returned handle is the promise of `use()`.
 * @param {import("@playwright/test").Page} page
 * @param {object} item - item creation data
 * @param {object} [options] - options of `use()`
 * @returns {Promise<import("@playwright/test").JSHandle>}
 */
function startUsing(page, item, options = {}) {
  return page.evaluateHandle(
    async ({ item, options }) => {
      const actor = await Actor.implementation.create({ name: "Owner", type: "character", items: [item] });
      const [owned] = actor.items.contents;
      return { owned, used: owned.use(options) };
    },
    { item, options },
  );
}

/** What `use()` resolved to. */
const result = (use) => use.evaluate(({ used }) => used);

/** What each chat message shows: the card of an item, an attack throw or a formula roll. */
const messages = (page) =>
  page.evaluate(() =>
    game.messages.contents.map(({ content }) => {
      if (content.includes("item-card")) return "item card";
      if (content.includes("attack-throw-card")) return "attack throw";
      return content.includes("dice-roll") ? "formula roll" : content;
    }),
  );

test.describe("using an item", () => {
  test("a weapon makes an attack throw", async ({ page }) => {
    const use = await startUsing(page, { name: "Sword", type: "weapon" }, { skipDialog: true });

    expect(await result(use)).toBe(true);
    expect(await messages(page)).toEqual(["attack throw"]);
  });

  test("a weapon is not used when the attack dialog is dismissed", async ({ page }) => {
    const use = await startUsing(page, { name: "Sword", type: "weapon" });
    await page.locator('.attack-throw-dialog [data-action="close"]').first().click();

    expect(await result(use)).toBe(false);
    expect(await messages(page)).toEqual([]);
  });

  test("a spell counts one more cast and posts its card", async ({ page }) => {
    const use = await startUsing(page, { name: "Sleep", type: "spell", system: { cast: 1 } });

    expect(await result(use)).toBe(true);
    expect(await use.evaluate(({ owned }) => owned.system.cast)).toBe(2);
    expect(await messages(page)).toEqual(["item card"]);
  });

  test("a proficiency with a formula rolls it", async ({ page }) => {
    const use = await startUsing(page, { name: "Climbing", type: "ability", system: { roll: "1d20" } });

    expect(await result(use)).toBe(true);
    expect(await messages(page)).toEqual(["formula roll"]);
  });

  for (const item of [
    { name: "Alertness", type: "ability", system: { roll: "" } },
    { name: "Rope", type: "item" },
    { name: "Plate", type: "armor" },
    { name: "Elvish", type: "language" },
    { name: "Gold", type: "money" },
  ]) {
    test(`"${item.name}" (${item.type}) posts its card`, async ({ page }) => {
      const use = await startUsing(page, item);

      expect(await result(use)).toBe(true);
      expect(await messages(page)).toEqual(["item card"]);
    });
  }

  test("a bundle can't be used", async ({ page }) => {
    const use = await startUsing(page, { name: "Starting Kit", type: "bundle" });

    expect(await result(use)).toBe(false);
    expect(await messages(page)).toEqual([]);
  });
});

test("a new item of each type gets that type's default image", async ({ page }) => {
  const images = await page.evaluate(async () => {
    const types = ["item", "weapon", "armor", "spell", "ability", "language", "money", "bundle"];
    const items = await Promise.all(types.map((type) => Item.implementation.create({ name: type, type })));
    const unknown = Item.implementation.getDefaultArtwork({ type: "unknown" });
    return Object.fromEntries([...items.map(({ type, img }) => [type, img]), ["unknown", unknown.img]]);
  });

  expect(images).toEqual({
    item: "systems/acks/assets/default/item.png",
    weapon: "systems/acks/assets/default/weapon.png",
    armor: "systems/acks/assets/default/armor.png",
    spell: "systems/acks/assets/default/spell.png",
    ability: "systems/acks/assets/default/ability.png",
    language: "systems/acks/assets/icons/language.png",
    money: "systems/acks/assets/gold.png",
    bundle: "systems/acks/assets/default/item.png",
    unknown: "systems/acks/assets/default/item.png",
  });
});
