/* global Combat, canvas, foundry, game */
import { createActor, expect, joinWorld, placeToken, test } from "../support/foundry.mjs";

/**
 * Create a round 1 combat with one combatant per entry. A higher `base` wins initiative.
 * @param {import("@playwright/test").Page} page
 * @param {{name: string, base?: number, hidden?: boolean, tokenless?: boolean}[]} entries
 * @returns {Promise<string[]>} combatant ids, in the order of `entries`
 */
async function createCombat(page, entries) {
  const combatants = [];
  for (const { name, base = 0, hidden = false, tokenless = false } of entries) {
    const actorId = await createActor(page, { name, type: "monster", system: { initiative: { base } } });
    const tokenId = tokenless ? null : await placeToken(page, actorId, { token: { name, hidden } });
    combatants.push({ actorId, tokenId, hidden });
  }
  return page.evaluate(async (combatants) => {
    const scene = canvas.scene.id;
    const combat = await Combat.implementation.create({ scene, active: true });
    const ids = [];
    for (const { actorId, tokenId, hidden } of combatants) {
      const data = tokenId ? { actorId, tokenId, sceneId: scene, hidden } : { actorId };
      const [created] = await combat.createEmbeddedDocuments("Combatant", [data]);
      ids.push(created.id);
    }
    await combat.setFlag("acks", "initDone", true);
    await combat.update({ round: 1, turn: 0 });
    return ids;
  }, combatants);
}

