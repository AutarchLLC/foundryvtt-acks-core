/* global Actor, game */
import { createActor, enter, expect, openActorSheet, placeToken, test } from "../support/foundry.mjs";
import { migrateWorldFrom, readStored, reloadWorld, storeRaw } from "../support/stored-data.mjs";

/**
 * The initiative an actor holds: what is stored and what is prepared.
 * @param {import("@playwright/test").Page} page
 * @param {string} id
 */
function readInitiative(page, id) {
  return page.evaluate((id) => {
    const actor = game.actors.get(id);
    const { base, mod, value } = actor.system.initiative;
    return { stored: actor.toObject().system.initiative, base, mod, value };
  }, id);
}

/**
 * Give an actor an item that carries an Active Effect with the given changes.
 * @param {import("@playwright/test").Page} page
 * @param {string} actorId
 * @param {string} name - name of the item and its effect
 * @param {{key: string, type: string, value: number|string}[]} changes
 */
function addItemWithEffect(page, actorId, name, changes) {
  return page.evaluate(
    ({ id, name, changes }) =>
      game.actors
        .get(id)
        .createEmbeddedDocuments("Item", [
          { name, type: "item", effects: [{ name, transfer: true, system: { changes } }] },
        ]),
    { id: actorId, name, changes },
  );
}

const plus = (value) => ({ key: "system.initiative.mod", type: "add", value });

/** DEX 16 gives +2, DEX 3 gives -3. */
const QUICK = { scores: { dex: { value: 16 } } };

test.describe("initiative data", () => {
  for (const type of ["character", "monster"]) {
    test(`a ${type}'s total is DEX + base + effects, and is never stored`, async ({ page }) => {
      const id = await createActor(page, {
        name: `Quick ${type}`,
        type,
        system: { ...QUICK, initiative: { base: 1 } },
      });
      expect(await readInitiative(page, id)).toEqual({ stored: { base: 1, mod: 0 }, base: 1, mod: 0, value: 3 });

      await addItemWithEffect(page, id, "Boots of Speed", [plus(2)]);
      expect(await readInitiative(page, id)).toEqual({ stored: { base: 1, mod: 0 }, base: 1, mod: 2, value: 5 });

      // a write to the derived total is ignored
      await page.evaluate((id) => game.actors.get(id).update({ "system.initiative.value": 9 }), id);
      expect((await readInitiative(page, id)).value).toBe(5);
    });
  }

  test("a monster at the default DEX of 10 keeps its stat block initiative", async ({ page }) => {
    const id = await createActor(page, { name: "Plain Wolf", type: "monster", system: { initiative: { base: 1 } } });
    expect((await readInitiative(page, id)).value).toBe(1);
  });

  test("a slow monster's DEX lowers its initiative", async ({ page }) => {
    const id = await createActor(page, {
      name: "Sluggish Zombie",
      type: "monster",
      system: { scores: { dex: { value: 3 } }, initiative: { base: -1 } },
    });
    expect((await readInitiative(page, id)).value).toBe(-4);
  });

  test("the breakdown names DEX, Manual and each effect, leaving out zero lines", async ({ page }) => {
    const id = await createActor(page, { name: "Plain Fighter", type: "character" });
    const breakdown = () => page.evaluate((id) => game.actors.get(id).system.getInitiativeModifiers(), id);
    expect(await breakdown()).toEqual([]);

    await page.evaluate(
      (id) => game.actors.get(id).update({ "system.scores.dex.value": 16, "system.initiative.base": -1 }),
      id,
    );
    await addItemWithEffect(page, id, "Boots of Speed", [plus(2)]);
    // an override applies after the add, so it can't be listed by name
    await addItemWithEffect(page, id, "Time Stop", [{ key: "system.initiative.mod", type: "override", value: 5 }]);
    expect(await breakdown()).toEqual([
      { label: "DEX Modifier", value: 2 },
      { label: "Manual", value: -1 },
      { label: "Boots of Speed", value: 2 },
      { label: "Other Effects", value: 3 },
    ]);
    expect((await readInitiative(page, id)).value).toBe(6);
  });
});

