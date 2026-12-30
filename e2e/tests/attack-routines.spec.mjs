/* global Actor, Combat, foundry, game */
import { createActor, dialog, expect, openActorSheet, placeToken, test } from "../support/foundry.mjs";
import { migrateWorldFrom, readStored, reloadWorld, storeRaw } from "../support/stored-data.mjs";

/** The schema version before Attack Routines. */
const OLD_VERSION = 21;

/** A 16-character id from a short name, readable in failures. */
const idOf = (name) => name.padEnd(16, "0");

const weapon = (name, category = "natural") => ({ _id: idOf(name), name, type: "weapon", system: { category } });

const routine = (id, name, entries) => ({
  id: idOf(id),
  name,
  entries: entries.map(([item, count]) => ({ itemId: item && idOf(item), count })),
});

const MANTICORE = {
  name: "Manticore",
  type: "monster",
  items: [weapon("Claw"), weapon("Bite"), weapon("Spike")],
  system: {
    attackRoutines: {
      list: [
        routine("melee", "", [
          ["Claw", 2],
          ["Bite", 1],
        ]),
        routine("volley", "Spike volley", [["Spike", 6]]),
      ],
    },
  },
};

const create = (page, data) =>
  page.evaluate(async (data) => (await Actor.implementation.create(data, { keepEmbeddedIds: true })).id, data);

const state = (page, id) =>
  page.evaluate((id) => {
    const { active, used } = game.actors.get(id).system.attackRoutines;
    return { active, used: [...used] };
  }, id);

const expectState = (page, id, active, used) =>
  expect.poll(() => state(page, id)).toEqual({ active: active && idOf(active), used });

const row = (sheet, id) => sheet.locator(`[data-routine-id="${idOf(id)}"]`);
const attack = (sheet, index) => sheet.locator(`[data-entry="${index}"] button`);
const dots = (sheet, index) => sheet.locator(`[data-entry="${index}"] .attack-routine__dot`);
const dotsLeft = (sheet, index) => sheet.locator(`[data-entry="${index}"] .attack-routine__dot--left`);
const throwDialog = (page) => page.locator(".attack-throw-dialog");

/** Make one attack through the Attack Throw dialog. */
async function confirmThrow(page) {
  await throwDialog(page).locator("button[type=submit]").click();
  await expect(throwDialog(page)).toHaveCount(0);
}

