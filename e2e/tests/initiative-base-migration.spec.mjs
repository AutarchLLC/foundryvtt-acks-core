/* global Actor, foundry, game */
import { expect, test } from "../support/foundry.mjs";
import { migrateWorldFrom, readStored, reloadWorld, storeRaw } from "../support/stored-data.mjs";

/** The schema version before the typed Initiative Modifier became the base. */
const OLD_VERSION = 24;

const OLD_KEY = "system.initiative.manual";
const NEW_KEY = "system.initiative.base";
const OTHER_KEY = "system.initiative.mod";

/** A 16-character id from a short name, readable in failures. */
const idOf = (name) => name.padEnd(16, "0");

/** A stored effect that adds 3 to the typed modifier and 1 to the other one. */
const haste = (name) => ({
  _id: idOf(name),
  name,
  type: "base",
  transfer: true,
  system: {
    changes: [
      { key: OLD_KEY, type: "add", value: 3, phase: "initial" },
      { key: OTHER_KEY, type: "add", value: 1, phase: "initial" },
    ],
  },
});

/** A stored item that carries such an effect. */
const boots = (name) => ({
  _id: idOf(name),
  name,
  type: "item",
  system: { _schemaVersion: OLD_VERSION, description: "Keep me" },
  effects: [haste(`${name}Fx`)],
});

/** A raw actor with DEX 16 (+2) as the old code stored it. */
const oldActor = (name, type, initiative, { version = OLD_VERSION, items = [], effects = [] } = {}) => ({
  _id: idOf(name),
  name,
  type,
  system: { _schemaVersion: version, scores: { dex: { value: 16 } }, initiative },
  items,
  effects,
});

const changeKeys = (effect) => effect.system.changes.map(({ key }) => key);

