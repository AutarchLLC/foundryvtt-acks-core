/* global foundry, game */
import { expect, test } from "../support/foundry.mjs";
import { migrateWorldFrom, readStored, reloadWorld, storeRaw } from "../support/stored-data.mjs";

/** The schema version before the link was stored on the Hireling only. */
const OLD_VERSION = 17;

/** A 16-character id from a short name, readable in failures. */
const idOf = (name) => name.padEnd(16, "0");

/**
 * A raw actor as the old code stored it.
 * @param {string} name  Also gives its id, see {@link idOf}
 * @param {object} [options]
 * @param {string} [options.employer]  Stored `retainer.managerid`
 * @param {string[]} [options.list]  Names in its `henchmenList`
 * @param {number} [options.version]
 */
const oldActor = (name, { employer = "", list = [], version = OLD_VERSION } = {}) => ({
  _id: idOf(name),
  name,
  type: "character",
  prototypeToken: { actorLink: true },
  system: {
    _schemaVersion: version,
    retainer: { enabled: true, managerid: employer, loyalty: 1, category: "specialist" },
    henchmenList: list.map(idOf),
  },
});

/** Stored Employer and loaded Employer name of each world actor, checking that no list is left. */
async function readLinks(page, names) {
  const links = {};
  for (const name of names) {
    const { system } = await readStored(page, "Actor", idOf(name));
    expect(system, name).not.toHaveProperty("henchmenList");
    const loaded = await page.evaluate((id) => {
      const { _source, system } = game.actors.get(id);
      return { id: _source.system.retainer.managerid, name: system.retainer.managerid?.name ?? null };
    }, idOf(name));
    expect(loaded.id, `${name}, loaded`).toBe(system.retainer.managerid);
    expect(system.retainer.managerid, `${name}, stored`).toBe(loaded.name && idOf(loaded.name));
    links[name] = loaded.name;
  }
  return links;
}

