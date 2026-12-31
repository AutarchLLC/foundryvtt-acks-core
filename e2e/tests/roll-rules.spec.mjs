/* global game */
import { createActor, expect, test } from "../support/foundry.mjs";
import { readRollCard, rollCard, rollFixed } from "../support/rolls.mjs";

/** Attributes of 10, which modify nothing. */
const AVERAGE = Object.fromEntries(["str", "int", "wis", "dex", "con", "cha"].map((key) => [key, { value: 10 }]));

const createCharacter = (page, system = {}) =>
  createActor(page, { name: "Aria", type: "character", system: { scores: AVERAGE, ...system } });

const d20 = (result) => [result, 20];
const twoD6 = (first, second) => [
  [first, 6],
  [second, 6],
];

test.describe("Throws succeed on a total at or above the Target Value", () => {
  for (const [name, method, key, system] of [
    ["a Saving Throw", "makeSavingThrow", "death", { saves: { death: { value: 11 } } }],
    ["an adventuring throw", "makeAdventuringThrow", "climb", { adventuring: { climb: 11 } }],
  ]) {
    test(`${name}`, async ({ page }) => {
      const id = await createCharacter(page, system);
      const roll = (result) => rollCard(page, id, method, { args: [key], dice: [d20(result)] });
      expect(await roll(11)).toMatchObject({ total: 11, status: "success" });
      expect(await roll(10)).toMatchObject({ total: 10, status: "failure" });
    });
  }

  test("a natural 1 or 20 on a Saving Throw is not automatic", async ({ page }) => {
    const id = await createCharacter(page, { saves: { death: { value: 1 }, blast: { value: 21 } } });
    expect((await rollCard(page, id, "makeSavingThrow", { args: ["death"], dice: [d20(1)] })).status).toBe("success");
    expect((await rollCard(page, id, "makeSavingThrow", { args: ["blast"], dice: [d20(20)] })).status).toBe("failure");
  });
});

test.describe("an Attribute check", () => {
  for (const [rule, value, natural, status] of [
    ["succeeds at the score", 12, 12, "success"],
    ["fails above the score", 12, 13, "failure"],
    ["succeeds on a natural 1, whatever the score", 0, 1, "success"],
    ["fails on a natural 20, whatever the score", 25, 20, "failure"],
  ]) {
    test(rule, async ({ page }) => {
      const id = await createCharacter(page, { scores: { ...AVERAGE, str: { value } } });
      expect((await rollCard(page, id, "rollCheck", { args: ["str"], dice: [d20(natural)] })).status).toBe(status);
    });
  }
});

test.describe("a proficiency roll", () => {
  for (const [rollType, natural, status] of [
    ["above", 11, "success"],
    ["above", 10, "failure"],
    ["below", 11, "success"],
    ["below", 12, "failure"],
    ["result", 11, null],
  ]) {
    test(`of type "${rollType}" with target 11 that rolls ${natural}: ${status ?? "no outcome"}`, async ({ page }) => {
      const id = await createActor(page, {
        name: "Aria",
        type: "character",
        items: [
          { name: "Tracking", type: "ability", system: { roll: `1d1 + ${natural - 1}`, rollType, rollTarget: 11 } },
        ],
      });
      await page.evaluate((id) => game.actors.get(id).items.getName("Tracking").rollFormula(), id);
      expect(await readRollCard(page)).toMatchObject({ total: natural, status });
    });
  }
});