test.describe("initiative rolls", () => {
  test("a combatant rolls 1d6 plus the derived total, effects included", async ({ page }) => {
    const id = await createActor(page, { name: "Rolling Fighter", type: "character", system: QUICK });
    await addItemWithEffect(page, id, "Boots of Speed", [plus(1)]);
    await placeToken(page, id);
    const formula = await page.evaluate(async () => {
      const combat = await game.combats.documentClass.create({ scene: game.scenes.viewed.id });
      await combat.createEmbeddedDocuments(
        "Combatant",
        game.scenes.viewed.tokens.map((token) => ({ tokenId: token.id, sceneId: game.scenes.viewed.id })),
      );
      return combat.combatants.contents[0].getInitiativeRoll().formula;
    });
    expect(formula).toBe("1d6 + 3");
  });

  test("a group rolls with its lowest total", async ({ page }) => {
    const quickId = await createActor(page, { name: "Quick One", type: "character", system: QUICK });
    const slowId = await createActor(page, {
      name: "Slow One",
      type: "monster",
      system: { initiative: { base: -2 } },
    });
    await placeToken(page, quickId);
    await placeToken(page, slowId, { token: { x: 500 } });
    const bonuses = await page.evaluate(async () => {
      const scene = game.scenes.viewed;
      const combat = await game.combats.documentClass.create({ scene: scene.id });
      await combat.createEmbeddedDocuments(
        "Combatant",
        scene.tokens.map((token) => ({ tokenId: token.id, sceneId: scene.id })),
      );
      await combat.manageGroup(scene.tokens.contents);
      return combat.getFlag("acks", "groups").map((group) => group.initiativeBonus);
    });
    expect(bonuses).toEqual([-2]);
  });
});