test.describe("Attack Routines on the monster sheet", () => {
  test("a routine is added, edited and deleted in the dialog", async ({ page }) => {
    const id = await create(page, { ...MANTICORE, system: {} });
    const sheet = await openActorSheet(page, id);
    const list = () => page.evaluate((id) => game.actors.get(id).toObject().system.attackRoutines.list, id);

    await sheet.locator('[data-action="addAttackRoutine"]').click();
    const editor = dialog(page, "New Attack Routine");
    const rows = editor.locator(".attack-routine-dialog__entry");
    await expect(rows).toHaveCount(1);
    await rows.nth(0).locator("select").selectOption({ label: "Claw" });
    await rows.nth(0).locator("input").fill("2");
    await editor.locator("[data-add]").click();
    await rows.nth(1).locator("select").selectOption({ label: "Any weapon (not Natural)" });
    await expect(editor.locator(".attack-routine-dialog__summary")).toHaveText("3 attacks (2 × Claw, 1 × Weapon)");
    await editor.locator('[data-action="save"]').click();
    await expect(sheet.locator(".attack-routine__summary")).toHaveText("3 attacks (2 × Claw, 1 × Weapon)");
    expect((await list())[0]).toMatchObject({
      name: "",
      entries: [
        { itemId: idOf("Claw"), count: 2 },
        { itemId: null, count: 1 },
      ],
    });

    await sheet.locator('[data-action="editAttackRoutine"]').click();
    const edit = dialog(page, "Edit Attack Routine");
    await edit.locator('[name="name"]').fill("Maul");
    await edit.locator("[data-remove]").nth(1).click();
    await edit.locator("[data-remove]").click();
    await expect(edit.locator('[data-action="save"]')).toBeDisabled();
    await edit.locator("[data-add]").click();
    await edit.locator('[data-action="save"]').click();
    await expect(sheet.locator(".attack-routine__label")).toContainText("Maul:");
    await expect(sheet.locator(".attack-routine__summary")).toHaveText("1 attack (1 × Bite)");

    await expect(edit).toHaveCount(0);
    const before = await list();
    await sheet.locator('[data-action="editAttackRoutine"]').click();
    await edit.locator('[name="name"]').fill("Never saved");
    await edit.locator('[data-action="cancel"]').click();
    await expect(edit).toHaveCount(0);
    expect(await list()).toEqual(before);

    await sheet.locator('[data-action="editAttackRoutine"]').click();
    await edit.locator('[data-action="delete"]').click();
    const confirmation = dialog(page, "Confirm deletion");
    if (await page.evaluate(() => game.settings.get("acks", "confirmDeletion"))) {
      await confirmation.locator('[data-action="yes"]').click();
    }
    await expect(sheet.locator(".attack-routine")).toHaveCount(0);
    expect(await list()).toEqual([]);
  });

  test("attacks are counted once made, and blocked when none are left", async ({ page }) => {
    const id = await create(page, MANTICORE);
    const sheet = await openActorSheet(page, id);
    await expect(row(sheet, "volley")).toContainText("Spike volley: 6 attacks (6 × Spike)", { useInnerText: true });
    await row(sheet, "melee").locator('[data-action="useAttackRoutine"]').click();
    await expect(dotsLeft(sheet, 0)).toHaveCount(2);

    // dismissing the dialog costs nothing
    await attack(sheet, 0).click();
    await throwDialog(page).locator('[data-action="close"]').first().click();
    await expect(throwDialog(page)).toHaveCount(0);
    await expectState(page, id, "melee", [0, 0]);

    await attack(sheet, 1).click();
    await confirmThrow(page);
    await expectState(page, id, "melee", [0, 1]);
    await expect(attack(sheet, 1)).toBeDisabled();
    await expect(attack(sheet, 0)).toBeEnabled();

    // the ordinary item list is never counted, nor blocked
    await sheet
      .locator(`.tab[data-tab="attributes"] .item[data-item-id="${idOf("Bite")}"] [data-action="itemUse"]`)
      .click();
    await confirmThrow(page);
    await expectState(page, id, "melee", [0, 1]);

    // dots correct the count
    await dots(sheet, 0).nth(0).click();
    await expectState(page, id, "melee", [2, 1]);
    await dots(sheet, 0).nth(0).click();
    await expectState(page, id, "melee", [1, 1]);
    await dots(sheet, 1).nth(0).click();
    await expectState(page, id, "melee", [1, 0]);

    await sheet.locator('[data-action="restoreRoutineAttacks"]').click();
    await expectState(page, id, "melee", [0, 0]);
    await sheet.locator('[data-action="stopAttackRoutine"]').click();
    await expectState(page, id, null, []);
  });

  test("simultaneous attacks can't exceed the attacks left and are all counted", async ({ page }) => {
    const id = await create(page, MANTICORE);
    const made = await page.evaluate(async (id) => {
      const actor = game.actors.get(id);
      // one object throughout, as a macro would: every update replaces the one the actor has
      const routines = actor.system.attackRoutines;
      await routines.activate("melee00000000000");
      const attacks = [0, 0, 0].map((index) => routines.attack(index, { skipDialog: true }));
      return Promise.all(attacks);
    }, id);
    expect(made).toEqual([true, true, false]);
    await expectState(page, id, "melee", [2, 0]);
  });

  test("switching asks for confirmation only after an attack", async ({ page }) => {
    const id = await create(page, MANTICORE);
    const sheet = await openActorSheet(page, id);
    const use = (name) => row(sheet, name).locator('[data-action="useAttackRoutine"]').click();
    await use("melee");
    await expectState(page, id, "melee", [0, 0]);
    await use("volley");
    await expectState(page, id, "volley", [0]);

    await dots(sheet, 0).nth(4).click();
    await expectState(page, id, "volley", [2]);
    await use("melee");
    await dialog(page, "Switch Attack Routine").locator('[data-action="no"]').click();
    // It fades out, and would still match while the next one opens.
    await expect(dialog(page, "Switch Attack Routine")).toHaveCount(0);
    await expectState(page, id, "volley", [2]);
    await use("melee");
    await dialog(page, "Switch Attack Routine").locator('[data-action="yes"]').click();
    await expectState(page, id, "melee", [0, 0]);
  });

  test("the weapon slot asks which weapon to use, unless there is only one", async ({ page }) => {
    const id = await create(page, {
      name: "Centaur",
      type: "monster",
      items: [weapon("Hoof"), weapon("Lance", "spearsPolearms"), weapon("Bow", "bowsCrossbows")],
      system: { attackRoutines: { list: [routine("charge", "", [[null, 3]])], active: idOf("charge"), used: [0] } },
    });
    const sheet = await openActorSheet(page, id);

    await attack(sheet, 0).click();
    const menu = page.locator("#context-menu .context-item");
    await expect(menu).toHaveText(["Bow", "Lance"]);
    await menu.filter({ hasText: "Lance" }).click();
    await expect(throwDialog(page)).toContainText("Lance");
    await confirmThrow(page);
    await expectState(page, id, "charge", [1]);

    await page.evaluate((id) => game.actors.get(id).items.getName("Lance").delete(), id);
    await expect(sheet.locator("[data-weapon-menu]")).toHaveCount(0);
    await attack(sheet, 0).click();
    await confirmThrow(page);
    await expectState(page, id, "charge", [2]);

    await page.evaluate((id) => game.actors.get(id).items.getName("Bow").delete(), id);
    await expect(attack(sheet, 0)).toBeDisabled();
    await expect(sheet.locator('[data-entry="0"]')).toContainText("No weapon to attack with");
  });

  test("an entry whose item was deleted stays and is flagged", async ({ page }) => {
    const id = await create(page, MANTICORE);
    const sheet = await openActorSheet(page, id);
    await row(sheet, "melee").locator('[data-action="useAttackRoutine"]').click();
    await page.evaluate((id) => game.actors.get(id).items.getName("Claw").delete(), id);
    await expect(row(sheet, "melee")).toContainText("3 attacks (2 × Missing item, 1 × Bite)");
    await expect(attack(sheet, 0)).toBeDisabled();
    await expect(sheet.locator('[data-entry="0"]')).toContainText("This item was deleted");
    await expect(attack(sheet, 1)).toBeEnabled();
  });

  test("methods and getters read current data from an object that was replaced", async ({ page }) => {
    const id = await create(page, MANTICORE);
    const result = await page.evaluate(async (id) => {
      const actor = game.actors.get(id);
      const routines = actor.system.attackRoutines;
      const before = routines.activeRoutine;
      await routines.activate("melee00000000000");
      await routines.setAttacksLeft(0, 1);
      await routines.save({ ...routines.get("melee00000000000"), name: "Maul" });
      return {
        replaced: routines !== actor.system.attackRoutines,
        before,
        name: routines.get("melee00000000000").name,
        active: [routines.activeRoutine.routine.name, routines.activeRoutine.used],
        hasUsedAttacks: routines.hasUsedAttacks,
        context: routines.prepareContext().map(({ name, isActive }) => [name, isActive]),
      };
    }, id);
    expect(result).toEqual({
      replaced: true,
      before: null,
      name: "Maul",
      active: ["Maul", [1, 0]],
      hasUsedAttacks: true,
      context: [
        ["Maul", true],
        ["Spike volley", false],
      ],
    });
  });

  test("editing the active routine keeps its used attacks", async ({ page }) => {
    const id = await create(page, MANTICORE);
    await page.evaluate(async (id) => {
      const actor = game.actors.get(id);
      await actor.update({ "system.attackRoutines": { active: "melee00000000000", used: [2, 1] } });
      const entry = (itemId, count) => ({ itemId, count });
      const entries = [entry("Bite000000000000", 3), entry("Spike00000000000", 1), entry("Claw000000000000", 1)];
      await actor.system.attackRoutines.save({ id: "melee00000000000", name: "", entries });
    }, id);
    await expectState(page, id, "melee", [1, 0, 1]);
  });

  test("a sheet that can't be edited shows the routines without controls", async ({ page }) => {
    const collection = await page.evaluate(async (data) => {
      const { CompendiumCollection } = foundry.documents.collections;
      const pack = await CompendiumCollection.createCompendium({
        type: "Actor",
        label: "Locked",
        name: "locked-routines",
      });
      const [actor] = await Actor.implementation.createDocuments([data], { pack: pack.collection });
      await actor.update({ "system.attackRoutines": { active: "melee00000000000", used: [1, 0] } });
      await pack.configure({ locked: true });
      await actor.sheet.render({ force: true });
      return pack.collection;
    }, MANTICORE);
    try {
      const block = page.locator(".attack-routines");
      await expect(block.locator(".attack-routine")).toHaveCount(2);
      await expect(dotsLeft(block, 0)).toHaveCount(1);
      await expect(block.locator("button, [data-action]")).toHaveCount(0);
    } finally {
      await page.evaluate(async (collection) => {
        for (const app of foundry.applications.instances.values()) {
          if (app.document?.pack === collection) await app.close({ animate: false });
        }
        const pack = game.packs.get(collection);
        await pack.configure({ locked: false });
        await pack.deleteCompendium();
      }, collection);
    }
  });

  test("characters have no Attack Routines", async ({ page }) => {
    const id = await createActor(page, { name: "Fighter", type: "character" });
    expect((await readStored(page, "Actor", id)).system).not.toHaveProperty("attackRoutines");
  });
});

