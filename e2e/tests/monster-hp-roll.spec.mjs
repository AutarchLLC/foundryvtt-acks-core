/* global CONFIG, game */
import { createActor, dialog, expect, latestChatMessage, placeToken, test } from "../support/foundry.mjs";
import { reloadWorld } from "../support/stored-data.mjs";

/** Hit Dice whose every roll lands in MIN_HP–MAX_HP, far from the actor's stored HP of 1. */
const HIT_DICE = { count: 10, die: 8, modifier: 100 };
const MIN_HP = 110;
const MAX_HP = 180;

/**
 * The HP a placed token stores in its delta and shows on its actor.
 * @param {import("@playwright/test").Page} page
 * @param {string} tokenId
 * @returns {Promise<{stored: object|null, shown: {value: number, max: number}}>}
 */
function tokenHp(page, tokenId) {
  return page.evaluate((tokenId) => {
    const token = game.scenes.find((s) => s.tokens.has(tokenId)).tokens.get(tokenId);
    const { value, max } = token.actor.system.hp;
    return { stored: token._source.delta?.system?.hp ?? null, shown: { value, max } };
  }, tokenId);
}

/**
 * @param {import("@playwright/test").Page} page
 * @param {boolean} enabled
 */
function setAutoRoll(page, enabled) {
  return page.evaluate((enabled) => game.settings.set("acks", "autoRollMonsterHP", enabled), enabled);
}

test.describe("roll monster HP", () => {
  test.afterEach(async ({ page }) => {
    await setAutoRoll(page, true);
  });

  const unlinkedActorData = (name, type = "monster") => ({
    name,
    type,
    prototypeToken: { actorLink: false },
    system: { hitDice: HIT_DICE, hp: { value: 1, max: 1 } },
  });

  test("an unlinked monster token gets HP rolled from its Hit Dice, kept after reload", async ({ page }) => {
    await setAutoRoll(page, true);
    const actorId = await createActor(page, unlinkedActorData("Rolled Monster"));
    const tokenId = await placeToken(page, actorId);

    await reloadWorld(page);
    const { stored, shown } = await tokenHp(page, tokenId);
    expect(stored.max).toBeGreaterThanOrEqual(MIN_HP);
    expect(stored.max).toBeLessThanOrEqual(MAX_HP);
    expect(stored.value).toBe(stored.max);
    expect(shown).toEqual({ value: stored.max, max: stored.max });
  });

  test("with the setting off, an unlinked monster token keeps its actor's HP", async ({ page }) => {
    await setAutoRoll(page, false);
    const actorId = await createActor(page, unlinkedActorData("Unrolled Monster"));
    const tokenId = await placeToken(page, actorId);

    expect(await tokenHp(page, tokenId)).toEqual({ stored: null, shown: { value: 1, max: 1 } });
  });

  test("a linked monster token does not roll HP", async ({ page }) => {
    await setAutoRoll(page, true);
    const actorId = await createActor(page, unlinkedActorData("Linked Monster"));
    const tokenId = await placeToken(page, actorId, { token: { actorLink: true } });

    expect((await tokenHp(page, tokenId)).shown).toEqual({ value: 1, max: 1 });
    const actorHp = await page.evaluate((id) => game.actors.get(id)._source.system.hp, actorId);
    expect(actorHp).toMatchObject({ value: 1, max: 1 });
  });

  test("an unlinked character token does not roll HP", async ({ page }) => {
    await setAutoRoll(page, true);
    const actorId = await createActor(page, unlinkedActorData("Unlinked Character", "character"));
    const tokenId = await placeToken(page, actorId);

    expect(await tokenHp(page, tokenId)).toEqual({ stored: null, shown: { value: 1, max: 1 } });
  });
});

/** `CONFIG.Dice.randomUniform` values that roll a die's highest or lowest face (Foundry maps `1 - u` onto the faces) */
const HIGHEST = 0.001;
const LOWEST = 0.999;

/**
 * Roll a monster's HP from the sheet's roll HP action, with every die rolled from a fixed `randomUniform` value.
 * @param {import("@playwright/test").Page} page
 * @param {object} system  Monster system data: `hitDice`, `scores`
 * @param {number} uniform
 * @returns {Promise<{value: number, max: number, messages: number}>} the stored HP and the chat messages posted
 */
async function rollMonsterHp(page, system, uniform) {
  const id = await createActor(page, { name: "Rolled Beast", type: "monster", system });
  return page.evaluate(
    async ({ id, uniform }) => {
      const original = CONFIG.Dice.randomUniform;
      CONFIG.Dice.randomUniform = () => uniform;
      try {
        const actor = game.actors.get(id);
        await actor.rollHP();
        const { value, max } = actor._source.system.hp;
        return { value, max, messages: game.messages.size };
      } finally {
        CONFIG.Dice.randomUniform = original;
      }
    },
    { id, uniform },
  );
}