test.describe("table rolls", () => {
  for (const [dice, details] of [
    [twoD6(1, 1), "Aria is Hostile and attacks"],
    [twoD6(1, 2), "Aria is Unfriendly and may attack"],
    [twoD6(2, 3), "Aria is Unfriendly and may attack"],
    [twoD6(3, 3), "Aria is Neutral and uncertain"],
    [twoD6(4, 5), "Aria is Indifferent and uninterested"],
    [twoD6(6, 6), "Aria is Friendly and helpful"],
  ]) {
    test(`a reaction of ${dice[0][0] + dice[1][0]}: ${details}`, async ({ page }) => {
      expect((await rollCard(page, await createCharacter(page), "rollReaction", { dice })).details).toBe(details);
    });
  }

  test("a reaction total below 2 counts as 2", async ({ page }) => {
    const card = await rollCard(page, await createCharacter(page), "rollReaction", {
      dice: twoD6(1, 1),
      situational: "-4",
    });
    expect(card.details).toBe("Aria is Hostile and attacks");
  });

  for (const [base, dice, details] of [
    [-5, twoD6(1, 1), "Becomes Hostile"],
    [0, twoD6(1, 1), "Becomes Hostile"],
    [0, twoD6(1, 2), "Tenders Resignation"],
    [0, twoD6(2, 4), "Grudging Loyalty"],
    [2, twoD6(3, 4), "Loyal"],
    [2, twoD6(5, 5), "Fanatic Loyalty"],
  ]) {
    test(`Loyalty ${base} rolling ${dice[0][0] + dice[1][0]}: ${details}`, async ({ page }) => {
      const id = await createCharacter(page, { retainer: { enabled: true, loyalty: { base } } });
      expect((await rollCard(page, id, "rollLoyalty", { dice })).details).toBe(details);
    });
  }
});

test("a table total below the lowest result counts as the lowest", async ({ page }) => {
  const results = await page.evaluate(async () => {
    const { describeRoll } = await import("/systems/acks/module/roll/make-roll.mjs");
    const { resolveRoll } = await import("/systems/acks/module/roll/roll-resolution.mjs");
    const table = { "-5": "dead", 1: "dying", 6: "fine" };
    const totals = ["-9", "-5", "0", "1", "7"];
    return Promise.all(
      totals.map(async (formula) => (await resolveRoll(describeRoll({ title: "Table", formula, table }))).tableResult),
    );
  });
  expect(results).toEqual(["dead", "dead", "dead", "dying", "fine"]);
});

test("Morale adds its total to 2d6", async ({ page }) => {
  const id = await createCharacter(page, { details: { morale: { base: -1 } } });
  expect(await rollCard(page, id, "rollMorale", { dice: twoD6(3, 4) })).toMatchObject({ total: 6, status: null });
});

test("Hit Dice add the situational modifier", async ({ page }) => {
  const id = await createCharacter(page, { hitDice: { count: 1, die: 8, modifier: 0 } });
  const card = await rollCard(page, id, "rollHitDice", { dice: [[5, 8]], situational: "2" });
  expect(card.total).toBe(7);
});

test("a Hit Dice roll below 1 counts as 1", async ({ page }) => {
  const id = await createCharacter(page, { hitDice: { count: 1, die: 8, modifier: 0 } });
  const card = await rollCard(page, id, "rollHitDice", { dice: [[2, 8]], situational: "-5" });
  expect(card.total).toBe(-3);
  expect(card.minimumNote).toBe("The minimum is 1");
});