test.describe("employer link migration", () => {
  test("repairs the links of world actors", async ({ page }) => {
    const actors = [
      // both sides agree
      oldActor("Aria", { list: ["Agreed", "Listed", "Orphan", "Malformed", "Disputed"] }),
      oldActor("Agreed", { employer: idOf("Aria") }),
      // only the Hireling knows
      oldActor("Unlisted", { employer: idOf("Aria") }),
      // only the Employer knows
      oldActor("Listed"),
      oldActor("Orphan", { employer: idOf("Deleted") }),
      oldActor("Malformed", { employer: "not an id" }),
      // named and listed by different actors: the Hireling's own side wins
      oldActor("Cole"),
      oldActor("Disputed", { employer: idOf("Cole") }),
      // neither side leads to an actor in the world
      oldActor("Abandoned", { employer: idOf("Deleted") }),
      oldActor("Free"),
      // loops, one of them closed by a list, and a Hireling of a member
      oldActor("Selfish", { employer: idOf("Selfish"), list: ["Selfish"] }),
      oldActor("LoopA", { employer: idOf("LoopC") }),
      oldActor("LoopB", { employer: idOf("LoopA") }),
      oldActor("LoopC", { list: [] }),
      oldActor("LoopTail", { employer: idOf("LoopB") }),
    ];
    actors.find(({ name }) => name === "LoopB").system.henchmenList = [idOf("LoopC")];
    await storeRaw(page, "Actor", actors);

    await migrateWorldFrom(page, OLD_VERSION);
    await reloadWorld(page);

    expect(
      await readLinks(
        page,
        actors.map(({ name }) => name),
      ),
    ).toEqual({
      Aria: null,
      Agreed: "Aria",
      Unlisted: "Aria",
      Listed: "Aria",
      Orphan: "Aria",
      Malformed: "Aria",
      Cole: null,
      Disputed: "Cole",
      Abandoned: null,
      Free: null,
      Selfish: null,
      LoopA: null,
      LoopB: null,
      LoopC: null,
      LoopTail: "LoopB",
    });
    expect((await readStored(page, "Actor", idOf("Listed"))).system.retainer).toMatchObject({
      enabled: true,
      loyalty: { base: 1 },
      category: "specialist",
    });
    const hirelings = await page.evaluate(
      (id) =>
        game.actors
          .get(id)
          .getHenchmen()
          .map(({ name }) => name),
      idOf("Aria"),
    );
    expect(hirelings).toEqual(["Agreed", "Listed", "Malformed", "Orphan", "Unlisted"]);
  });

  test("uses the first actor that lists a Hireling", async ({ page }) => {
    await storeRaw(page, "Actor", [
      oldActor("First", { list: ["Wanted"] }),
      oldActor("Second", { list: ["Wanted"] }),
      oldActor("Wanted"),
    ]);
    await migrateWorldFrom(page, OLD_VERSION);
    await reloadWorld(page);
    expect(await readLinks(page, ["First", "Second", "Wanted"])).toEqual({
      First: null,
      Second: null,
      Wanted: "First",
    });
  });

  test("repairs them in a world whose earlier migrations write first", async ({ page }) => {
    // migration 3 flushes, and that write already drops the lists
    const version = 2;
    await storeRaw(page, "Actor", [
      oldActor("Boss", { list: ["Listed", "Malformed"], version }),
      oldActor("Listed", { version }),
      oldActor("Malformed", { employer: "nope", version }),
    ]);
    await migrateWorldFrom(page, version);
    await reloadWorld(page);
    expect(await readLinks(page, ["Boss", "Listed", "Malformed"])).toEqual({
      Boss: null,
      Listed: "Boss",
      Malformed: "Boss",
    });
  });

  test("keeps the valid ids of actors in compendiums and token deltas", async ({ page }) => {
    const packName = "legacy-employers";
    const packId = `world.${packName}`;
    const sceneId = idOf("employerScene");
    const token = (name, managerid) => ({
      _id: idOf(name),
      name,
      actorId: idOf("Twin"),
      actorLink: false,
      delta: { system: { _schemaVersion: OLD_VERSION, retainer: { managerid } } },
    });
    await page.evaluate(
      (name) =>
        foundry.documents.collections.CompendiumCollection.createCompendium({
          type: "Actor",
          label: "Employers",
          name,
        }),
      packName,
    );
    try {
      // Twin is also a world actor, with another Employer
      await storeRaw(page, "Actor", [oldActor("Boss", { list: ["Twin"] }), oldActor("Twin")]);
      await storeRaw(
        page,
        "Actor",
        [
          oldActor("Twin", { employer: idOf("Elsewhere") }),
          oldActor("Empty", { list: ["Twin"] }),
          oldActor("Malformed", { employer: "nope" }),
        ],
        packId,
      );
      await storeRaw(page, "Scene", [
        { _id: sceneId, name: "Old Employers", tokens: [token("Valid", idOf("Elsewhere")), token("Broken", "nope")] },
      ]);

      await migrateWorldFrom(page, OLD_VERSION);
      await reloadWorld(page);

      expect(await readLinks(page, ["Twin"])).toEqual({ Twin: "Boss" });
      for (const [name, managerid] of [
        ["Twin", idOf("Elsewhere")],
        ["Empty", null],
        ["Malformed", null],
      ]) {
        const { system } = await readStored(page, "Actor", idOf(name), packId);
        expect(system.retainer.managerid, name).toBe(managerid);
        expect(system, name).not.toHaveProperty("henchmenList");
      }
      const { tokens } = await readStored(page, "Scene", sceneId);
      const deltas = Object.fromEntries(tokens.map(({ name, delta }) => [name, delta.system.retainer.managerid]));
      expect(deltas).toEqual({ Valid: idOf("Elsewhere"), Broken: null });
    } finally {
      await page.evaluate(
        async ([sceneId, packId]) => {
          await game.scenes.get(sceneId)?.delete();
          await game.packs.get(packId)?.deleteCompendium();
        },
        [sceneId, packId],
      );
    }
  });
});
