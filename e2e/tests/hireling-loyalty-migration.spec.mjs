/* global foundry, game */
import { expect, test } from "../support/foundry.mjs";
import { migrateWorldFrom, readStored, reloadWorld, storeRaw } from "../support/stored-data.mjs";

/** The schema version before loyalty was split. */
const OLD_VERSION = 19;

const OLD_KEY = "system.retainer.loyalty";
const NEW_KEY = "system.retainer.loyalty.mod";
const OTHER_KEY = "system.initiative.mod";

/** A 16-character id from a short name, readable in failures. */
const idOf = (name) => name.padEnd(16, "0");

/** A stored effect that adds 1 to its actor's loyalty and to something else. */
const oath = (name, extra = {}) => ({
  _id: idOf(name),
  name,
  type: "base",
  system: { changes: [OLD_KEY, OTHER_KEY].map((key) => ({ key, type: "add", value: 1, phase: "initial" })) },
  ...extra,
});

/** A stored item that carries such an effect. */
const ring = (name, version = OLD_VERSION) => ({
  _id: idOf(name),
  name,
  type: "item",
  system: { _schemaVersion: version, description: "Keep me" },
  effects: [oath(`${name}Fx`, { transfer: true })],
});

/** A raw actor as the old code stored it. */
const oldActor = (name, { type = "character", version = OLD_VERSION, cha = 10, employer, loyalty, ...data } = {}) => ({
  _id: idOf(name),
  name,
  type,
  prototypeToken: { actorLink: true },
  system: {
    _schemaVersion: version,
    scores: { cha: { value: cha } },
    retainer: { enabled: true, managerid: employer ? idOf(employer) : null, loyalty },
    ...data.system,
  },
  items: data.items ?? [],
  effects: data.effects ?? [],
});

