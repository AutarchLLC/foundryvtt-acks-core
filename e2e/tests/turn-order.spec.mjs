/* global Combat, canvas, game */
import { createActor, expect, joinWorld, placeToken, test } from "../support/foundry.mjs";

/** A user from the fixture world who is not a GM. */
const PLAYER_USER = "Player";

const FRIENDLY = 1;
const NEUTRAL = 0;
const HOSTILE = -1;

/**
 * @typedef {object} Entry
 * @property {string} name
 * @property {number} [disposition]  The token's disposition; a combatant without one has no token.
 * @property {number|null} [initiative]  6 by default
 * @property {boolean} [outnumbering]
 * @property {string} [id]  By default the ids run against the order of the entries.
 */

/**
 * Create an active combat with one combatant per entry, added in the reverse of the order given.
 * @param {import("@playwright/test").Page} page
 * @param {Entry[]} entries
 * @returns {Promise<string[]>} the combatants as "name (id)", in the order of `entries`
 */
async function createCombat(page, entries) {
  const actorId = await createActor(page, { name: "Creature", type: "monster" });
  const combatants = [];
  const labels = [];
  for (const [index, entry] of entries.entries()) {
    const { name, disposition, initiative = 6, outnumbering = false } = entry;
    const id = (entry.id ?? `combatant${9 - index}`).padEnd(16, "0");
    const tokenId =
      disposition === undefined ? null : await placeToken(page, actorId, { token: { name, disposition } });
    const flags = { acks: { outnumbering } };
    combatants.unshift({ _id: id, name, actorId, tokenId, initiative, flags });
    labels.push(`${name} (${id})`);
  }
  await page.evaluate(async (combatants) => {
    const scene = canvas.scene?.id ?? null;
    const combat = await Combat.implementation.create({ scene, active: true });
    const data = combatants.map((combatant) => ({ ...combatant, sceneId: combatant.tokenId ? scene : null }));
    await combat.createEmbeddedDocuments("Combatant", data, { keepId: true });
  }, combatants);
  return labels;
}

/** The combatants as "name (id)" in turn order, as the given page's client has them. */
const turnOrder = (page) => page.evaluate(() => game.combat.turns.map((c) => `${c.name} (${c.id})`));

/**
 * Sort the combatants from every order they can be in, and return each distinct result. Browsers
 * differ in the order they pass a pair to the comparator, which this stands in for.
 */
const sortedFromEveryOrder = (page) =>
  page.evaluate(() => {
    const permute = (list) =>
      list.length < 2
        ? [list]
        : list.flatMap((item, i) => permute(list.toSpliced(i, 1)).map((others) => [item, ...others]));
    const results = permute(game.combat.combatants.contents).map((order) =>
      order.sort(game.combat.sortCombatantsACKS).map((c) => `${c.name} (${c.id})`),
    );
    return [...new Map(results.map((order) => [order.join(), order])).values()];
  });

/** Each case lists its combatants in the turn order they must have. */
const CASES = {
  "tied hostiles are listed alphabetically": [
    { name: "Balrog A", disposition: HOSTILE },
    { name: "Balrog B", disposition: HOSTILE },
    { name: "Balrog C", disposition: HOSTILE },
  ],
  "tied friendlies are listed alphabetically": [
    { name: "Aria", disposition: FRIENDLY },
    { name: "Borin", disposition: FRIENDLY },
    { name: "Cedric", disposition: FRIENDLY },
  ],
  "friendly and neutral combatants tie by name alone": [
    { name: "Aria", disposition: FRIENDLY },
    { name: "Bystander", disposition: NEUTRAL },
    { name: "Cedric", disposition: FRIENDLY },
  ],
  "tied combatants on the outnumbering side are listed alphabetically": [
    { name: "Orc A", disposition: HOSTILE, outnumbering: true },
    { name: "Orc B", disposition: HOSTILE, outnumbering: true },
    { name: "Orc C", disposition: HOSTILE, outnumbering: true },
  ],
  "a combatant without a token ties as one who is not hostile": [
    { name: "Zombie", disposition: HOSTILE },
    { name: "Aria", disposition: FRIENDLY },
    { name: "Lair action" },
    { name: "Mob" },
    { name: "Nera", disposition: FRIENDLY },
  ],
  "tied combatants with the same name are ordered by id": [
    { name: "Orc", disposition: HOSTILE, id: "aaa" },
    { name: "Orc", disposition: HOSTILE, id: "bbb" },
    { name: "Orc", disposition: HOSTILE, id: "ccc" },
  ],
  "the outnumbered side goes before the outnumbering side on a tie": [
    { name: "Yorick", disposition: FRIENDLY },
    { name: "Zed", disposition: FRIENDLY },
    { name: "Orc A", disposition: HOSTILE, outnumbering: true },
    { name: "Orc B", disposition: HOSTILE, outnumbering: true },
    { name: "Orc C", disposition: HOSTILE, outnumbering: true },
  ],
  "hostiles go first on a tie between equal sides": [
    { name: "Orc", disposition: HOSTILE },
    { name: "Troll", disposition: HOSTILE },
    { name: "Aria", disposition: FRIENDLY },
    { name: "Borin", disposition: FRIENDLY },
  ],
  "combatants without initiative come after those with 0 or less": [
    { name: "Zed", disposition: FRIENDLY, initiative: 3, outnumbering: true },
    { name: "Yorick", disposition: FRIENDLY, initiative: 0 },
    { name: "Xena", disposition: FRIENDLY, initiative: -2 },
    { name: "Orc", disposition: HOSTILE, initiative: null },
    { name: "Aria", disposition: FRIENDLY, initiative: null },
  ],
};

test.describe("turn order", () => {
  for (const [title, entries] of Object.entries(CASES)) {
    test(title, async ({ page }) => {
      const expected = await createCombat(page, entries);
      expect(await sortedFromEveryOrder(page)).toEqual([expected]);
      expect(await turnOrder(page)).toEqual(expected);
    });
  }

  test("a combatant ties with nobody but itself", async ({ page }) => {
    await createCombat(page, [
      { name: "Orc", disposition: HOSTILE },
      { name: "Orc", disposition: HOSTILE, initiative: null },
      { name: "Orc", disposition: HOSTILE, initiative: null },
    ]);
    const signs = await page.evaluate(() => {
      const { turns, sortCombatantsACKS: compare } = game.combat;
      return turns.map((a) => turns.map((b) => Math.sign(compare(a, b))));
    });
    expect(signs).toEqual([
      [0, -1, -1],
      [1, 0, -1],
      [1, 1, 0],
    ]);
  });

  test("a client in another language has the same order", async ({ page, browser }, testInfo) => {
    // Swedish sorts Ä after Z.
    const expected = await createCombat(page, [
      { name: "Aria", disposition: FRIENDLY },
      { name: "Ärla", disposition: FRIENDLY },
      { name: "Zed", disposition: FRIENDLY },
    ]);
    const { baseURL, viewport } = testInfo.project.use;
    const context = await browser.newContext({ baseURL, viewport, locale: "sv-SE" });
    try {
      const player = await context.newPage();
      await joinWorld(player, PLAYER_USER);
      expect(await player.evaluate(() => "Ä".localeCompare("Z")), "the browser sorts in Swedish").toBeGreaterThan(0);
      expect(await turnOrder(player)).toEqual(expected);
    } finally {
      await context.close();
    }
  });
});
