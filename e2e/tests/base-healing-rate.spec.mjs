/* global Actor, CONFIG, Roll, game */
import { createActor, enter, expect, latestChatMessage, openActorSheet, test } from "../support/foundry.mjs";
import { migrateWorldFrom, readStored, reloadWorld, storeRaw } from "../support/stored-data.mjs";

/**
 * The Base Healing Rate an actor holds: what is stored and what is prepared.
 * @param {import("@playwright/test").Page} page
 * @param {string} id
 */
function readBHR(page, id) {
  return page.evaluate((id) => {
    const actor = game.actors.get(id);
    const { manual, proportional, value, mod } = actor.system.hp.bhr;
    return { stored: actor._source.system.hp.bhr, manual, proportional, value, mod: { ...mod } };
  }, id);
}

/**
 * Turn Proportional Healing on or off and re-prepare every actor, as the reload the setting asks for would.
 * @param {import("@playwright/test").Page} page
 * @param {boolean} enabled
 */
function setProportionalHealing(page, enabled) {
  return page.evaluate(async (enabled) => {
    await game.settings.set("acks", "proportionalHealing", enabled);
    for (const actor of game.actors) actor.reset();
  }, enabled);
}

/**
 * Set an actor's maximum Hit Points and return its prepared Base Healing Rate.
 * @param {import("@playwright/test").Page} page
 * @param {string} id
 * @param {number} max
 */
async function bhrAtMaxHP(page, id, max) {
  await page.evaluate(({ id, max }) => game.actors.get(id).update({ "system.hp.max": max }), { id, max });
  return readBHR(page, id);
}

/**
 * Give an actor an item that carries an Active Effect with the given changes.
 * @param {import("@playwright/test").Page} page
 * @param {string} actorId
 * @param {string} name - name of the item and its effect
 * @param {{key: string, type: string, value: number|string}[]} changes
 */
function addItemWithEffect(page, actorId, name, changes) {
  return page.evaluate(
    ({ id, name, changes }) =>
      game.actors
        .get(id)
        .createEmbeddedDocuments("Item", [
          { name, type: "item", effects: [{ name, transfer: true, system: { changes } }] },
        ]),
    { id: actorId, name, changes },
  );
}

test.afterEach(async ({ page }) => {
  await setProportionalHealing(page, false);
});

test.describe("Base Healing Rate data", () => {
  for (const type of ["character", "monster"]) {
    test(`a new ${type} has a Base Healing Rate of 1d3`, async ({ page }) => {
      const id = await createActor(page, { name: `New ${type}`, type });
      const bhr = await readBHR(page, id);
      expect(bhr.stored).toEqual({ manual: "1d3", mod: { multiplier: 1, flat: 0 } });
      expect(bhr.manual).toBe("1d3");
      expect(bhr.value).toBe("1d3");
      expect(bhr.mod).toEqual({ multiplier: 1, flat: 0 });
    });
  }
});

test.describe("Proportional Healing", () => {
  /** Max HP and the Base Healing Rate JJ 401 gives it, around every boundary */
  const TABLE = [
    [-5, "1d2"],
    [0, "1d2"],
    [3, "1d2"],
    [4, "1d3"],
    [9, "1d3"],
    [10, "1d4"],
    [17, "1d6"],
    [24, "1d8"],
    [30, "1d10"],
    [37, "2d6"],
    [50, "2d8"],
    [64, "2d10"],
    [77, "2d12"],
    [90, "3d10"],
    [111, "4d10"],
    [141, "5d10"],
    [170, "5d10"],
    [171, "6d10"],
    [200, "6d10"],
    [201, "7d10"],
    [230, "7d10"],
    [231, "8d10"],
  ];

  for (const type of ["character", "monster"]) {
    test(`a ${type}'s Base Healing Rate follows its max HP`, async ({ page }) => {
      await setProportionalHealing(page, true);
      const id = await createActor(page, { name: `Proportional ${type}`, type });
      for (const [max, expected] of TABLE) {
        const bhr = await bhrAtMaxHP(page, id, max);
        expect({ max, proportional: bhr.proportional, value: bhr.value }).toEqual({
          max,
          proportional: expected,
          value: expected,
        });
      }
    });
  }

  test("a hand-set Base Healing Rate is kept while the rule is on, and comes back when it is off", async ({ page }) => {
    const id = await createActor(page, {
      name: "Patient",
      type: "character",
      system: { hp: { max: 20, bhr: { manual: "2d4" } } },
    });
    expect((await readBHR(page, id)).value).toBe("2d4");

    await setProportionalHealing(page, true);
    expect(await readBHR(page, id)).toMatchObject({ manual: "2d4", proportional: "1d6", value: "1d6" });

    await setProportionalHealing(page, false);
    expect(await readBHR(page, id)).toMatchObject({ manual: "2d4", value: "2d4" });
  });

  test("an Active Effect that raises max HP raises the Base Healing Rate", async ({ page }) => {
    await setProportionalHealing(page, true);
    const id = await createActor(page, { name: "Toughened", type: "character", system: { hp: { max: 20 } } });
    await addItemWithEffect(page, id, "Belt of Vigor", [{ key: "system.hp.max", type: "add", value: 10 }]);
    expect(await readBHR(page, id)).toMatchObject({ proportional: "1d10", value: "1d10" });
  });
});