test.describe("combat groups", () => {
  /**
   * Put four tokens in one combat, then group them as told, waiting for each group before making the next.
   * @param {import("@playwright/test").Page} page
   * @param {number[][]} groupings - the tokens of each group, as indices from 0 to 3
   * @returns {Promise<number[][]>} the tokens of each stored group, as the same indices
   */
  async function createGroups(page, groupings) {
    const actorId = await createActor(page, { name: "Orc", type: "monster" });
    const tokenIds = [];
    for (let i = 0; i < 4; i++) tokenIds.push(await placeToken(page, actorId, { token: { x: 200 + 200 * i } }));
    return page.evaluate(
      async ({ tokenIds, groupings }) => {
        const scene = game.scenes.viewed;
        const combat = await game.combats.documentClass.create({ scene: scene.id });
        await combat.createEmbeddedDocuments(
          "Combatant",
          tokenIds.map((tokenId) => ({ tokenId, sceneId: scene.id })),
        );
        for (const indices of groupings) {
          await combat.manageGroup(indices.map((index) => scene.tokens.get(tokenIds[index])));
        }
        return combat.getFlag("acks", "groups").map(({ tokens }) => tokens.map((id) => tokenIds.indexOf(id)));
      },
      { tokenIds, groupings },
    );
  }

  test("groups made one after another are all stored", async ({ page }) => {
    const groups = [
      [0, 1],
      [2, 3],
    ];
    expect(await createGroups(page, groups)).toEqual(groups);
  });

  test("a regrouped token leaves its old group, which goes when fewer than two are left", async ({ page }) => {
    const groups = [
      [0, 1],
      [1, 2, 3],
    ];
    expect(await createGroups(page, groups)).toEqual([[1, 2, 3]]);
  });

  /**
   * Put four creatures with initiative 1, 2, 3 and 4 in one combat. Group the first two, take some creatures out of
   * the combat, then group the last two.
   * @param {import("@playwright/test").Page} page
   * @param {number[]} [leaving] - the creatures that leave between the two groupings, as indices from 0 to 3
   * @returns {Promise<number[]>} the initiative modifier of each stored group
   */
  async function groupInTwoSteps(page, leaving = []) {
    const tokenIds = [];
    for (let i = 0; i < 4; i++) {
      const actorId = await createActor(page, {
        name: `Orc ${i + 1}`,
        type: "monster",
        system: { initiative: { base: i + 1 } },
      });
      tokenIds.push(await placeToken(page, actorId, { token: { x: 200 + 200 * i } }));
    }
    return page.evaluate(
      async ({ tokenIds, leaving }) => {
        const scene = game.scenes.viewed;
        const tokens = tokenIds.map((id) => scene.tokens.get(id));
        const combat = await game.combats.documentClass.create({ scene: scene.id });
        await combat.createEmbeddedDocuments(
          "Combatant",
          tokenIds.map((tokenId) => ({ tokenId, sceneId: scene.id })),
        );
        await combat.manageGroup(tokens.slice(0, 2));
        // found by token, because combatants are not always created in the order they are listed
        const leavingTokenIds = leaving.map((index) => tokenIds[index]);
        const leavers = combat.combatants.filter(({ tokenId }) => leavingTokenIds.includes(tokenId));
        await combat.deleteEmbeddedDocuments(
          "Combatant",
          leavers.map(({ id }) => id),
        );
        await combat.manageGroup(tokens.slice(2));
        return combat.getFlag("acks", "groups").map((group) => group.initiativeBonus);
      },
      { tokenIds, leaving },
    );
  }

  test("each group keeps the lowest initiative of its own members", async ({ page }) => {
    expect(await groupInTwoSteps(page)).toEqual([1, 3]);
  });

  test("a group's modifier comes from the members still in the combat", async ({ page }) => {
    expect(await groupInTwoSteps(page, [0])).toEqual([2, 3]);
  });

  test("a group whose members have all left the combat keeps its modifier", async ({ page }) => {
    expect(await groupInTwoSteps(page, [0, 1])).toEqual([1, 3]);
  });

  test("a new group whose members have no actor has a modifier of 0", async ({ page }) => {
    const actorId = await createActor(page, {
      name: "Lost Orc",
      type: "monster",
      system: { initiative: { base: 2 } },
    });
    // a linked token loses its actor when the actor is deleted
    await placeToken(page, actorId, { token: { actorLink: true } });
    await placeToken(page, actorId, { token: { actorLink: true, x: 500 } });
    const result = await page.evaluate(async (actorId) => {
      const scene = game.scenes.viewed;
      const combat = await game.combats.documentClass.create({ scene: scene.id });
      await combat.createEmbeddedDocuments(
        "Combatant",
        scene.tokens.map((token) => ({ tokenId: token.id, sceneId: scene.id })),
      );
      await game.actors.get(actorId).delete();
      const actors = combat.combatants.map((combatant) => combatant.actor);
      await combat.manageGroup(scene.tokens.contents);
      return { actors, modifiers: combat.getFlag("acks", "groups").map((group) => group.initiativeBonus) };
    }, actorId);
    expect(result).toEqual({ actors: [null, null], modifiers: [0] });
  });
});

