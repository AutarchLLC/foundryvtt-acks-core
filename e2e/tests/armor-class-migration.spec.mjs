/* global Actor, foundry, game */
import { expect, test } from "../support/foundry.mjs";
import { migrateWorldFrom, readStored, reloadWorld, storeRaw } from "../support/stored-data.mjs";

/** The schema version before a monster's stat block AC became its base. */
const OLD_VERSION = 23;

const OLD_KEY = "system.ac.value";
const NEW_KEY = "system.ac.base";

/** A 16-character id from a short name, readable in failures. */
const idOf = (name) => name.padEnd(16, "0");

/** A stored effect with one change of the Armor Class for each given phase; null stores no phase. */
const ward = (name, { type = "add", value = 2, phases = ["initial"] } = {}) => ({
  _id: idOf(name),
  name,
  type: "base",
  transfer: true,
  system: { changes: phases.map((phase) => ({ key: OLD_KEY, type, value, ...(phase ? { phase } : {}) })) },
});

/** A stored item that carries such an effect, with a change in every phase. */
const amulet = (name) => ({
  _id: idOf(name),
  name,
  type: "item",
  system: { _schemaVersion: OLD_VERSION, description: "Keep me" },
  effects: [ward(`${name}Fx`, { phases: ["initial", "final", null] })],
});

/** A raw actor with DEX 16 (+2) as the old code stored it. */
const oldActor = (name, type, ac, { version = OLD_VERSION, items = [], effects = [] } = {}) => ({
  _id: idOf(name),
  name,
  type,
  system: { _schemaVersion: version, scores: { dex: { value: 16 } }, ac },
  items,
  effects,
});

const changeKeys = (effect) => effect.system.changes.map(({ key }) => key);

/** Stored AC and loaded total of world actors, by name. */
async function readAC(page, names) {
  const result = {};
  for (const name of names) {
    const { system } = await readStored(page, "Actor", idOf(name));
    const total = await page.evaluate((id) => game.actors.get(id).system.ac.value, idOf(name));
    result[name] = [system.ac, total];
  }
  return result;
}

const createPack = (page, type, name) =>
  page.evaluate(
    async ({ type, name }) => {
      const { CompendiumCollection } = foundry.documents.collections;
      return (await CompendiumCollection.createCompendium({ type, label: name, name })).collection;
    },
    { type, name },
  );

