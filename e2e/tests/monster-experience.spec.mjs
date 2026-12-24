/* global Actor, foundry, game */
import {
  createActor,
  dialog,
  enter,
  expect,
  latestChatMessage,
  openActorSheet,
  openActorSheetTab,
  test,
} from "../support/foundry.mjs";
import { migrateWorldFrom, readStored, reloadWorld, storeRaw } from "../support/stored-data.mjs";

/** The schema version before a monster's XP Value moved out of `details.xp`. */
const OLD_VERSION = 18;

const MONSTER_DEFAULTS = { value: 0, next: 3000, share: 50, bonus: 0 };

const EXPERIENCE = "system.details.xp.value";
const NEXT_LEVEL = "system.details.xp.next";

/**
 * Render Actor Tweaks for an actor and return a locator for its window.
 * @param {import("@playwright/test").Page} page
 * @param {string} actorId
 */
async function openTweaks(page, actorId) {
  const appId = await page.evaluate(async (id) => {
    const { default: ActorTweaksConfig } = await import("/systems/acks/module/apps/actor-tweaks-config.mjs");
    const app = new ActorTweaksConfig({ document: game.actors.get(id) });
    await app.render({ force: true });
    return app.id;
  }, actorId);
  return page.locator(`[id="${appId}"]`);
}

/**
 * Deal Experience to the party from the Party Overview.
 * @param {import("@playwright/test").Page} page
 * @param {number} total
 */
async function dealXP(page, total) {
  const appId = await page.evaluate(async () => {
    const { default: AcksPartyOverviewApp } = await import("/systems/acks/module/apps/party-overview-app.mjs");
    const app = new AcksPartyOverviewApp();
    await app.render({ force: true });
    return app.id;
  });
  await page.locator(`[id="${appId}"] [data-action="dealXP"]`).click();
  const prompt = dialog(page, "Deal Experience");
  await prompt.locator('[name="total"]').fill(String(total));
  await prompt.locator('button[data-action="ok"]').click();
  await expect(prompt).toBeHidden();
}

/** A party member's creation data. */
const member = (name, type, system = {}) => ({ name, type, system, flags: { acks: { party: true } } });

const experience = (page, id) => page.evaluate((id) => game.actors.get(id).toObject().system.details.xp.value, id);

const chatContents = (page) => page.evaluate(() => game.messages.map((message) => message.content).toSorted());

test.describe("monster Experience data", () => {
  test("a new monster can't earn Experience and has the Henchman defaults", async ({ page }) => {
    const id = await createActor(page, { name: "New monster", type: "monster" });
    const { system } = await readStored(page, "Actor", id);
    expect(system.canEarnXp).toBe(false);
    expect(system.details.xp).toEqual(MONSTER_DEFAULTS);
    expect(system.encounter.xpValue).toBeNull();
  });

  test("a new character keeps its defaults and has no switch", async ({ page }) => {
    const id = await createActor(page, { name: "New character", type: "character" });
    const { system } = await readStored(page, "Actor", id);
    expect(system.details.xp).toEqual({ value: 0, next: 2000, share: 100, bonus: 0 });
    expect(system).not.toHaveProperty("canEarnXp");
  });
});