test.describe("initiative on the sheet", () => {
  for (const type of ["character", "monster"]) {
    test(`the ${type} sheet edits the base and shows the signed total`, async ({ page }) => {
      const id = await createActor(page, { name: `Sheet ${type}`, type, system: QUICK });
      await addItemWithEffect(page, id, "Boots of Speed", [plus(1)]);
      const sheet = await openActorSheet(page, id);
      const control = sheet.locator('[data-control="initiative"]');
      await expect(control.locator("label")).toHaveText("INIT");
      await expect(sheet.locator('input[name="system.initiative.mod"]')).toHaveCount(0);

      const input = control.locator('input[name="system.initiative.base"]');
      await expect(input).toHaveValue("0");
      const total = control.locator("[data-total]");
      await expect(total).toHaveValue("+3");
      await expect(total).not.toBeEditable();
      await expect(total).toHaveAttribute("data-tooltip", "DEX Modifier +2, Boots of Speed +1");

      await enter(page, id, input, "-6");
      await expect(control.locator("[data-total]")).toHaveValue("-3");
      await expect(control.locator("[data-total]")).toHaveAttribute(
        "data-tooltip",
        "DEX Modifier +2, Manual -6, Boots of Speed +1",
      );
      expect((await readInitiative(page, id)).stored).toEqual({ base: -6, mod: 0 });
    });
  }

  test("the sheet shows the stored base, and does not write an effect on it back", async ({ page }) => {
    for (const type of ["character", "monster"]) {
      const id = await createActor(page, { name: `Hasty ${type}`, type, system: { initiative: { base: 1 } } });
      await addItemWithEffect(page, id, "Boots of Haste", [{ ...plus(2), key: "system.initiative.base" }]);
      const sheet = await openActorSheet(page, id);
      const control = sheet.locator('[data-control="initiative"]');
      await expect(control.locator('input[name="system.initiative.base"]')).toHaveValue("1");
      await expect(control.locator("[data-total]")).toHaveValue("+3");
      await expect(control.locator("[data-total]")).toHaveAttribute("data-tooltip", "Manual +1, Boots of Haste +2");

      await enter(page, id, sheet.locator('input[name="system.surprise.avoidsurprise"]'), "1");
      expect((await readInitiative(page, id)).stored).toEqual({ base: 1, mod: 0 });
    }
  });

  test("a zero total shows as +0, and a DEX of no modifier is left out of the tooltip", async ({ page }) => {
    const id = await createActor(page, { name: "Average Joe", type: "character" });
    const sheet = await openActorSheet(page, id);
    const total = sheet.locator('[data-control="initiative"] [data-total]');
    await expect(total).toHaveValue("+0");

    await enter(page, id, sheet.locator('input[name="system.initiative.base"]'), "2");
    await expect(total).toHaveValue("+2");
    await expect(total).toHaveAttribute("data-tooltip", "Manual +2");
  });

  test("Actor Tweaks has no initiative field", async ({ page }) => {
    for (const type of ["character", "monster"]) {
      const id = await createActor(page, { name: `Tweaked ${type}`, type });
      const found = await page.evaluate(async (id) => {
        const { default: ActorTweaksConfig } = await import("/systems/acks/module/apps/actor-tweaks-config.mjs");
        const tweaks = new ActorTweaksConfig({ document: game.actors.get(id) });
        await tweaks.render({ force: true });
        const found = Boolean(tweaks.element.querySelector('[name^="system.initiative"]'));
        await tweaks.close();
        return found;
      }, id);
      expect(found).toBe(false);
    }
  });
});