const DOUBLE = { key: "system.hp.bhr.mod.multiplier", type: "multiply", value: 2 };
const HALF = { key: "system.hp.bhr.mod.multiplier", type: "multiply", value: 0.5 };
const plus = (value) => ({ key: "system.hp.bhr.mod.flat", type: "add", value });

/**
 * Roll an actor's Base Healing Rate with every die showing the given face fraction, and read the chat card.
 * @param {import("@playwright/test").Page} page
 * @param {string} id
 * @param {number} [uniform] - `CONFIG.Dice.randomUniform` value; 0.99 rolls a 1
 * @returns {Promise<{formula: string, total: number, modifiers: {label: string, value: string}[]}>}
 */
async function rollBHR(page, id, uniform = 0.99) {
  await page.evaluate(
    async ({ id, uniform }) => {
      const original = CONFIG.Dice.randomUniform;
      CONFIG.Dice.randomUniform = () => uniform;
      try {
        await game.actors.get(id).rollBHR();
      } finally {
        CONFIG.Dice.randomUniform = original;
      }
    },
    { id, uniform },
  );
  const message = await latestChatMessage(page);
  await expect(message).toContainText("Healing roll");
  const formula = (await message.locator(".dice-formula").textContent()).trim();
  const total = Number(await message.locator(".dice-total").textContent());
  const modifiers = await message.locator("[data-roll-modifier]").evaluateAll((items) =>
    items.map((item) => {
      const [label, value] = item.querySelectorAll("span");
      return { label: label.textContent, value: value.textContent };
    }),
  );
  return { formula, total, modifiers };
}

test.describe("Base Healing Rate modifiers", () => {
  for (const proportional of [false, true]) {
    test(`multiplier and bonus effects apply with Proportional Healing ${proportional ? "on" : "off"}`, async ({
      page,
    }) => {
      await setProportionalHealing(page, proportional);
      // 1d3 either way: the default hand-set formula, or JJ 401 at 9 max HP
      const id = await createActor(page, { name: "Regenerating", type: "character", system: { hp: { max: 9 } } });

      await addItemWithEffect(page, id, "Ring of Regeneration", [DOUBLE]);
      expect((await readBHR(page, id)).value).toBe("1d3 * 2");

      await addItemWithEffect(page, id, "Bandages", [plus(2)]);
      expect(await readBHR(page, id)).toMatchObject({ value: "1d3 * 2 + 2", mod: { multiplier: 2, flat: 2 } });
    });
  }

  test("two doubling effects multiply the Base Healing Rate by 4", async ({ page }) => {
    const id = await createActor(page, { name: "Doubly Blessed", type: "monster" });
    await addItemWithEffect(page, id, "Ring of Regeneration", [DOUBLE]);
    await addItemWithEffect(page, id, "Troll Blood", [DOUBLE]);
    expect(await readBHR(page, id)).toMatchObject({ value: "1d3 * 4", mod: { multiplier: 4 } });
  });

  test("a fractional multiplier rounds the healing down, and a penalty never takes it below 0", async ({ page }) => {
    const id = await createActor(page, { name: "Feverish", type: "character" });
    await addItemWithEffect(page, id, "Squalor", [HALF]);
    expect((await readBHR(page, id)).value).toBe("floor(1d3 * 0.5)");
    expect((await rollBHR(page, id)).total).toBe(0);

    await addItemWithEffect(page, id, "Wound Rot", [plus(-5)]);
    expect((await readBHR(page, id)).value).toBe("max(floor(1d3 * 0.5) - 5, 0)");
    expect((await rollBHR(page, id, 0)).total).toBe(0);
  });

  for (const type of ["character", "monster"]) {
    test(`a ${type}'s healing roll names each effect that changed it`, async ({ page }) => {
      const id = await createActor(page, { name: `Healing ${type}`, type });
      expect(await rollBHR(page, id)).toEqual({ formula: "1d3", total: 1, modifiers: [] });

      await addItemWithEffect(page, id, "Ring of Regeneration", [DOUBLE]);
      await addItemWithEffect(page, id, "Bandages", [plus(2)]);
      expect(await rollBHR(page, id)).toEqual({
        formula: "1d3 * 2 + 2",
        total: 4,
        modifiers: [
          { label: "Ring of Regeneration", value: "×2" },
          { label: "Bandages", value: "+2" },
        ],
      });
    });
  }
});

