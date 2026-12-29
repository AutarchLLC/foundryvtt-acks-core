/* global foundry, game */
import { createActor, expect, test } from "../support/foundry.mjs";
import { readStored } from "../support/stored-data.mjs";

/** The scores built from a base and a modifier, by path under `system`. */
const SCORES = ["ac", "initiative", "details.morale", "retainer.loyalty"];

/** What each score of the actor below adds up to: base 1, modifier 1 where it is stored, DEX and CHA +2. */
const CASES = [
  {
    type: "character",
    values: { ac: 3, initiative: 4, "details.morale": 1, "retainer.loyalty": 1 },
    stored: {
      // a character has no Armor Class base of its own
      ac: { mod: 1 },
      initiative: { base: 1, mod: 1 },
      "details.morale": { base: 1 },
      "retainer.loyalty": { base: 1 },
    },
  },
  {
    type: "monster",
    values: { ac: 4, initiative: 4, "details.morale": 3, "retainer.loyalty": 1 },
    stored: {
      ac: { base: 1, mod: 1 },
      initiative: { base: 1, mod: 1 },
      "details.morale": { base: 1 },
      "retainer.loyalty": { base: 1 },
    },
  },
];

test.describe("Armor Class, Initiative, Morale and Loyalty", () => {
  for (const { type, values, stored } of CASES) {
    test(`have a base, a modifier and a value on a ${type}, and the value is never stored`, async ({ page }) => {
      // a new object each time: Foundry cleans creation data in place
      const score = () => ({ base: 1, mod: 1 });
      const id = await createActor(page, {
        name: `Scored ${type}`,
        type,
        system: {
          scores: { dex: { value: 16 }, cha: { value: 16 } },
          ac: score(),
          initiative: score(),
          details: { morale: score() },
          retainer: { enabled: true, loyalty: score() },
        },
      });

      const parts = await page.evaluate(
        ({ id, paths }) => {
          const { system } = game.actors.get(id);
          return paths.map((path) => {
            const score = foundry.utils.getProperty(system, path);
            return ["base", "mod", "value", "manual", "total"].filter((part) => part in score);
          });
        },
        { id, paths: SCORES },
      );
      expect(parts).toEqual(SCORES.map(() => ["base", "mod", "value"]));

      const read = async () => {
        const { system } = await readStored(page, "Actor", id);
        return page.evaluate(
          ({ id, paths, system }) => {
            const actor = game.actors.get(id);
            const pick = (data) =>
              Object.fromEntries(paths.map((path) => [path, foundry.utils.getProperty(data, path)]));
            const values = Object.entries(pick(actor.system)).map(([path, { value }]) => [path, value]);
            return { values: Object.fromEntries(values), source: pick(actor._source.system), stored: pick(system) };
          },
          { id, paths: SCORES, system },
        );
      };
      expect(await read()).toEqual({ values, source: stored, stored });

      await page.evaluate(
        async ({ id, paths }) => {
          const actor = game.actors.get(id);
          await actor.update(Object.fromEntries(paths.map((path) => [`system.${path}.value`, 9])));
          await actor.update(Object.fromEntries(paths.map((path) => [`system.${path}.value`, 9])), { diff: false });
        },
        { id, paths: SCORES },
      );
      expect(await read()).toEqual({ values, source: stored, stored });
    });
  }
});