/** Stored initiative and loaded total of world actors, by name. */
async function readInitiative(page, names) {
  const result = {};
  for (const name of names) {
    const { system } = await readStored(page, "Actor", idOf(name));
    const total = await page.evaluate((id) => game.actors.get(id).system.initiative.value, idOf(name));
    result[name] = [system.initiative, total];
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

test.describe("initiative base migration", () => {
  test("makes the typed modifier the base, and changes nothing when run again", async ({ page }) => {
    await storeRaw(page, "Actor", [
      oldActor("Hero", "character", { manual: 2, mod: 0 }),
      oldActor("Wolf", "monster", { manual: -3, mod: 1 }),
      oldActor("Based", "monster", { base: 4, manual: 9, mod: 0 }),
    ]);
    await migrateWorldFrom(page, OLD_VERSION);
    await reloadWorld(page);

    const expected = {
      Hero: [{ base: 2, mod: 0 }, 4],
      Wolf: [{ base: -3, mod: 1 }, 0],
      Based: [{ base: 4, mod: 0 }, 6],
    };
    expect(await readInitiative(page, Object.keys(expected))).toEqual(expected);

    // from the start, so the migration that first moved the modifier runs again too
    await page.evaluate(() => game.acks.debug.forceWorldMigration(0));
    expect(await readInitiative(page, Object.keys(expected))).toEqual(expected);
  });

  // 14.2.0 stored the number in `mod`. On the way an earlier migration flushes, so the actors are written once between.
  for (const version of [0, 8]) {
    test(`makes the modifier of 14.2.0 data the base, from version ${version}`, async ({ page }) => {
      const sceneId = idOf("InitScene");
      await storeRaw(page, "Actor", [
        oldActor("Hero", "character", { value: 4, mod: 2 }, { version }),
        oldActor("Wolf", "monster", { value: 0, mod: -2 }, { version }),
      ]);
      await storeRaw(page, "Scene", [
        {
          _id: sceneId,
          name: "Initiative Scene",
          tokens: [{ value: 7, mod: 5 }, { mod: 5 }].map((initiative, index) => ({
            _id: idOf(`WolfToken${index}`),
            name: "WolfToken",
            actorId: idOf("Wolf"),
            actorLink: false,
            delta: { system: { _schemaVersion: version, initiative } },
          })),
        },
      ]);
      await migrateWorldFrom(page, version);
      await reloadWorld(page);

      const expected = { Hero: [{ base: 2, mod: 0 }, 4], Wolf: [{ base: -2, mod: 0 }, 0] };
      expect(await readInitiative(page, Object.keys(expected))).toEqual(expected);
      const { tokens } = await readStored(page, "Scene", sceneId);
      expect(tokens.map(({ delta }) => delta.system.initiative)).toEqual([
        { base: 5, mod: 0 },
        { base: 5, mod: 0 },
      ]);
    });
  }

  test("covers effects, items, unlinked tokens and world compendiums", async ({ page }) => {
    const actorPack = await createPack(page, "Actor", "old-init-actors");
    const itemPack = await createPack(page, "Item", "old-init-items");
    const sceneId = idOf("InitScene");
    const token = (name, delta) => ({ _id: idOf(name), name, actorId: idOf("Wolf"), actorLink: false, delta });
    const system = (initiative) => ({ _schemaVersion: OLD_VERSION, initiative });
    try {
      const worn = (name) =>
        oldActor(name, "monster", { manual: 1, mod: 0 }, { items: [boots(`${name}B`)], effects: [haste(`${name}Fx`)] });
      await storeRaw(page, "Actor", [oldActor("Wolf", "monster", { manual: 1, mod: 0 }), worn("Worn")]);
      await storeRaw(page, "Item", [boots("WorldB")]);
      await storeRaw(page, "Actor", [worn("Packed")], actorPack);
      await storeRaw(page, "Item", [boots("PackedB")], itemPack);
      await storeRaw(page, "Scene", [
        {
          _id: sceneId,
          name: "Initiative Scene",
          tokens: [
            token("ManualOnly", { system: system({ manual: 5 }) }),
            token("ModOnly", { system: system({ mod: 3 }) }),
            token("Unversioned", { system: { initiative: { manual: 6 } } }),
            token("EffectOnly", { effects: [haste("EffectOnlyFx")] }),
            token("ItemOnly", { items: [boots("ItemOnlyB")] }),
          ],
        },
      ]);

      await migrateWorldFrom(page, OLD_VERSION);
      await reloadWorld(page);

      const expectMoved = ({ effects }) => expect(effects.map(changeKeys)).toEqual([[NEW_KEY, OTHER_KEY]]);
      for (const actor of [
        await readStored(page, "Actor", idOf("Worn")),
        await readStored(page, "Actor", idOf("Packed"), actorPack),
      ]) {
        expect(actor.system.initiative, actor.name).toEqual({ base: 1, mod: 0 });
        expectMoved(actor);
        expectMoved(actor.items[0]);
        expect(actor.items[0].system.description).toBe("Keep me");
      }
      expectMoved(await readStored(page, "Item", idOf("WorldB")));
      expectMoved(await readStored(page, "Item", idOf("PackedB"), itemPack));
      // DEX 2, the base 1, and 4 from each of the two effects
      expect((await readInitiative(page, ["Worn"])).Worn[1]).toBe(11);

      const { tokens } = await readStored(page, "Scene", sceneId);
      const deltas = Object.fromEntries(tokens.map(({ name, delta }) => [name, delta]));
      expect(deltas.ManualOnly.system.initiative).toEqual({ base: 5 });
      expect(deltas.ModOnly.system.initiative).toEqual({ mod: 3 });
      expect(deltas.Unversioned.system.initiative).toEqual({ base: 6 });
      expectMoved(deltas.EffectOnly);
      expectMoved(deltas.ItemOnly.items[0]);

      const totals = await page.evaluate(
        (id) => Object.fromEntries(game.scenes.get(id).tokens.map((t) => [t.name, t.actor.system.initiative.value])),
        sceneId,
      );
      expect(totals).toEqual({ ManualOnly: 7, ModOnly: 6, Unversioned: 8, EffectOnly: 7, ItemOnly: 7 });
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

  test("old data loads with its typed modifier as the base, and later data keeps its own", async ({ page }) => {
    const load = (system) =>
      page.evaluate(
        (system) =>
          ["monster", "character"].map((type) => {
            // a copy: loading cleans the data in place
            const data = { name: "Old", type, system: foundry.utils.deepClone(system) };
            const { base, mod } = new Actor.implementation(data).system.initiative;
            return { base, mod };
          }),
        system,
      );
    const both = (initiative) => [initiative, initiative];
    expect(await load({ _schemaVersion: 24, initiative: { manual: 2, mod: 1 } })).toEqual(both({ base: 2, mod: 1 }));
    expect(await load({ initiative: { value: 2, mod: 2 } })).toEqual(both({ base: 2, mod: 0 }));
    // data without a version, such as a macro's, that already has the new fields
    expect(await load({ initiative: { base: 3, mod: 1, value: 4 } })).toEqual(both({ base: 3, mod: 1 }));
  });
});