test.describe("Attack Routines in combat", () => {
  test("a new round and the end of combat clear them, for each token on its own", async ({ page }) => {
    const id = await create(page, MANTICORE);
    const tokens = [await placeToken(page, id), await placeToken(page, id, { token: { x: 500 } })];
    const read = () =>
      page.evaluate(
        (tokens) =>
          tokens.map((id) => {
            const { active, used } = game.scenes.viewed.tokens.get(id).actor.system.attackRoutines;
            return [active, [...used]];
          }),
        tokens,
      );
    const attackWith = (index, used) =>
      page.evaluate(
        ([id, used]) =>
          game.scenes.viewed.tokens
            .get(id)
            .actor.update({ "system.attackRoutines": { active: "melee00000000000", used } }),
        [tokens[index], used],
      );
    const NONE = [null, []];

    await page.evaluate(async (tokens) => {
      const scene = game.scenes.viewed;
      const combat = await Combat.implementation.create({ scene: scene.id, active: true });
      const data = tokens.map((tokenId, i) => ({
        tokenId,
        sceneId: scene.id,
        actorId: scene.tokens.get(tokenId).actorId,
        initiative: 6 - i,
      }));
      await combat.createEmbeddedDocuments("Combatant", data);
      await combat.update({ round: 1, turn: 0 });
    }, tokens);

    await attackWith(0, [1, 0]);
    expect(await read()).toEqual([[idOf("melee"), [1, 0]], NONE]);
    await attackWith(1, [0, 1]);

    // another turn, or going back one, gives nothing back
    await page.evaluate(() => game.combat.nextTurn());
    await page.evaluate(() => game.combat.previousTurn());
    await page.evaluate(() => game.combat.nextTurn());
    expect(await read()).toEqual([
      [idOf("melee"), [1, 0]],
      [idOf("melee"), [0, 1]],
    ]);

    await page.evaluate(() => game.combat.nextRound());
    await expect.poll(read).toEqual([NONE, NONE]);

    await attackWith(1, [2, 1]);
    await page.evaluate(() => game.combat.delete());
    await expect.poll(read).toEqual([NONE, NONE]);
  });
});