test.describe("an attack throw", () => {
  const HOUSE_RULES = ["exploding20s", "criticalHits"];

  const setHouseRules = (page, enabled) =>
    page.evaluate(
      async ({ all, enabled }) => {
        for (const rule of all) await game.settings.set("acks", rule, enabled.includes(rule));
      },
      { all: HOUSE_RULES, enabled },
    );

  test.afterEach(({ page }) => setHouseRules(page, []));

  /** Attack with a 1d6 sword and no target, so the Target Value is the attack throw, and read the card. */
  async function attack(page, { attackThrow = 10, dice, houseRules = [], damage = "1d6" }) {
    await setHouseRules(page, houseRules);
    const id = await createActor(page, {
      name: "Aria",
      type: "character",
      system: { scores: AVERAGE, attack: { throw: attackThrow } },
      items: [{ name: "Sword", type: "weapon", system: { melee: true, damage: { base: { formula: damage } } } }],
    });
    // makeAttackThrow takes the item, which does not survive the trip into the page
    await page.evaluate((id) => {
      const actor = game.actors.get(id);
      actor.attackWithSword = (options) => actor.makeAttackThrow({ item: actor.items.getName("Sword"), ...options });
    }, id);
    await rollFixed(page, id, "attackWithSword", { dice });
    return page.evaluate(() => {
      const card = document.createElement("div");
      card.innerHTML = game.messages.contents.at(-1).content;
      const [, status] = card.querySelector(".attack-throw-card__outcome").className.match(/outcome--([\w-]+)/);
      const totals = [...card.querySelectorAll(".dice-total")].map((el) => Number(el.textContent));
      const notes = [...card.querySelectorAll(".attack-throw-card__notes li")].map((el) => el.textContent);
      return { status, totals, notes };
    });
  }

  test("hits at the Target Value and misses below it", async ({ page }) => {
    const hit = await attack(page, { dice: [d20(10), [4, 6]] });
    expect(hit).toEqual({ status: "hit", totals: [10, 4], notes: [] });
    expect(await attack(page, { dice: [d20(9)] })).toEqual({ status: "miss", totals: [9], notes: [] });
  });

  test("misses on a natural 1 and hits on a natural 20", async ({ page }) => {
    expect((await attack(page, { attackThrow: -5, dice: [d20(1)] })).status).toBe("auto-miss");
    expect((await attack(page, { attackThrow: 30, dice: [d20(20), [4, 6]] })).status).toBe("auto-hit");
  });

  test("with Exploding 20s, a natural 20 rolls again and is not automatic", async ({ page }) => {
    const houseRules = ["exploding20s"];
    const miss = await attack(page, { houseRules, attackThrow: 30, dice: [d20(20), d20(3)] });
    expect(miss).toMatchObject({ status: "miss", totals: [23] });
    const hit = await attack(page, { houseRules, attackThrow: 30, dice: [d20(20), d20(10), [4, 6]] });
    expect(hit).toMatchObject({ status: "hit", totals: [30, 4] });
  });

  test("changing Exploding 20s while the dialog is open does not affect the attack", async ({ page }) => {
    await setHouseRules(page, []);
    const id = await createActor(page, {
      name: "Aria",
      type: "character",
      system: { scores: AVERAGE, attack: { throw: 30 } },
    });
    await page.evaluate((id) => {
      window.attackOutcome = game.actors.get(id).makeAttackThrow();
    }, id);
    const submit = page.locator('.attack-throw-dialog button[type="submit"]');
    await expect(submit).toBeVisible();
    await setHouseRules(page, ["exploding20s"]);
    await submit.click();
    const formulas = await page.evaluate(async () => {
      const { description, roll } = await window.attackOutcome;
      return [description.attack.formula, roll.formula];
    });
    expect(formulas).toEqual(["1d20", "1d20"]);
  });

  test("with Critical Hits, a hit by 10 or more doubles the damage dice", async ({ page }) => {
    const houseRules = ["criticalHits"];
    const critical = await attack(page, {
      houseRules,
      attackThrow: 5,
      damage: "1d6 + 1",
      dice: [d20(15), [4, 6], [2, 6]],
    });
    expect(critical).toMatchObject({ status: "critical", totals: [15, 7] });
    const hit = await attack(page, { houseRules, attackThrow: 5, damage: "1d6 + 1", dice: [d20(14), [4, 6]] });
    expect(hit).toMatchObject({ status: "hit", totals: [14, 5] });
  });

  test("without Critical Hits, a hit by 10 or more is a plain hit", async ({ page }) => {
    expect(await attack(page, { attackThrow: 5, dice: [d20(15), [4, 6]] })).toMatchObject({
      status: "hit",
      totals: [15, 4],
    });
  });

  test("deals at least 1 damage", async ({ page }) => {
    const { totals, notes } = await attack(page, { damage: "1d6 - 5", dice: [d20(10), [2, 6]] });
    expect(totals).toEqual([10, -3]);
    expect(notes).toEqual(["Damage cannot be reduced below 1: deals 1"]);
  });
});