test.describe("Base Healing Rate on the sheet", () => {
  for (const type of ["character", "monster"]) {
    test(`the ${type} header edits the hand-set Base Healing Rate`, async ({ page }) => {
      const id = await createActor(page, { name: `Edited ${type}`, type });
      const sheet = await openActorSheet(page, id);
      const input = sheet.locator('input[name="system.hp.bhr.manual"]');
      await expect(input).toHaveValue("1d3");
      await expect(input).toBeEditable();
      await expect(sheet.locator('[data-action="rollBaseHealingRate"]')).toContainText("BHR");

      await enter(page, id, input, "2d4+1");

      // a formula that cannot be rolled is rejected
      await input.fill("2d4+");
      await input.press("Tab");
      await expect(page.locator("#notifications .notification.error").last()).toBeVisible();
      expect((await readBHR(page, id)).manual).toBe("2d4+1");

      // a cleared box goes back to 1d3
      await input.fill("");
      await input.press("Tab");
      await expect.poll(async () => (await readBHR(page, id)).manual).toBe("1d3");
    });

    test(`under Proportional Healing the ${type} header shows the Base Healing Rate read-only`, async ({ page }) => {
      await setProportionalHealing(page, true);
      const id = await createActor(page, { name: `Proportional ${type}`, type, system: { hp: { max: 20 } } });
      await addItemWithEffect(page, id, "Bandages", [plus(1)]);
      const sheet = await openActorSheet(page, id);

      await expect(sheet.locator('input[name="system.hp.bhr.manual"]')).toHaveCount(0);
      const box = sheet.locator(".base-healing-rate input");
      await expect(box).toHaveValue("1d6 + 1");
      await expect(box).not.toBeEditable();
      await expect(sheet.locator(".base-healing-rate .form-fields")).toHaveAttribute(
        "data-tooltip",
        "Proportional Healing sets the Base Healing Rate from maximum Hit Points",
      );
    });

    test(`the ${type} header rolls the Base Healing Rate`, async ({ page }) => {
      const id = await createActor(page, { name: `Rolling ${type}`, type });
      const sheet = await openActorSheet(page, id);
      await sheet.locator('[data-action="rollBaseHealingRate"]').click();
      await expect.poll(() => page.evaluate(() => game.messages.size)).toBe(1);
      const message = await latestChatMessage(page);
      await expect(message).toContainText("Healing roll");
      await expect(message.locator(".dice-formula")).toHaveText("1d3");
    });
  }
});

test.describe("Base Healing Rate migration", () => {
  test("a character's derived string resets to 1d3 and a monster keeps its own, after migrating and reloading", async ({
    page,
  }) => {
    await storeRaw(page, "Actor", [
      {
        _id: "bhrCharacter0001",
        name: "Old Character",
        type: "character",
        system: {
          _schemaVersion: 14,
          hp: { value: 20, max: 20, bhr: "1d6" },
          fight: { healingrate: "1d6", cleaves: 2 },
        },
      },
      {
        _id: "bhrMonster000001",
        name: "Old Monster",
        type: "monster",
        system: { _schemaVersion: 14, hp: { value: 20, max: 20, bhr: "2d4" } },
      },
    ]);

    await migrateWorldFrom(page, 14);
    await reloadWorld(page);

    const character = await readStored(page, "Actor", "bhrCharacter0001");
    expect(character.system.hp.bhr).toMatchObject({ manual: "1d3" });
    expect(character.system.fight).not.toHaveProperty("healingrate");
    expect(character.system.fight.cleaves).toBe(2);
    expect((await readBHR(page, "bhrCharacter0001")).value).toBe("1d3");

    const monster = await readStored(page, "Actor", "bhrMonster000001");
    expect(monster.system.hp.bhr).toMatchObject({ manual: "2d4" });
    expect((await readBHR(page, "bhrMonster000001")).value).toBe("2d4");
  });

  test("an old monster loaded without migrating gets its string as the hand-set Base Healing Rate", async ({
    page,
  }) => {
    const bhr = await page.evaluate(() => {
      const monster = new Actor.implementation({
        name: "Compendium Monster",
        type: "monster",
        system: { _schemaVersion: 14, hp: { bhr: "1d4" } },
      });
      const { manual, value } = monster.system.hp.bhr;
      return { manual, value };
    });
    expect(bhr).toEqual({ manual: "1d4", value: "1d4" });
  });

  test("monsters from the ACKS Monsters compendium have a valid Base Healing Rate", async ({ page }) => {
    const bhr = await page.evaluate(async () => {
      const pack = game.packs.get("acks.acks-monsters");
      const index = await pack.getIndex();
      const monster = await pack.getDocument(index.contents[0]._id);
      const { manual, value } = monster.system.hp.bhr;
      return { manual, value, valid: Roll.validate(value) };
    });
    expect(bhr).toMatchObject({ valid: true });
    expect(bhr.value).toBe(bhr.manual);
  });
});