test.describe("Combat#rollInitiative", () => {
  test("the turn is set by the time it resolves", async ({ page }) => {
    const ids = await createCombat(page, [{ name: "Slow" }, { name: "Middle", base: 20 }, { name: "Fast", base: 40 }]);
    const result = await page.evaluate(async (ids) => {
      // the winner is surprised, so round 1 opens with the next one
      await game.combat.combatants.get(ids[2]).actor.toggleStatusEffect("surprised", { active: true });
      await game.combat.update({ turn: 2 });
      const returned = await game.combat.rollInitiative(ids);
      return { same: returned === game.combat, turn: game.combat.turn, current: game.combat.combatant.name };
    }, ids);
    expect(result).toEqual({ same: true, turn: 1, current: "Middle" });
  });

  test("only a hidden combatant's roll is whispered to the GM", async ({ page }) => {
    const ids = await createCombat(page, [{ name: "Lurker", hidden: true }, { name: "Guard" }]);
    const whispered = await page.evaluate(async (ids) => {
      await game.combat.rollInitiative(ids);
      return Object.fromEntries(game.messages.map((m) => [m.speaker.alias, m.whisper.length > 0]));
    }, ids);
    expect(whispered).toEqual({ Lurker: true, Guard: false });
  });

  test("a player's chat does not list a hidden combatant's roll, and still plays the dice sound", async ({
    page,
    browser,
  }, testInfo) => {
    const ids = await createCombat(page, [{ name: "Lurker", hidden: true }, { name: "Guard" }]);
    const { baseURL, viewport } = testInfo.project.use;
    const context = await browser.newContext({ baseURL, viewport });
    try {
      const player = await context.newPage();
      await joinWorld(player, "Player");
      await page.evaluate((ids) => game.combat.rollInitiative(ids), ids);
      await player.waitForFunction(() => game.messages.size === 2);

      const messages = await player.evaluate(() =>
        Object.fromEntries(
          game.messages.map((m) => [m.speaker.alias, { id: m.id, visible: m.visible, hasSound: !!m.sound }]),
        ),
      );
      expect(messages.Lurker).toMatchObject({ visible: false, hasSound: false });
      expect(messages.Guard).toMatchObject({ visible: true, hasSound: true });
      const entry = (id) => player.locator(`#chat .chat-log li[data-message-id="${id}"]`);
      await expect(entry(messages.Guard.id)).toHaveCount(1);
      await expect(entry(messages.Lurker.id)).toHaveCount(0);
    } finally {
      await context.close();
    }
    expect(await page.evaluate(() => game.messages.every((m) => m.visible))).toBe(true);
  });

  test("it accepts Foundry's options", async ({ page }) => {
    const ids = await createCombat(page, [{ name: "One" }, { name: "Two", base: 20 }]);
    const result = await page.evaluate(async ([one, two]) => {
      await game.combat.update({ turn: 1 });
      await game.combat.rollInitiative([one, two], {
        formula: "7",
        messageMode: "gm",
        messageOptions: { flavor: "Custom flavor" },
        updateTurn: false,
      });
      return {
        initiative: game.combat.combatants.map((c) => c.initiative),
        turn: game.combat.turn,
        whispered: game.messages.map((m) => m.whisper.length > 0),
        flavors: game.messages.map((m) => m.flavor),
        flagged: game.messages.map((m) => m.getFlag("core", "initiativeRoll")),
      };
    }, ids);
    expect(result).toEqual({
      initiative: [7, 7],
      turn: 1,
      whispered: [true, true],
      flavors: ["Custom flavor", "Custom flavor"],
      flagged: [true, true],
    });
  });

  test("unknown combatants are skipped, and rolling nobody changes nothing", async ({ page }) => {
    const [first] = await createCombat(page, [{ name: "One" }, { name: "Two" }]);
    const result = await page.evaluate(async (first) => {
      const unknown = foundry.utils.randomID();
      await game.combat.update({ turn: 1 });
      await game.combat.rollInitiative(unknown);
      const untouched = { turn: game.combat.turn, messages: game.messages.size };
      await game.combat.rollInitiative([unknown, first]);
      return { untouched, rolled: game.combat.combatants.get(first).initiative !== null };
    }, first);
    expect(result).toEqual({ untouched: { turn: 1, messages: 0 }, rolled: true });
  });

  test("a combatant without a token is rolled, and combat can begin with one", async ({ page }) => {
    const ids = await createCombat(page, [{ name: "Guard" }, { name: "Voice", tokenless: true }]);
    const result = await page.evaluate(async (ids) => {
      await game.combat.rollInitiative(ids);
      return {
        rolled: game.combat.combatants.map((c) => c.initiative !== null),
        speakers: game.messages.map((m) => m.speaker.alias).sort(),
        locked: game.combat.getFlag("acks", "lock-turns"),
      };
    }, ids);
    expect(result).toEqual({ rolled: [true, true], speakers: ["Guard", "Voice"], locked: false });

    await page.evaluate(() => game.combat.startCombat());
    const matrix = page.locator(".surprise-matrix-app");
    await expect(matrix).toBeVisible();
    await matrix.locator('.window-header [data-action="close"]').click();
    await expect(matrix).toHaveCount(0);
  });

  test("a failed roll does not leave the turn order locked", async ({ page }) => {
    const ids = await createCombat(page, [{ name: "One" }]);
    const result = await page.evaluate(async (ids) => {
      const failed = await game.combat.rollInitiative(ids, { formula: "1d6 + nonsense" }).then(
        () => false,
        () => true,
      );
      return { failed, locked: game.combat.getFlag("acks", "lock-turns") ?? false };
    }, ids);
    expect(result).toEqual({ failed: true, locked: false });
  });

  test("a group shares one roll and one message, also when the total is below 1", async ({ page }) => {
    const ids = await createCombat(page, [
      { name: "Zombie A", base: -20 },
      { name: "Zombie B", base: -20 },
      { name: "Zombie C", base: -20 },
    ]);
    const result = await page.evaluate(async (ids) => {
      const tokens = canvas.scene.tokens.map((t) => t.id);
      await game.combat.setFlag("acks", "groups", [{ initiative: -1, initiativeBonus: -20, tokens }]);
      await game.combat.rollInitiative(ids);
      const values = game.combat.combatants.map((c) => c.initiative);
      return {
        distinct: new Set(values).size,
        inRange: values[0] >= -19 && values[0] <= -14,
        messages: game.messages.size,
      };
    }, ids);
    expect(result).toEqual({ distinct: 1, inRange: true, messages: 1 });
  });
});
