/* global Actor, foundry, game */
import { expect, test } from "../support/foundry.mjs";
import { migrateWorldFrom, readStored, reloadWorld, storeRaw } from "../support/stored-data.mjs";

/** The schema version before morale was split. */
const OLD_VERSION = 20;

const OLD_KEY = "system.details.morale";
const NEW_KEY = "system.details.morale.mod";
const OTHER_KEY = "system.initiative.mod";

/** A 16-character id from a short name, readable in failures. */
const idOf = (name) => name.padEnd(16, "0");

/** A stored effect that adds 1 to its actor's morale and to something else. */
const bless = (name, extra = {}) => ({
  _id: idOf(name),
  name,
  type: "base",
  system: { changes: [OLD_KEY, OTHER_KEY].map((key) => ({ key, type: "add", value: 1, phase: "initial" })) },
  ...extra,
});

/** A stored item that carries such an effect. */
const banner = (name) => ({
  _id: idOf(name),
  name,
  type: "item",
  system: { _schemaVersion: OLD_VERSION, description: "Keep me" },
  effects: [bless(`${name}Fx`, { transfer: true })],
});

/** A raw actor as the old code stored it; without `morale` in the data it has no stored morale. */
const oldActor = (
  name,
  { type = "character", version = OLD_VERSION, cha = 10, items = [], effects = [], ...data },
) => ({
  _id: idOf(name),
  name,
  type,
  system: {
    _schemaVersion: version,
    scores: { cha: { value: cha } },
    details: "morale" in data ? { morale: data.morale } : {},
  },
  items,
  effects,
});

/** Stored morale and loaded total of world actors, by name. */
async function readMorale(page, names) {
  const result = {};
  for (const name of names) {
    const { system } = await readStored(page, "Actor", idOf(name));
    const total = await page.evaluate((id) => game.actors.get(id).system.details.morale.total, idOf(name));
    result[name] = [system.details.morale, total];
  }
  return result;
}

const changeKeys = (effect) => effect.system.changes.map(({ key }) => key);

const createPack = (page, type, name) =>
  page.evaluate(
    async ([type, name]) => {
      const { CompendiumCollection } = foundry.documents.collections;
      return (await CompendiumCollection.createCompendium({ type, label: name, name })).collection;
    },
    [type, name],
  );