test.describe("Attack Routines migration", () => {
  /** A weapon as the old code stored it: a marker color and an attack counter. */
  const oldWeapon = (name, pattern, max, version) => ({
    _id: idOf(name),
    name,
    type: "weapon",
    system: { _schemaVersion: version, ...(pattern ? { pattern } : {}), counter: { value: 0, max } },
  });
  const monster = (name, items, version, type = "monster") => ({
    _id: idOf(name),
    name,
    type,
    system: { _schemaVersion: version },
    items: [
      ...items.map(([name, pattern, max]) => oldWeapon(name, pattern, max, version)),
      { _id: idOf("Skill"), name: "Skill", type: "ability", system: { _schemaVersion: version, pattern: "green" } },
    ],
  });
  const readList = async (page, name, pack) => {
    const { system } = await readStored(page, "Actor", idOf(name), pack);
    return system.attackRoutines.list.map(({ entries }) => entries.map(({ itemId, count }) => [itemId, count]));
  };

  // version 2 has an earlier phase, which writes the items through the current schema first
  for (const version of [OLD_VERSION, 2]) {
    test(`turns colors and counters into routines, from version ${version}`, async ({ page }) => {
      const pack = await page.evaluate(async () => {
        const { CompendiumCollection } = foundry.documents.collections;
        const options = { type: "Actor", label: "Old monsters", name: "old-routine-monsters" };
        return (await CompendiumCollection.createCompendium(options)).collection;
      });
      try {
        const gargoyle = [
          ["Claws", "green", 2],
          ["Bite", "green", 1],
          ["Tail", "red", 1],
        ];
        await storeRaw(page, "Actor", [
          monster("Gargoyle", gargoyle, version),
          // default colors group nothing
          monster(
            "Dwarf",
            [
              ["Axe", "white", 1],
              ["Hammer", "transparent", 1],
              ["Fists", undefined, 2],
              ["Crossbow", "white", 0],
            ],
            version,
          ),
          monster("Hero", gargoyle, version, "character"),
        ]);
        await storeRaw(page, "Actor", [monster("Packed", gargoyle, version)], pack);
        await migrateWorldFrom(page, version);
        await reloadWorld(page);

        const expected = [
          [
            [idOf("Claws"), 2],
            [idOf("Bite"), 1],
          ],
        ];
        expect(await readList(page, "Gargoyle")).toEqual(expected);
        expect(await readList(page, "Packed", pack)).toEqual(expected);
        expect(await readList(page, "Dwarf")).toEqual([[[idOf("Fists"), 2]]]);
        const hero = await readStored(page, "Actor", idOf("Hero"));
        expect(hero.system).not.toHaveProperty("attackRoutines");
        const { items } = await readStored(page, "Actor", idOf("Gargoyle"));
        for (const { system } of [...items, ...hero.items]) {
          expect(system).not.toHaveProperty("pattern");
          expect(system).not.toHaveProperty("counter");
        }

        // running it again changes nothing
        await page.evaluate(() => game.acks.debug.forceWorldMigration(0));
        expect(await readList(page, "Gargoyle")).toEqual(expected);
      } finally {
        await page.evaluate((pack) => game.packs.get(pack)?.deleteCompendium(), pack);
      }
    });
  }

  test("an unlinked token keeps using its actor's routines", async ({ page }) => {
    const claws = [["Claws", "red", 2]];
    await storeRaw(page, "Actor", [monster("Ghoul", claws, OLD_VERSION)]);
    await storeRaw(page, "Scene", [
      {
        _id: idOf("Crypt"),
        name: "Crypt",
        tokens: [
          {
            _id: idOf("GhoulToken"),
            name: "Ghoul",
            actorId: idOf("Ghoul"),
            actorLink: false,
            delta: {
              _id: idOf("GhoulToken"),
              system: { _schemaVersion: OLD_VERSION, hp: { value: 1 } },
              items: [oldWeapon("Extra", "red", 1, OLD_VERSION)],
            },
          },
        ],
      },
    ]);
    await migrateWorldFrom(page, OLD_VERSION);
    const entries = await page.evaluate(
      ([scene, token]) =>
        game.scenes
          .get(scene)
          .tokens.get(token)
          .actor.system.attackRoutines.list.map((routine) => routine.entries),
      [idOf("Crypt"), idOf("GhoulToken")],
    );
    expect(entries).toEqual([[{ itemId: idOf("Claws"), count: 2 }]]);
  });
});