test.describe("initiative migration", () => {
  test("an old actor loaded without migrating gets its stored modifier as the base", async ({ page }) => {
    const initiative = await page.evaluate(() => {
      const monster = new Actor.implementation({
        name: "Compendium Monster",
        type: "monster",
        system: { _schemaVersion: 15, initiative: { value: 2, mod: 2 } },
      });
      const { base, mod, value } = monster.system.initiative;
      return { base, mod, value };
    });
    expect(initiative).toEqual({ base: 2, mod: 0, value: 2 });
  });

  test("data that already has a base keeps it and its modifier", async ({ page }) => {
    const loaded = await page.evaluate(() =>
      ["monster", "character"].map((type) => {
        // no version, as in data from a macro
        const system = { initiative: { base: 3, mod: 1, value: 4 } };
        const { base, mod } = new Actor.implementation({ name: "New", type, system }).system.initiative;
        return { base, mod };
      }),
    );
    expect(loaded).toEqual([
      { base: 3, mod: 1 },
      { base: 3, mod: 1 },
    ]);
  });

  // 14.2.0 has version 8. An earlier migration flushes on the way, so the actors are written once before this one runs.
  for (const version of [0, 8]) {
    test(`moves from version ${version}, and changes nothing when run again`, async ({ page }) => {
      const sceneId = "initReleased0001";
      const old = (_id, type, mod) => ({
        _id,
        name: _id,
        type,
        system: { _schemaVersion: version, scores: { dex: { value: 16 } }, initiative: { value: mod + 2, mod } },
      });
      await storeRaw(page, "Actor", [old("releasedHero0001", "character", 2), old("releasedWolf0001", "monster", -2)]);
      await storeRaw(page, "Scene", [
        {
          _id: sceneId,
          name: "Released Initiative Scene",
          tokens: [{ value: 7, mod: 5 }, { mod: 5 }].map((initiative, index) => ({
            _id: `releasedToken00${index}`,
            name: "Old Token",
            actorId: "releasedWolf0001",
            actorLink: false,
            delta: { system: { _schemaVersion: version, initiative } },
          })),
        },
      ]);

      try {
        await migrateWorldFrom(page, version);
        await reloadWorld(page);

        // an effect-like modifier written after the move must survive another run
        await page.evaluate(() => game.actors.get("releasedWolf0001").update({ "system.initiative.mod": 1 }));
        for (const rerun of [false, true]) {
          if (rerun) await page.evaluate(() => game.acks.debug.forceWorldMigration(0));
          const hero = await readStored(page, "Actor", "releasedHero0001");
          expect(hero.system.initiative).toEqual({ base: 2, mod: 0 });
          const wolf = await readStored(page, "Actor", "releasedWolf0001");
          expect(wolf.system.initiative).toEqual({ base: -2, mod: 1 });
          expect((await readInitiative(page, "releasedHero0001")).value).toBe(4);
          expect((await readInitiative(page, "releasedWolf0001")).value).toBe(1);
          const { tokens } = await readStored(page, "Scene", sceneId);
          expect(tokens.map(({ delta }) => delta.system.initiative)).toEqual([
            { base: 5, mod: 0 },
            { base: 5, mod: 0 },
          ]);
        }
      } finally {
        await page.evaluate((sceneId) => game.scenes.get(sceneId)?.delete(), sceneId);
      }
    });
  }

  test("the stored modifier moves to the base and the stored total is deleted, after migrating and reloading", async ({
    page,
  }) => {
    const sceneId = "initScene0000001";
    const old = (_id, type) => ({
      _id,
      name: `Old ${_id}`,
      type,
      system: { _schemaVersion: 15, scores: { dex: { value: 16 } }, initiative: { value: 4, mod: 2 } },
    });
    await storeRaw(page, "Actor", [old("initCharacter001", "character"), old("initMonster00001", "monster")]);
    await storeRaw(page, "Scene", [
      {
        _id: sceneId,
        name: "Old Initiative Scene",
        tokens: [
          {
            _id: "initToken0000001",
            name: "Old Token",
            actorId: "initMonster00001",
            actorLink: false,
            delta: { system: { _schemaVersion: 15, initiative: { value: 1, mod: -1 } } },
          },
        ],
      },
    ]);

    try {
      await migrateWorldFrom(page, 15);
      await reloadWorld(page);

      for (const id of ["initCharacter001", "initMonster00001"]) {
        const stored = await readStored(page, "Actor", id);
        expect(stored.system.initiative).toEqual({ base: 2, mod: 0 });
        expect(await readInitiative(page, id)).toMatchObject({ base: 2, mod: 0, value: 4 });
      }

      const scene = await readStored(page, "Scene", sceneId);
      expect(scene.tokens[0].delta.system.initiative).toEqual({ base: -1, mod: 0 });
      const tokenValue = await page.evaluate(
        (sceneId) => game.scenes.get(sceneId).tokens.get("initToken0000001").actor.system.initiative.value,
        sceneId,
      );
      expect(tokenValue).toBe(1);
    } finally {
      await page.evaluate((sceneId) => game.scenes.get(sceneId)?.delete(), sceneId);
    }
  });
});