test.describe("morale migration", () => {
  // version 2 has an earlier phase, which writes the actors through the current schema first
  for (const version of [OLD_VERSION, 2]) {
    test(`turns the stored morale into the base, from version ${version}`, async ({ page }) => {
      const monster = { type: "monster", version, cha: 16 };
      await storeRaw(page, "Actor", [
        oldActor("Brave", { version, cha: 16, morale: 3 }),
        oldActor("Fearless", { version, morale: null }),
        oldActor("Plain", { version }),
        oldActor("Lion", { ...monster, morale: -2 }),
        oldActor("Golem", { ...monster, morale: null }),
        oldActor("Wolf", monster),
      ]);
      await migrateWorldFrom(page, version);
      await reloadWorld(page);

      const expected = {
        Brave: [{ base: 3 }, 3],
        Fearless: [{ base: null }, null],
        Plain: [{ base: 0 }, 0],
        Lion: [{ base: -2 }, 0],
        Golem: [{ base: null }, null],
        Wolf: [{ base: 0 }, 2],
      };
      expect(await readMorale(page, Object.keys(expected))).toEqual(expected);

      // running it again changes nothing
      await page.evaluate(() => game.acks.debug.forceWorldMigration(0));
      expect(await readMorale(page, Object.keys(expected))).toEqual(expected);
    });
  }

  test("covers effects on actors and items, unlinked tokens and world compendiums", async ({ page }) => {
    const actorPack = await createPack(page, "Actor", "old-brave-actors");
    const itemPack = await createPack(page, "Item", "old-banners");
    const sceneId = idOf("MoraleScene");
    const token = (name, delta) => ({ _id: idOf(name), name, actorId: idOf("Ogre"), actorLink: false, delta });
    const system = (details) => ({ _schemaVersion: OLD_VERSION, details });
    try {
      const blessed = (name) =>
        oldActor(name, { morale: 1, effects: [bless(`${name}Fx`)], items: [banner(`${name}Bn`)] });
      await storeRaw(page, "Actor", [blessed("Blessed"), oldActor("Ogre", { type: "monster", cha: 16, morale: 1 })]);
      await storeRaw(page, "Item", [banner("WorldBn")]);
      await storeRaw(page, "Actor", [blessed("Packed")], actorPack);
      await storeRaw(page, "Item", [banner("PackedBn")], itemPack);
      await storeRaw(page, "Scene", [
        {
          _id: sceneId,
          name: "Morale Scene",
          tokens: [
            token("Own", { system: system({ morale: -3 }), effects: [bless("OwnFx")], items: [banner("OwnBn")] }),
            token("Empty", { system: system({ morale: null }) }),
            token("Other", { system: { _schemaVersion: OLD_VERSION, scores: { cha: { value: 13 } } } }),
            token("EffectOnly", { effects: [bless("EffectOnlyFx")] }),
            token("ItemOnly", { items: [banner("ItemOnlyBn")] }),
          ],
        },
      ]);

      await migrateWorldFrom(page, OLD_VERSION);
      await reloadWorld(page);

      const expectEffects = (effects) => expect(effects.map(changeKeys)).toEqual([[NEW_KEY, OTHER_KEY]]);
      const expectBanner = (item) => {
        expect(item.system.description).toBe("Keep me");
        expectEffects(item.effects);
      };
      for (const actor of [
        await readStored(page, "Actor", idOf("Blessed")),
        await readStored(page, "Actor", idOf("Packed"), actorPack),
      ]) {
        expect(actor.system.details.morale, actor.name).toEqual({ base: 1 });
        expectEffects(actor.effects);
        expectBanner(actor.items[0]);
      }
      expectBanner(await readStored(page, "Item", idOf("WorldBn")));
      expectBanner(await readStored(page, "Item", idOf("PackedBn"), itemPack));
      expect(await readMorale(page, ["Blessed"])).toEqual({ Blessed: [{ base: 1 }, 3] });

      const { tokens } = await readStored(page, "Scene", sceneId);
      const deltas = Object.fromEntries(tokens.map(({ name, delta }) => [name, delta]));
      expect(deltas.Own.system.details.morale).toEqual({ base: -3 });
      expectEffects(deltas.Own.effects);
      expectBanner(deltas.Own.items[0]);
      expect(deltas.Empty.system.details.morale).toEqual({ base: null });
      expect(deltas.Other.system.details?.morale).toBeUndefined();
      expectEffects(deltas.EffectOnly.effects);
      expectBanner(deltas.ItemOnly.items[0]);
      const totals = await page.evaluate(
        (id) =>
          Object.fromEntries(game.scenes.get(id).tokens.map((t) => [t.name, t.actor.system.details.morale.total])),
        sceneId,
      );
      // the CHA modifier is 2, and 1 for the one with its own score; each effect adds 1
      expect(totals).toEqual({ Own: 1, Empty: null, Other: 2, EffectOnly: 4, ItemOnly: 4 });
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
      const wrong = stored.result.filter(({ _id, system }) => {
        const loaded = documents.find((d) => d.id === _id)._source.system.details.morale;
        return loaded.base !== system.details.morale;
      });
      const brave = stored.result.find(({ system }) => system.details.morale === 4);
      const imported = await game.actors.importFromCompendium(pack, brave._id);
      return { count: stored.result.length, wrong: wrong.map(({ name }) => name), id: imported.id };
    });
    expect(result.count).toBeGreaterThan(40);
    expect(result.wrong).toEqual([]);
    expect((await readStored(page, "Actor", result.id)).system.details.morale).toEqual({ base: 4 });
    await reloadWorld(page);
    expect(await page.evaluate((id) => game.actors.get(id).system.details.morale.base, result.id)).toBe(4);
  });

  test("a morale given as a plain value, as old data has it, becomes the base", async ({ page }) => {
    const bases = await page.evaluate(() =>
      ["character", "monster"].flatMap((type) =>
        [2, "3", null, undefined].map((morale) => {
          const data = { name: "Old", type, system: { details: { morale } } };
          return new Actor.implementation(data).toObject().system.details.morale;
        }),
      ),
    );
    const expected = [{ base: 2 }, { base: 3 }, { base: null }, { base: 0 }];
    expect(bases).toEqual([...expected, ...expected]);
  });
});