test.describe("armor class migration", () => {
  // from 0 and 17 an earlier migration flushes, so the actors are written once before this one runs
  for (const version of [0, 17, OLD_VERSION]) {
    test(`makes a monster's stored AC its base and drops a character's, from version ${version}`, async ({ page }) => {
      const options = { version };
      await storeRaw(page, "Actor", [
        oldActor("Cat", "monster", { value: 5, mod: 1 }, options),
        oldActor("Slug", "monster", { value: null, mod: 0 }, options),
        oldActor("Edited", "monster", { value: 3 }, options),
        oldActor("Based", "monster", { base: 4, value: 9, mod: 0 }, options),
        oldActor("Fighter", "character", { value: 6, mod: 1 }, options),
      ]);
      await migrateWorldFrom(page, version);
      await reloadWorld(page);

      const expected = {
        Cat: [{ base: 5, mod: 1 }, 8],
        Slug: [{ base: 0, mod: 0 }, 2],
        Edited: [{ base: 3, mod: 0 }, 5],
        Based: [{ base: 4, mod: 0 }, 6],
        Fighter: [{ mod: 1 }, 3],
      };
      expect(await readAC(page, Object.keys(expected))).toEqual(expected);

      // running it again changes nothing
      await page.evaluate(() => game.acks.debug.forceWorldMigration(0));
      expect(await readAC(page, Object.keys(expected))).toEqual(expected);
    });
  }

  test("moves effects applied before the total to the base, and leaves final ones", async ({ page }) => {
    const withEffect = (name, type, options) =>
      oldActor(name, type, { value: 5, mod: 1 }, { effects: [ward(`${name}Fx`, options)] });
    await storeRaw(page, "Actor", [
      withEffect("Added", "monster", {}),
      withEffect("Phaseless", "monster", { phases: [null] }),
      withEffect("Override", "monster", { type: "override", value: 9 }),
      withEffect("Final", "monster", { type: "override", value: 20, phases: ["final"] }),
      withEffect("Hero", "character", {}),
      withEffect("FinalHero", "character", { value: 3, phases: ["final"] }),
    ]);
    await migrateWorldFrom(page, OLD_VERSION);
    await reloadWorld(page);

    // DEX and the modifier add 3 to whatever the base is
    const expected = {
      Added: [NEW_KEY, 10],
      Phaseless: [NEW_KEY, 10],
      Override: [NEW_KEY, 12],
      Final: [OLD_KEY, 20],
      Hero: [NEW_KEY, 5],
      FinalHero: [OLD_KEY, 6],
    };
    const result = {};
    for (const name of Object.keys(expected)) {
      const { effects } = await readStored(page, "Actor", idOf(name));
      const total = await page.evaluate((id) => game.actors.get(id).system.ac.value, idOf(name));
      result[name] = [...changeKeys(effects[0]), total];
    }
    expect(result).toEqual(expected);
  });

  test("covers items, unlinked tokens and world compendiums", async ({ page }) => {
    const actorPack = await createPack(page, "Actor", "old-ac-actors");
    const itemPack = await createPack(page, "Item", "old-ac-items");
    const sceneId = idOf("AcScene");
    const token = (name, actor, delta) => ({ _id: idOf(name), name, actorId: idOf(actor), actorLink: false, delta });
    const system = (ac) => ({ _schemaVersion: OLD_VERSION, ac });
    try {
      const cat = (name) => oldActor(name, "monster", { value: 5, mod: 1 }, { items: [amulet(`${name}Am`)] });
      await storeRaw(page, "Actor", [
        oldActor("Cat", "monster", { value: 5, mod: 1 }),
        oldActor("Fighter", "character", { value: 6, mod: 1 }),
        cat("Worn"),
      ]);
      await storeRaw(page, "Item", [amulet("WorldAm")]);
      await storeRaw(page, "Actor", [cat("Packed")], actorPack);
      await storeRaw(page, "Item", [amulet("PackedAm")], itemPack);
      await storeRaw(page, "Scene", [
        {
          _id: sceneId,
          name: "AC Scene",
          tokens: [
            token("ValueOnly", "Cat", { system: system({ value: 9 }) }),
            token("ModOnly", "Cat", { system: system({ mod: 3 }) }),
            token("Unversioned", "Cat", { system: { ac: { value: 7 } } }),
            token("EffectOnly", "Cat", { effects: [ward("EffectOnlyFx")] }),
            token("ItemOnly", "Cat", { items: [amulet("ItemOnlyAm")] }),
            token("FighterToken", "Fighter", { system: system({ value: 9 }) }),
          ],
        },
      ]);

      await migrateWorldFrom(page, OLD_VERSION);
      await reloadWorld(page);

      const expectAmulet = (item) => {
        expect(item.system.description).toBe("Keep me");
        expect(item.effects.map(changeKeys)).toEqual([[NEW_KEY, OLD_KEY, NEW_KEY]]);
      };
      for (const actor of [
        await readStored(page, "Actor", idOf("Worn")),
        await readStored(page, "Actor", idOf("Packed"), actorPack),
      ]) {
        expect(actor.system.ac, actor.name).toEqual({ base: 5, mod: 1 });
        expectAmulet(actor.items[0]);
      }
      expectAmulet(await readStored(page, "Item", idOf("WorldAm")));
      expectAmulet(await readStored(page, "Item", idOf("PackedAm"), itemPack));

      const { tokens } = await readStored(page, "Scene", sceneId);
      const deltas = Object.fromEntries(tokens.map(({ name, delta }) => [name, delta]));
      expect(deltas.ValueOnly.system.ac).toEqual({ base: 9 });
      expect(deltas.ModOnly.system.ac).toEqual({ mod: 3 });
      expect(deltas.Unversioned.system.ac).toEqual({ base: 7 });
      expect(deltas.EffectOnly.effects.map(changeKeys)).toEqual([[NEW_KEY]]);
      expectAmulet(deltas.ItemOnly.items[0]);
      expect(deltas.FighterToken.system.ac?.value).toBeUndefined();
      expect(deltas.FighterToken.system.ac?.base).toBeUndefined();

      const totals = await page.evaluate(
        (id) => Object.fromEntries(game.scenes.get(id).tokens.map((t) => [t.name, t.actor.system.ac.value])),
        sceneId,
      );
      // DEX adds 2 and the modifier 1 unless overridden; the effect adds 2 for each of its changes
      expect(totals).toEqual({
        ValueOnly: 12,
        ModOnly: 10,
        Unversioned: 10,
        EffectOnly: 10,
        ItemOnly: 14,
        FighterToken: 3,
      });
    } finally {
      await page.evaluate(
        async ({ sceneId, packs }) => {
          await game.scenes.get(sceneId)?.delete();
          for (const id of packs) await game.packs.get(id)?.deleteCompendium();
        },
        { sceneId, packs: [actorPack, itemPack] },
      );
    }
  });

  test("converts bundled monsters on load, and keeps the base once imported", async ({ page }) => {
    const result = await page.evaluate(async () => {
      const pack = game.packs.get("acks.acks-monsters");
      const stored = await foundry.helpers.SocketInterface.dispatch("modifyDocument", {
        type: "Actor",
        action: "get",
        operation: { query: {}, pack: pack.collection },
      });
      const documents = await pack.getDocuments();
      const wrong = stored.result.filter(
        ({ _id, system }) => documents.find((d) => d.id === _id)._source.system.ac.base !== system.ac.value,
      );
      const armored = stored.result.find(({ system }) => system.ac.value === 4);
      const imported = await game.actors.importFromCompendium(pack, armored._id);
      return { count: stored.result.length, wrong: wrong.map(({ name }) => name), id: imported.id };
    });
    expect(result.count).toBeGreaterThan(40);
    expect(result.wrong).toEqual([]);

    // it keeps its old schema version, and writing the total still changes nothing
    await page.evaluate(
      (id) => game.actors.get(id).update({ "system.ac.value": 9, "system.ac.mod": 0 }, { diff: false }),
      result.id,
    );
    expect((await readStored(page, "Actor", result.id)).system.ac).toEqual({ base: 4, mod: 0 });
    await reloadWorld(page);
    expect(await page.evaluate((id) => game.actors.get(id).system.ac.base, result.id)).toBe(4);
  });

  test("old data loads with its AC as a monster's base, `aac` included", async ({ page }) => {
    const bases = await page.evaluate(() =>
      ["monster", "character"].flatMap((type) =>
        [{ _schemaVersion: 23, ac: { value: 5, mod: 1 } }, { aac: { value: 6 } }].map(
          (system) => new Actor.implementation({ name: "Old", type, system }).system.ac.base,
        ),
      ),
    );
    expect(bases).toEqual([5, 6, 0, 0]);
  });
});