/**
 * The max HP a monster rolls with every die fixed.
 * @param {import("@playwright/test").Page} page
 * @param {object} hitDice
 * @param {number} uniform
 * @param {number} [con=10]  CON score
 * @returns {Promise<number>}
 */
async function rolledMax(page, hitDice, uniform, con = 10) {
  return (await rollMonsterHp(page, { hitDice, scores: { con: { value: con } } }, uniform)).max;
}

test.describe("Hit Dice roll rules", () => {
  test("the monster roll HP action sets max and current HP without a chat card", async ({ page }) => {
    const result = await rollMonsterHp(page, { hitDice: { count: 2, die: 8, modifier: 2 } }, HIGHEST);
    expect(result).toEqual({ value: 18, max: 18, messages: 0 });
  });

  test("an average-CON monster rolls exactly its stat block", async ({ page }) => {
    expect(await rolledMax(page, { count: 3, die: 8, modifier: 1 }, LOWEST)).toBe(4);
    expect(await rolledMax(page, { count: 3, die: 8, modifier: 1 }, HIGHEST)).toBe(25);
  });

  test("the CON modifier adds to each Hit Die, the modifier once", async ({ page }) => {
    // CON 16: +2 per die. 2 × (8 + 2) + 2
    expect(await rolledMax(page, { count: 2, die: 8, modifier: 2 }, HIGHEST, 16)).toBe(22);
  });

  test("each Hit Die counts as at least 1 with a negative CON modifier", async ({ page }) => {
    // CON 3: −3 per die. 1 − 3 counts as 1 for each of 3 dice
    expect(await rolledMax(page, { count: 3, die: 8, modifier: 0 }, LOWEST, 3)).toBe(3);
  });

  test("the total is at least 1", async ({ page }) => {
    // HD 1-1 rolling a 1
    expect(await rolledMax(page, { count: 1, die: 8, modifier: -1 }, LOWEST)).toBe(1);
  });

  test("a fractional count divides one Hit Die, rounded up", async ({ page }) => {
    expect(await rolledMax(page, { count: 1, divisor: 2, die: 8, modifier: 0 }, HIGHEST)).toBe(4);
    expect(await rolledMax(page, { count: 1, divisor: 2, die: 8, modifier: 0 }, LOWEST)).toBe(1);
    // d6 at 1/4: 6 / 4 = 1.5, rounded up to 2
    expect(await rolledMax(page, { count: 1, divisor: 4, die: 6, modifier: 0 }, HIGHEST)).toBe(2);
  });

  test("the CON modifier adds to a fractional Hit Die after dividing", async ({ page }) => {
    // HD 1/2 on a d8 rolling 8: 4, + 2 for CON 16
    expect(await rolledMax(page, { count: 1, divisor: 2, die: 8, modifier: 0 }, HIGHEST, 16)).toBe(6);
  });

  test("a fractional Hit Die counts as at least 1 with a negative CON modifier", async ({ page }) => {
    // HD 1/2 on a d8 rolling 8: 4, − 3 for CON 3; rolling 1: 1 − 3 counts as 1
    expect(await rolledMax(page, { count: 1, divisor: 2, die: 8, modifier: 0 }, HIGHEST, 3)).toBe(1);
    expect(await rolledMax(page, { count: 1, divisor: 2, die: 8, modifier: 0 }, LOWEST, 3)).toBe(1);
  });

  test("a character's Hit Dice roll adds CON to each Hit Die and posts to chat", async ({ page }) => {
    const id = await createActor(page, {
      name: "Hardy Fighter",
      type: "character",
      system: { hitDice: { count: 3, die: 6, modifier: 1 }, scores: { con: { value: 13 } }, details: { level: 9 } },
    });
    const messagesBefore = await page.evaluate(() => game.messages.size);
    await page.evaluate((uniform) => {
      globalThis.acksOriginalRandomUniform = CONFIG.Dice.randomUniform;
      CONFIG.Dice.randomUniform = () => uniform;
    }, HIGHEST);
    try {
      await page.evaluate((id) => void game.actors.get(id).rollHitDice(), id);
      const rollDialog = dialog(page, "Hit Dice roll");
      await rollDialog.locator('button[data-action="ok"]').click();
      await expect(rollDialog).toBeHidden();
      await expect.poll(() => page.evaluate(() => game.messages.size)).toBe(messagesBefore + 1);
    } finally {
      await page.evaluate(() => (CONFIG.Dice.randomUniform = globalThis.acksOriginalRandomUniform));
    }

    // 3 × (6 + 1) + 1: CON is per die, not CON × level
    const card = await latestChatMessage(page);
    await expect(card).toContainText("Hit Dice roll");
    await expect(card.locator(".dice-total")).toHaveText("22");
  });
});