test.describe("monster Experience on the sheet", () => {
  test("the switch in Actor Tweaks shows and hides the fields and keeps their numbers", async ({ page }) => {
    const id = await createActor(page, { name: "Ogre Henchman", type: "monster" });
    const header = (await openActorSheet(page, id)).locator(".sheet-header");
    const tweaks = await openTweaks(page, id);
    const toggle = tweaks.locator('[name="system.canEarnXp"]');
    const tweak = (key) => tweaks.locator(`[name="system.details.xp.${key}"]`);
    const expectShown = async (count) => {
      for (const name of [EXPERIENCE, NEXT_LEVEL]) {
        await expect(header.locator(`[name="${name}"]`)).toHaveCount(count);
      }
      for (const key of ["next", "bonus", "share"]) await expect(tweak(key)).toHaveCount(count);
    };

    await expect(tweaks).toContainText("Can earn XP");
    await expect(toggle).not.toBeChecked();
    await expectShown(0);

    await enter(page, id, toggle, "true");
    await expectShown(1);
    await enter(page, id, tweak("next"), "6000");
    await enter(page, id, tweak("bonus"), "10");
    await enter(page, id, tweak("share"), "75");
    await expect(header.locator(".experience-value__bonus")).toHaveText("+10%");
    await expect(header.locator(`[name="${NEXT_LEVEL}"]`)).toHaveValue("6000");
    await enter(page, id, header.locator(`[name="${EXPERIENCE}"]`), "1200");

    const numbers = { value: 1200, next: 6000, share: 75, bonus: 10 };
    await enter(page, id, toggle, "false");
    await expectShown(0);
    expect((await readStored(page, "Actor", id)).system.details.xp).toEqual(numbers);

    await enter(page, id, toggle, "true");
    await expectShown(1);
    await expect(header.locator(`[name="${EXPERIENCE}"]`)).toHaveValue("1200");
    expect((await readStored(page, "Actor", id)).system.details.xp).toEqual(numbers);
  });

  test("the fields end the row of Morale, Loyalty and Wage", async ({ page }) => {
    const id = await createActor(page, {
      name: "Hired Ogre",
      type: "monster",
      system: { canEarnXp: true, retainer: { enabled: true } },
    });
    const header = (await openActorSheet(page, id)).locator(".sheet-header");
    const row = header.locator(".flexrow").filter({ has: page.locator('[name="system.details.morale.base"]') });
    const names = await row.locator("input[name]").evaluateAll((inputs) => inputs.map((input) => input.name));
    expect(names).toEqual([
      "system.details.morale.base",
      "system.retainer.loyalty.base",
      "system.retainer.wage",
      EXPERIENCE,
      NEXT_LEVEL,
    ]);
  });

  test("editing Experience leaves its other fields and the XP Value alone", async ({ page }) => {
    const id = await createActor(page, {
      name: "Ogre",
      type: "monster",
      system: { canEarnXp: true, encounter: { xpValue: 140 }, details: { xp: { next: 5000, share: 60, bonus: 5 } } },
    });
    const header = (await openActorSheet(page, id)).locator(".sheet-header");
    await enter(page, id, header.locator(`[name="${EXPERIENCE}"]`), "250");

    let { system } = await readStored(page, "Actor", id);
    expect(system.details.xp).toEqual({ value: 250, next: 5000, share: 60, bonus: 5 });
    expect(system.encounter.xpValue).toBe(140);

    const tab = await openActorSheetTab(page, id, "encounter");
    await enter(page, id, tab.locator('[name="system.encounter.xpValue"]'), "150");
    ({ system } = await readStored(page, "Actor", id));
    expect(system.details.xp).toEqual({ value: 250, next: 5000, share: 60, bonus: 5 });
    expect(system.encounter.xpValue).toBe(150);
  });

  test("a character always shows its Experience and has no switch", async ({ page }) => {
    const id = await createActor(page, { name: "Fighter", type: "character" });
    const header = (await openActorSheet(page, id)).locator(".sheet-header");
    await expect(header.locator(`[name="${EXPERIENCE}"]`)).toHaveCount(1);
    await expect(header.locator(`[name="${NEXT_LEVEL}"]`)).toHaveCount(1);
    const tweaks = await openTweaks(page, id);
    await expect(tweaks.locator('[name="system.canEarnXp"]')).toHaveCount(0);
    for (const key of ["next", "bonus", "share"]) {
      await expect(tweaks.locator(`[name="system.details.xp.${key}"]`)).toHaveCount(1);
    }
  });
});

test.describe("Deal XP", () => {
  test("monsters that can earn Experience take their share, with their bonus; others take none", async ({ page }) => {
    const fighter = await createActor(page, member("Fighter", "character", { details: { xp: { value: 100 } } }));
    const mage = await createActor(page, member("Mage", "character", { details: { xp: { bonus: 5 } } }));
    const ogre = await createActor(
      page,
      member("Ogre", "monster", { canEarnXp: true, details: { xp: { value: 30, bonus: 10 } } }),
    );
    const wolf = await createActor(page, member("Wolf", "monster", { details: { xp: { value: 7 } } }));

    // shares 100 + 100 + 50: 400, 400 and 200
    await dealXP(page, 1000);

    await expect
      .poll(() => chatContents(page))
      .toEqual([
        "Fighter gained 400 experience points!",
        "Mage gained 420 experience points!",
        "Ogre gained 220 experience points!",
      ]);
    expect(await experience(page, fighter)).toBe(500);
    expect(await experience(page, mage)).toBe(420);
    expect(await experience(page, ogre)).toBe(250);
    expect(await experience(page, wolf)).toBe(7);
  });

  test("a party of only monsters that can earn Experience splits all of it", async ({ page }) => {
    const ogre = await createActor(page, member("Ogre", "monster", { canEarnXp: true }));
    await dealXP(page, 90);
    await expect.poll(() => experience(page, ogre)).toBe(90);
    await expect(await latestChatMessage(page)).toContainText("Ogre gained 90 experience points!");
  });

  test("nothing is dealt when every share is 0", async ({ page }) => {
    const ogre = await createActor(
      page,
      member("Ogre", "monster", { canEarnXp: true, details: { xp: { value: 5, share: 0 } } }),
    );
    await dealXP(page, 90);
    expect(await experience(page, ogre)).toBe(5);
    expect(await chatContents(page)).toEqual([]);
  });
});