/** Stored loyalty and loaded total of world actors, by name. */
async function readLoyalty(page, names) {
  const result = {};
  for (const name of names) {
    const { system } = await readStored(page, "Actor", idOf(name));
    const total = await page.evaluate((id) => game.actors.get(id).system.retainer.loyalty.total, idOf(name));
    result[name] = [system.retainer.loyalty, total];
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

const cleanUp = (page, { scenes = [], packs = [] }) =>
  page.evaluate(
    async ({ scenes, packs }) => {
      for (const id of scenes) await game.scenes.get(id)?.delete();
      for (const id of packs) await game.packs.get(id)?.deleteCompendium();
    },
    { scenes, packs },
  );

test.describe("loyalty migration", () => {
  test("takes the Employer's CHA modifier out of the base, so the totals stay", async ({ page }) => {
    const crown = {
      _id: idOf("Crown"),
      name: "Crown",
      type: "base",
      system: { changes: [{ key: "system.scores.cha.value", type: "add", value: 6, phase: "initial" }] },
    };
    await storeRaw(page, "Actor", [
      oldActor("Charming", { cha: 16, loyalty: 0 }),
      oldActor("Awful", { cha: 3, loyalty: 0 }),
      // 10 stored, 16 with the effect
      oldActor("Crowned", { cha: 10, loyalty: 0, effects: [crown] }),
      oldActor("Hater", { employer: "Charming", loyalty: -4 }),
      oldActor("Ogre", { type: "monster", employer: "Charming", loyalty: 1 }),
      oldActor("Fan", { employer: "Awful", loyalty: 4 }),
      oldActor("Courtier", { employer: "Crowned", loyalty: 3 }),
      oldActor("Free", { loyalty: -3 }),
      oldActor("Orphan", { employer: "Deleted", loyalty: 2 }),
    ]);

    await migrateWorldFrom(page, OLD_VERSION);
    await reloadWorld(page);

    const expected = {
      Hater: [{ base: -6 }, -4],
      Ogre: [{ base: -1 }, 1],
      Fan: [{ base: 7 }, 4],
      Courtier: [{ base: 1 }, 3],
      Free: [{ base: -3 }, -3],
      Orphan: [{ base: 2 }, 2],
    };
    expect(await readLoyalty(page, Object.keys(expected))).toEqual(expected);

    // running it again changes nothing
    await page.evaluate(() => game.acks.debug.forceWorldMigration(0));
    expect(await readLoyalty(page, Object.keys(expected))).toEqual(expected);
  });

  test("finishes a run that stopped after an earlier phase", async ({ page }) => {
    // that phase already wrote the number as a base, with its own version
    await storeRaw(page, "Actor", [
      oldActor("Liege", { version: 18, cha: 16, loyalty: { base: 0 } }),
      oldActor("Hater", { version: 18, employer: "Liege", loyalty: { base: -4 } }),
    ]);
    await migrateWorldFrom(page, 17);
    await reloadWorld(page);
    expect(await readLoyalty(page, ["Hater"])).toEqual({ Hater: [{ base: -6 }, -4] });
  });

  test("keeps the total of a token whose delta changes only the Employer", async ({ page }) => {
    const sceneId = idOf("FreeScene");
    try {
      await storeRaw(page, "Actor", [
        oldActor("Liege", { cha: 16, loyalty: 0 }),
        oldActor("Ogre", { type: "monster", employer: "Liege", loyalty: 1 }),
      ]);
      const delta = { system: { _schemaVersion: OLD_VERSION, retainer: { managerid: null } } };
      await storeRaw(page, "Scene", [
        {
          _id: sceneId,
          name: "Free Scene",
          tokens: [{ _id: idOf("Freed"), name: "Freed", actorId: idOf("Ogre"), actorLink: false, delta }],
        },
      ]);
      await migrateWorldFrom(page, OLD_VERSION);
      await reloadWorld(page);
      const { tokens } = await readStored(page, "Scene", sceneId);
      expect(tokens[0].delta.system.retainer).toMatchObject({ managerid: null, loyalty: { base: 1 } });
      expect(await readLoyalty(page, ["Ogre"])).toEqual({ Ogre: [{ base: -1 }, 1] });
    } finally {
      await cleanUp(page, { scenes: [sceneId] });
    }
  });

  for (const version of [17, 2]) {
    test(`reads the links repaired in the same run, from version ${version}`, async ({ page }) => {
      const packId = await createPack(page, "Actor", "old-hirelings");
      const sceneId = idOf("LoyalScene");
      try {
        const liege = oldActor("Liege", { version, cha: 16, loyalty: 0 });
        // the Employer alone knows Listed, the Hireling alone knows Named
        liege.system.henchmenList = [idOf("Listed")];
        await storeRaw(page, "Actor", [
          liege,
          oldActor("Listed", { version, loyalty: -4 }),
          oldActor("Named", { version, employer: "Liege", loyalty: 1, items: [ring("OldRing", version)] }),
        ]);
        await storeRaw(page, "Actor", [oldActor("Packed", { version, employer: "Liege", loyalty: 3 })], packId);
        await storeRaw(page, "Scene", [
          {
            _id: sceneId,
            name: "Loyal Scene",
            tokens: [
              {
                _id: idOf("Token"),
                name: "Token",
                actorId: idOf("Listed"),
                actorLink: false,
                delta: { system: { _schemaVersion: version, retainer: { loyalty: 2 } } },
              },
            ],
          },
        ]);

        await migrateWorldFrom(page, version);
        await reloadWorld(page);

        expect(await readLoyalty(page, ["Listed", "Named"])).toEqual({
          Listed: [{ base: -6 }, -4],
          Named: [{ base: -1 }, 2], // 1, and 1 from its ring
        });
        const named = await readStored(page, "Actor", idOf("Named"));
        expect(changeKeys(named.items[0].effects[0])).toEqual([NEW_KEY, OTHER_KEY]);
        const packed = await readStored(page, "Actor", idOf("Packed"), packId);
        expect(packed.system.retainer.loyalty).toEqual({ base: 3 });
        const scene = await readStored(page, "Scene", sceneId);
        expect(scene.tokens[0].delta.system.retainer.loyalty).toEqual({ base: 0 });
      } finally {
        await cleanUp(page, { scenes: [sceneId], packs: [packId] });
      }
    });
  }

  test("points effects at the modifier: on actors, on items, in token deltas and in compendiums", async ({ page }) => {
    const actorPack = await createPack(page, "Actor", "old-actors");
    const itemPack = await createPack(page, "Item", "old-items");
    const sceneId = idOf("EffectScene");
    const token = (name, delta) => ({
      _id: idOf(name),
      name,
      actorId: idOf("Ogre"),
      actorLink: false,
      delta,
    });
    try {
      const sworn = (name, data) =>
        oldActor(name, { ...data, loyalty: 1, effects: [oath(`${name}Fx`)], items: [ring(`${name}Rg`)] });
      await storeRaw(page, "Actor", [
        oldActor("Liege", { cha: 16, loyalty: 0 }),
        sworn("Sworn", { employer: "Liege" }),
        oldActor("Ogre", { type: "monster", employer: "Liege", loyalty: 1 }),
      ]);
      await storeRaw(page, "Item", [ring("WorldRing")]);
      await storeRaw(page, "Actor", [sworn("Packed", { employer: "Liege" })], actorPack);
      await storeRaw(page, "Item", [ring("PackedRing")], itemPack);
      await storeRaw(page, "Scene", [
        {
          _id: sceneId,
          name: "Effect Scene",
          tokens: [
            token("Full", {
              system: { _schemaVersion: OLD_VERSION, retainer: { loyalty: -1 } },
              effects: [oath("FullFx")],
              items: [ring("FullRg")],
            }),
            token("EffectOnly", { effects: [oath("EffectOnlyFx")] }),
            token("ItemOnly", { items: [ring("ItemOnlyRg")] }),
          ],
        },
      ]);

      await migrateWorldFrom(page, OLD_VERSION);
      await reloadWorld(page);

      const expectRing = (item) => {
        expect(item.system.description).toBe("Keep me");
        expect(item.effects.map(changeKeys), item.name).toEqual([[NEW_KEY, OTHER_KEY]]);
      };
      for (const stored of [
        await readStored(page, "Actor", idOf("Sworn")),
        await readStored(page, "Actor", idOf("Packed"), actorPack),
      ]) {
        expect(stored.effects.map(changeKeys), stored.name).toEqual([[NEW_KEY, OTHER_KEY]]);
        expect(stored.items).toHaveLength(1);
        expectRing(stored.items[0]);
      }
      expectRing(await readStored(page, "Item", idOf("WorldRing")));
      expectRing(await readStored(page, "Item", idOf("PackedRing"), itemPack));

      // 1 stored, 1 from its own effect, 1 from its ring
      expect(await readLoyalty(page, ["Sworn"])).toEqual({ Sworn: [{ base: -1 }, 3] });

      const { tokens } = await readStored(page, "Scene", sceneId);
      const deltas = Object.fromEntries(tokens.map(({ name, delta }) => [name, delta]));
      expect(deltas.Full.system.retainer.loyalty).toEqual({ base: -3 });
      expect(deltas.Full.effects.map(changeKeys)).toEqual([[NEW_KEY, OTHER_KEY]]);
      expectRing(deltas.Full.items[0]);
      expect(deltas.EffectOnly.effects.map(changeKeys)).toEqual([[NEW_KEY, OTHER_KEY]]);
      expectRing(deltas.ItemOnly.items[0]);
      const totals = await page.evaluate(
        (id) =>
          Object.fromEntries(game.scenes.get(id).tokens.map((t) => [t.name, t.actor.system.retainer.loyalty.total])),
        sceneId,
      );
      expect(totals).toEqual({ Full: 1, EffectOnly: 2, ItemOnly: 2 });
    } finally {
      await cleanUp(page, { scenes: [sceneId], packs: [actorPack, itemPack] });
    }
  });
});