test.describe("XP Value migration", () => {
  const monster = (_id, version, xp) => ({
    _id,
    name: _id,
    type: "monster",
    system: { _schemaVersion: version, details: { morale: 1, xp } },
  });

  // Migration 18 flushes, so an older world is written through the current schema before Migration 19 runs
  for (const version of [OLD_VERSION, 16, 11]) {
    test(`from version ${version}, monsters keep their XP Value everywhere`, async ({ page }) => {
      const sceneId = "xpValueScene0001";
      const packName = "legacy-xp-values";
      const packId = `world.${packName}`;
      const VALUES = { xpValueMany00001: 135, xpValueZero00001: 0, xpValueNone00001: null };
      const actors = Object.entries(VALUES).map(([id, xp]) => monster(id, version, xp));
      const token = (_id, system) => ({
        _id,
        name: _id,
        actorId: "xpValueMany00001",
        actorLink: false,
        delta: { system: { _schemaVersion: version, ...system } },
      });
      const tokens = [
        token("xpValueToken0001", { details: { xp: 20 } }),
        token("xpValueToken0002", { details: { xp: 0 } }),
        token("xpValueToken0003", { details: { xp: null } }),
        token("xpValueToken0004", { details: { morale: 2 } }),
      ];

      await page.evaluate(
        (name) =>
          foundry.documents.collections.CompendiumCollection.createCompendium({ type: "Actor", label: "XP", name }),
        packName,
      );
      try {
        await storeRaw(page, "Actor", actors);
        await storeRaw(page, "Scene", [{ _id: sceneId, name: "Old XP Values", tokens }]);
        await storeRaw(page, "Actor", actors, packId);

        await migrateWorldFrom(page, version);
        await reloadWorld(page);

        for (const pack of [undefined, packId]) {
          for (const [id, xpValue] of Object.entries(VALUES)) {
            const { system } = await readStored(page, "Actor", id, pack);
            expect(system.encounter.xpValue, `${id} in ${pack ?? "the world"}`).toBe(xpValue);
            expect(system.details.xp).toEqual(MONSTER_DEFAULTS);
            expect(system.details.morale).toEqual({ base: 1 });
          }
        }

        const { tokens: stored } = await readStored(page, "Scene", sceneId);
        const deltas = Object.fromEntries(stored.map(({ _id, delta }) => [_id, delta.system]));
        expect(deltas.xpValueToken0001.encounter.xpValue).toBe(20);
        expect(deltas.xpValueToken0002.encounter.xpValue).toBe(0);
        expect(deltas.xpValueToken0003.encounter.xpValue).toBeNull();
        expect(deltas.xpValueToken0004.encounter ?? {}).not.toHaveProperty("xpValue");
        for (const delta of Object.values(deltas)) expect(delta.details ?? {}).not.toHaveProperty("xp");

        const loaded = await page.evaluate(
          (sceneId) =>
            game.scenes
              .get(sceneId)
              .tokens.map(({ actor }) => [
                actor.system.encounter.xpValue,
                actor.system.details.xp.next,
                actor.system.canEarnXp,
              ]),
          sceneId,
        );
        expect(loaded).toEqual([20, 0, null, 135].map((xpValue) => [xpValue, 3000, false]));
      } finally {
        await page.evaluate(
          async ({ sceneId, packId }) => {
            await game.scenes.get(sceneId)?.delete();
            await game.packs.get(packId)?.deleteCompendium();
          },
          { sceneId, packId },
        );
      }
    });
  }

  test("a token delta the migration never saw shows its own XP Value, not its base actor's", async ({ page }) => {
    const baseId = await createActor(page, { name: "Base", type: "monster", system: { encounter: { xpValue: 135 } } });
    const sceneId = "xpValueScene0002";
    const tokens = [20, 0, null].map((xp, index) => ({
      _id: `xpLateToken0000${index}`,
      name: `Token ${index}`,
      actorId: baseId,
      actorLink: false,
      delta: { system: { _schemaVersion: OLD_VERSION, details: { xp } } },
    }));
    try {
      // like a scene imported from a compendium after the world was migrated
      await storeRaw(page, "Scene", [{ _id: sceneId, name: "Late Scene", tokens }]);
      await reloadWorld(page);
      const values = await page.evaluate(
        (sceneId) => game.scenes.get(sceneId).tokens.map(({ actor }) => actor.system.encounter.xpValue),
        sceneId,
      );
      expect(values).toEqual([20, 0, null]);
    } finally {
      await page.evaluate((sceneId) => game.scenes.get(sceneId)?.delete(), sceneId);
    }
  });

  test("a system compendium monster shows its XP Value, and earns Experience once imported", async ({ page }) => {
    const id = await page.evaluate(async () => {
      const pack = game.packs.get("acks.acks-monsters");
      return (await game.actors.importFromCompendium(pack, "wEn0ghP4RfiUXeFS")).id;
    });
    const tab = await openActorSheetTab(page, id, "encounter");
    await expect(tab.locator('[name="system.encounter.xpValue"]')).toHaveValue("135");

    // the imported actor keeps its old schema version, so its data still runs through migrateData()
    const system = await page.evaluate(async (id) => {
      const actor = game.actors.get(id);
      await actor.update({ "system.canEarnXp": true, "system.details.xp.value": 40 });
      await actor.update({ "system.details.xp.bonus": 10 });
      return new Actor.implementation(actor.toObject()).system.toObject();
    }, id);
    expect(system._schemaVersion).toBeLessThan(OLD_VERSION);
    expect(system.details.xp).toEqual({ ...MONSTER_DEFAULTS, value: 40, bonus: 10 });
    expect(system.encounter.xpValue).toBe(135);
  });
});
