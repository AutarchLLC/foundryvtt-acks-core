/* global RollTable, game, ui */
import {
  createActor,
  enter,
  expect,
  latestChatMessage,
  openActorSheet,
  openActorSheetTab,
  test,
} from "../support/foundry.mjs";
import { migrateWorldFrom, readStored, reloadWorld, storeRaw } from "../support/stored-data.mjs";

const EMPTY_ENTRY = { collectiveNoun: "", number: "", entryRef: "" };

test.describe("monster encounter characteristics", () => {
  test("a new monster has no Lair Chance, no Encounters, no Treasure Types and no XP Value", async ({ page }) => {
    const id = await createActor(page, { name: "New monster", type: "monster" });

    const { system } = await readStored(page, "Actor", id);
    expect(system.encounter).toEqual({
      lairChance: null,
      xpValue: null,
      dungeon: { outside: EMPTY_ENTRY, lair: EMPTY_ENTRY },
      wilderness: { outside: EMPTY_ENTRY, lair: EMPTY_ENTRY },
    });
    expect(system.details.alignment).toBe("neutral");
    expect(system.details.treasureTypes).toEqual([]);
    expect(system.details).not.toHaveProperty("appearing");
    expect(system.details).not.toHaveProperty("treasure");
  });

  test("a new character is Neutral", async ({ page }) => {
    const id = await createActor(page, { name: "New character", type: "character" });

    const { system } = await readStored(page, "Actor", id);
    expect(system.details.alignment).toBe("neutral");
    expect(system).not.toHaveProperty("encounter");
  });

  test("invalid values are rejected", async ({ page }) => {
    const id = await createActor(page, { name: "Invalid monster", type: "monster" });

    const errors = await page.evaluate((id) => {
      const { fields } = game.actors.get(id).system.schema;
      const invalid = (field, value) => !!field.validate(value);
      const entry = fields.encounter.fields.dungeon.fields.outside.fields;
      return [
        invalid(fields.encounter.fields.lairChance, -1),
        invalid(fields.encounter.fields.lairChance, 101),
        invalid(fields.encounter.fields.lairChance, 12.5),
        invalid(entry.entryRef, "dungeon.outside.extra"),
        invalid(fields.details.fields.alignment, "Good"),
        invalid(fields.encounter.fields.xpValue, -5),
        invalid(fields.encounter.fields.xpValue, 2.5),
      ];
    }, id);

    expect(errors).toEqual(Array(7).fill(true));
  });
});

test.describe("encounter characteristics migration", () => {
  /**
   * A raw actor at schema version 11.
   * @param {string} _id
   * @param {"character"|"monster"} type
   * @param {object} system
   */
  const legacy = (_id, type, system) => ({ _id, name: _id, type, system: { _schemaVersion: 11, ...system } });

  test("monsters move Number Appearing, Treasure, XP and Alignment to the new fields", async ({ page }) => {
    await storeRaw(page, "Actor", [
      legacy("orcMonster000001", "monster", {
        details: {
          biography: "<p>Orcs</p>",
          alignment: "c",
          xp: "15",
          treasure: { table: "@UUID[RollTable.treasureTypeJ001]{Treasure Type J}", type: "" },
          appearing: { d: "2d4", w: "0" },
        },
      }),
      legacy("oddMonster000001", "monster", {
        details: {
          biography: "<p>Odd</p>",
          alignment: "Chaotic Evil",
          xp: "lots",
          treasure: { table: "", type: "" },
          appearing: { d: "", w: "1d10" },
        },
      }),
      legacy("zeroXpMonster001", "monster", { details: { alignment: "LAWFUL", xp: 0 } }),
    ]);

    await migrateWorldFrom(page, 11);
    await reloadWorld(page);

    const orc = (await readStored(page, "Actor", "orcMonster000001")).system;
    expect(orc._schemaVersion).toBeGreaterThanOrEqual(12);
    expect(orc.encounter.dungeon.outside).toEqual({ collectiveNoun: "", number: "2d4", entryRef: "" });
    expect(orc.encounter.wilderness.outside.number).toBe("");
    expect(orc.details).not.toHaveProperty("appearing");
    expect(orc.details).not.toHaveProperty("treasure");
    expect(orc.details.treasureTypes).toEqual([
      { name: "Treasure Type J", note: "", table: "RollTable.treasureTypeJ001" },
    ]);
    expect(orc.encounter.xpValue).toBe(15);
    expect(orc.details.alignment).toBe("chaotic");
    expect(orc.details.monsterEntry.notes).toBe("<p>Orcs</p>");
    expect(orc.details).not.toHaveProperty("biography");

    const odd = (await readStored(page, "Actor", "oddMonster000001")).system;
    expect(odd.encounter.dungeon.outside.number).toBe("");
    expect(odd.encounter.wilderness.outside.number).toBe("1d10");
    expect(odd.details.treasureTypes).toEqual([]);
    expect(odd.encounter.xpValue).toBeNull();
    expect(odd.details.alignment).toBe("neutral");
    expect(odd.details.monsterEntry.notes).toBe("<p>Odd</p><p>Alignment before migration: Chaotic Evil</p>");

    const zero = (await readStored(page, "Actor", "zeroXpMonster001")).system;
    expect(zero.encounter.xpValue).toBe(0);
    expect(zero.details.alignment).toBe("lawful");
  });

  test("characters get one of the three Alignments, keeping other text in their notes", async ({ page }) => {
    await storeRaw(page, "Actor", [
      legacy("lawfulChar000001", "character", { details: { alignment: " Lawful ", notes: "" } }),
      legacy("oddChar000000001", "character", { details: { alignment: "Lawful Good", notes: "<p>Notes</p>" } }),
    ]);

    await migrateWorldFrom(page, 11);
    await reloadWorld(page);

    const lawful = (await readStored(page, "Actor", "lawfulChar000001")).system.details;
    expect(lawful.alignment).toBe("lawful");
    expect(lawful.notes).toBe("");

    const odd = (await readStored(page, "Actor", "oddChar000000001")).system.details;
    expect(odd.alignment).toBe("neutral");
    expect(odd.notes).toBe("<p>Notes</p><p>Alignment before migration: Lawful Good</p>");
  });

  test("a system compendium monster is converted in memory", async ({ page }) => {
    const gargoyle = await page.evaluate(async () => {
      const actor = await game.packs.get("acks.acks-monsters").getDocument("wEn0ghP4RfiUXeFS");
      return actor.system.toObject();
    });

    expect(gargoyle.encounter.dungeon.outside.number).toBe("1d6");
    expect(gargoyle.encounter.wilderness.outside.number).toBe("2d4");
    expect(gargoyle.details.alignment).toBe("chaotic");
    expect(gargoyle.encounter.xpValue).toBe(135);
    expect(gargoyle.details.treasureTypes).toEqual([]);
  });
});

/**
 * Encounter of the orc example in #299, with plain numbers so the totals are known: a Village is 2 Warbands, a
 * Warband is 2 Gangs, a Gang is 3 orcs.
 * @param {object} [changes]  Merged into `system.encounter`
 */
function orcEncounter(changes = {}) {
  return {
    lairChance: null,
    dungeon: {
      outside: { collectiveNoun: "Gang", number: "3", entryRef: "" },
      lair: { collectiveNoun: "Lair", number: "1", entryRef: "wilderness.outside" },
    },
    wilderness: {
      outside: { collectiveNoun: "Warband", number: "2", entryRef: "dungeon.outside" },
      lair: { collectiveNoun: "Village", number: "2", entryRef: "wilderness.outside" },
    },
    ...changes,
  };
}

/**
 * Roll a whole encounter, or one entry when `key` is given, and return the new chat message's data, or null.
 * @param {import("@playwright/test").Page} page
 * @param {string} actorId
 * @param {{setting?: string, key?: string}} what
 */
function roll(page, actorId, { setting, key }) {
  return page.evaluate(
    async ({ actorId, setting, key }) => {
      const actor = game.actors.get(actorId);
      const outcome = key ? await actor.rollEncounterEntry(key) : await actor.rollEncounter(setting);
      const message = outcome?.message;
      return message
        ? { id: message.id, whisper: message.whisper, blind: message.blind, rolls: message.rolls.length }
        : null;
    },
    { actorId, setting, key },
  );
}

test.describe("encounter rolls", () => {
  test("in the Lair, references are followed and every creature is added up", async ({ page }) => {
    const id = await createActor(page, {
      name: "Orc",
      type: "monster",
      system: { encounter: orcEncounter({ lairChance: 100 }) },
    });

    const message = await roll(page, id, { setting: "wilderness" });

    const card = await latestChatMessage(page);
    await expect(card.locator("[data-encounter-lair]")).toContainText("Lair");
    await expect(card.locator("[data-encounter-entry]")).toHaveText("Village (2 × Warband)");
    await expect(card.locator("[data-encounter-total]")).toHaveText("12");
    // d100, the Village, 2 Warbands, 4 Gangs
    expect(message.rolls).toBe(8);
  });

  test("without a Lair Chance the outside entry is rolled without a d100", async ({ page }) => {
    const id = await createActor(page, { name: "Orc", type: "monster", system: { encounter: orcEncounter() } });

    const message = await roll(page, id, { setting: "wilderness" });

    const card = await latestChatMessage(page);
    await expect(card.locator("[data-encounter-entry]")).toHaveText("Warband (2 × Gang)");
    await expect(card.locator("[data-encounter-total]")).toHaveText("6");
    expect(message.rolls).toBe(3);
  });

  test("without an in-Lair entry no d100 is rolled, whatever the Lair Chance", async ({ page }) => {
    const encounter = orcEncounter({ lairChance: 100 });
    encounter.dungeon.lair.number = "";
    const id = await createActor(page, { name: "Orc", type: "monster", system: { encounter } });

    const message = await roll(page, id, { setting: "dungeon" });

    const card = await latestChatMessage(page);
    await expect(card.locator("[data-encounter-lair]")).toHaveCount(0);
    await expect(card.locator("[data-encounter-entry]")).toHaveText("Gang (3)");
    await expect(card.locator("[data-encounter-total]")).toHaveText("3");
    expect(message.rolls).toBe(1);
  });

  test("a single entry is rolled on its own, following its references", async ({ page }) => {
    const id = await createActor(page, { name: "Orc", type: "monster", system: { encounter: orcEncounter() } });

    await roll(page, id, { key: "dungeon.lair" });

    const card = await latestChatMessage(page);
    await expect(card.locator("[data-encounter-entry]")).toHaveText("Lair (1 × Warband)");
    await expect(card.locator("[data-encounter-total]")).toHaveText("6");
  });

  test("a public roll is whispered to the GM; blind stays blind", async ({ page }) => {
    const id = await createActor(page, { name: "Orc", type: "monster", system: { encounter: orcEncounter() } });
    const gmIds = await page.evaluate(() => game.users.filter((u) => u.isGM).map((u) => u.id));
    const initial = await page.evaluate(() => game.settings.get("core", "messageMode"));

    try {
      await page.evaluate(() => game.settings.set("core", "messageMode", "public"));
      const publicRoll = await roll(page, id, { setting: "dungeon" });
      expect(publicRoll.whisper.sort()).toEqual(gmIds.sort());
      expect(publicRoll.blind).toBe(false);

      await page.evaluate(() => game.settings.set("core", "messageMode", "blind"));
      const blindRoll = await roll(page, id, { setting: "dungeon" });
      expect(blindRoll.blind).toBe(true);
    } finally {
      await page.evaluate((mode) => game.settings.set("core", "messageMode", mode), initial);
    }
  });

  for (const [title, setting, encounter, error] of [
    ["both entries absent", "dungeon", orcEncounter({ dungeon: {} }), "None in this setting"],
    [
      "the chosen entry absent",
      "wilderness",
      orcEncounter({ wilderness: { lair: { collectiveNoun: "Village", number: "1d10", entryRef: "" } } }),
      "has no Number Encountered",
    ],
    [
      "a loop",
      "dungeon",
      orcEncounter({
        dungeon: { outside: { collectiveNoun: "Gang", number: "1", entryRef: "wilderness.outside" } },
      }),
      "loop",
    ],
    [
      "a reference to an absent entry",
      "dungeon",
      orcEncounter({ dungeon: { outside: { collectiveNoun: "Gang", number: "1", entryRef: "dungeon.lair" } } }),
      "has no Number Encountered",
    ],
    [
      "an invalid formula",
      "dungeon",
      orcEncounter({ dungeon: { outside: { collectiveNoun: "Gang", number: "2d4 +", entryRef: "" } } }),
      "2d4 +",
    ],
  ]) {
    test(`a roll stops with an error on ${title}`, async ({ page }) => {
      // entries left out of the test data are empty
      const id = await createActor(page, { name: "Orc", type: "monster", system: { encounter } });
      await page.evaluate(() => {
        globalThis.encounterErrors = [];
        const error = ui.notifications.error.bind(ui.notifications);
        ui.notifications.error = (text, options) => {
          globalThis.encounterErrors.push(text);
          ui.notifications.error = error;
          return error(text, options);
        };
      });

      const message = await roll(page, id, { setting });

      expect(message).toBeNull();
      const errors = await page.evaluate(() => globalThis.encounterErrors);
      expect(errors).toHaveLength(1);
      expect(errors[0]).toContain(error);
      expect(await page.evaluate(() => game.messages.size)).toBe(0);
    });
  }
});

test("an encounter roll can be resolved without a message, and stays with the GM when public is asked for", async ({
  page,
}) => {
  const id = await createActor(page, { name: "Orc", type: "monster", system: { encounter: orcEncounter() } });
  const { silent, whispered } = await page.evaluate(async (id) => {
    const actor = game.actors.get(id);
    const { total, targetValue, isSuccess, message } = await actor.rollEncounter("dungeon", { createMessage: false });
    const silent = { total, targetValue, isSuccess, message, posted: game.messages.size };
    const outcome = await actor.rollEncounterEntry("dungeon.outside", { messageMode: "public" });
    return { silent, whispered: outcome.message.whisper.length > 0 };
  }, id);
  expect(silent).toEqual({ total: 3, targetValue: null, isSuccess: null, message: null, posted: 0 });
  expect(whispered).toBe(true);
});

test.describe("encounter tab", () => {
  test("the header keeps Reaction and Morale only", async ({ page }) => {
    const id = await createActor(page, { name: "Orc", type: "monster" });
    const header = (await openActorSheet(page, id)).locator(".sheet-header");

    await expect(header.locator('[data-action="rollReaction"]')).toHaveCount(1);
    await expect(header.locator('[name="system.details.morale.base"]')).toHaveCount(1);
    for (const name of ["system.details.alignment", "system.encounter.xpValue"]) {
      await expect(header.locator(`[name="${name}"]`)).toHaveCount(0);
    }
    await expect(
      header.locator('[data-action="rollDungeonEncounter"], [data-action="rollWildernessEncounter"]'),
    ).toHaveCount(0);
  });

  test("values entered on the Encounter tab are stored", async ({ page }) => {
    const id = await createActor(page, { name: "Orc", type: "monster" });
    const tab = await openActorSheetTab(page, id, "encounter");

    const field = (name) => tab.locator(`[name="${name}"]`);
    await enter(page, id, field("system.encounter.lairChance"), "35");
    await enter(page, id, field("system.details.alignment"), "chaotic");
    await enter(page, id, field("system.encounter.xpValue"), "15");
    await enter(page, id, field("system.encounter.dungeon.outside.collectiveNoun"), "Gang");
    await enter(page, id, field("system.encounter.dungeon.outside.number"), "2d4");

    await expect(tab.locator('[data-entry="dungeon.outside"] [data-entry-summary]')).toHaveText("Gang (2d4)");
    let { system } = await readStored(page, "Actor", id);
    expect(system.encounter.lairChance).toBe(35);
    expect(system.encounter.dungeon.outside).toEqual({ collectiveNoun: "Gang", number: "2d4", entryRef: "" });
    expect(system.details.alignment).toBe("chaotic");
    expect(system.encounter.xpValue).toBe(15);

    await enter(page, id, field("system.encounter.lairChance"), "");
    await enter(page, id, field("system.encounter.xpValue"), "");
    ({ system } = await readStored(page, "Actor", id));
    expect(system.encounter.lairChance).toBeNull();
    expect(system.encounter.xpValue).toBeNull();
  });

  test("the reference picker offers only entries that exist and close no loop", async ({ page }) => {
    const encounter = orcEncounter();
    encounter.dungeon.lair = { collectiveNoun: "", number: "", entryRef: "" };
    const id = await createActor(page, { name: "Orc", type: "monster", system: { encounter } });
    const tab = await openActorSheetTab(page, id, "encounter");

    const options = (key) =>
      tab.locator(`[name="system.encounter.${key}.entryRef"] option`).evaluateAll((els) => els.map((e) => e.value));
    // the Gang is counted by the Warband, which the Village counts: counting either would close a loop
    expect(await options("dungeon.outside")).toEqual([""]);
    // the Dungeon Lair has no Number Encountered
    expect(await options("wilderness.lair")).toEqual(["", "dungeon.outside", "wilderness.outside"]);
    await expect(tab.locator('[data-entry="wilderness.lair"] [data-entry-summary]')).toHaveText(
      "Village (2 × Warband)",
    );

    await tab.locator('[name="system.encounter.wilderness.lair.entryRef"]').selectOption("dungeon.outside");
    await expect(tab.locator('[data-entry="wilderness.lair"] [data-entry-summary]')).toHaveText("Village (2 × Gang)");
    expect((await readStored(page, "Actor", id)).system.encounter.wilderness.lair.entryRef).toBe("dungeon.outside");
  });

  test("the roll buttons post the encounter and a single entry to chat", async ({ page }) => {
    const id = await createActor(page, { name: "Orc", type: "monster", system: { encounter: orcEncounter() } });
    const tab = await openActorSheetTab(page, id, "encounter");

    const messageCount = () => page.evaluate(() => game.messages.size);

    await tab.locator('[data-action="rollEncounter"][data-setting="wilderness"]').click();
    await expect.poll(messageCount).toBe(1);
    await expect((await latestChatMessage(page)).locator("[data-encounter-total]")).toHaveText("6");

    await tab.locator('[data-entry="dungeon.outside"] [data-action="rollEncounterEntry"]').click();
    await expect.poll(messageCount).toBe(2);
    await expect((await latestChatMessage(page)).locator("[data-encounter-entry]")).toHaveText("Gang (3)");
  });

  test("a roll button is disabled while its roll would fail, with the reason as its tooltip", async ({ page }) => {
    const encounter = orcEncounter();
    encounter.dungeon.lair = { ...EMPTY_ENTRY };
    const id = await createActor(page, { name: "Orc", type: "monster", system: { encounter } });
    const tab = await openActorSheetTab(page, id, "encounter");

    const entryButton = (key) => tab.locator(`[data-entry="${key}"] .rollable-header`);
    const settingButton = (setting) => tab.locator(`table[data-setting="${setting}"] thead .rollable-header`);
    const allButtons = [
      entryButton("dungeon.outside"),
      entryButton("wilderness.outside"),
      entryButton("wilderness.lair"),
      settingButton("dungeon"),
      settingButton("wilderness"),
    ];

    // an absent entry cannot be rolled, but the Dungeon roll never picks it without a Lair Chance
    await expect(entryButton("dungeon.lair")).toHaveAttribute("aria-disabled", "true");
    await expect(entryButton("dungeon.lair")).not.toHaveAttribute("data-action");
    await expect(entryButton("dungeon.lair")).toHaveAttribute(
      "data-tooltip",
      "Dungeon Lair has no Number Encountered.",
    );
    for (const button of allButtons) await expect(button).not.toHaveAttribute("aria-disabled");

    // a broken Gang breaks every entry that counts it, and both settings
    await enter(page, id, tab.locator('[name="system.encounter.dungeon.outside.number"]'), "2d4 +");
    for (const button of allButtons) {
      await expect(button).toHaveAttribute("aria-disabled", "true");
      await expect(button).toHaveAttribute("data-tooltip", "Gang has an invalid Number Encountered: 2d4 +");
    }

    await enter(page, id, tab.locator('[name="system.encounter.dungeon.outside.number"]'), "3");
    for (const button of allButtons) await expect(button).toHaveAttribute("data-action");
  });

  test("a whole-encounter roll is disabled only when the Lair Chance can pick a broken entry", async ({ page }) => {
    const encounter = orcEncounter();
    encounter.wilderness.outside = { ...EMPTY_ENTRY };
    encounter.wilderness.lair = { collectiveNoun: "Village", number: "2", entryRef: "" };
    encounter.lairChance = 100;
    const id = await createActor(page, { name: "Orc", type: "monster", system: { encounter } });
    const tab = await openActorSheetTab(page, id, "encounter");
    const wilderness = tab.locator('table[data-setting="wilderness"] thead .rollable-header');

    // always in the Lair: the absent outside entry is never picked
    await expect(wilderness).toHaveAttribute("data-action", "rollEncounter");

    await enter(page, id, tab.locator('[name="system.encounter.lairChance"]'), "50");
    await expect(wilderness).toHaveAttribute("aria-disabled", "true");
    await expect(wilderness).toHaveAttribute("data-tooltip", "Wilderness has no Number Encountered.");
  });

  test("Treasure Types are added, edited, linked to a dropped table, unlinked and deleted", async ({ page }) => {
    const id = await createActor(page, { name: "Orc", type: "monster" });
    const tableId = await page.evaluate(async () => (await RollTable.implementation.create({ name: "Type J" })).id);
    const tab = await openActorSheetTab(page, id, "encounter");
    const stored = async () => (await readStored(page, "Actor", id)).system.details.treasureTypes;

    try {
      await tab.locator('[data-action="addTreasureType"]').click();
      await enter(page, id, tab.locator('[name="system.details.treasureTypes.0.name"]'), "R");
      await enter(page, id, tab.locator('[name="system.details.treasureTypes.0.note"]'), "in lair");
      expect(await stored()).toEqual([{ name: "R", note: "in lair", table: null }]);

      // what dropping the table on the sheet does; nothing is rolled
      await page.evaluate(
        ({ id, tableId }) =>
          game.actors.get(id).sheet._onDropRollTable(new DragEvent("drop"), game.tables.get(tableId)),
        { id, tableId },
      );
      expect(await stored()).toEqual([
        { name: "R", note: "in lair", table: null },
        { name: "Type J", note: "", table: `RollTable.${tableId}` },
      ]);
      expect(await page.evaluate(() => game.messages.size)).toBe(0);

      // editing another row keeps the link
      await enter(page, id, tab.locator('[name="system.details.treasureTypes.0.note"]'), "individual");
      expect((await stored())[1].table).toBe(`RollTable.${tableId}`);
      await expect(tab.locator('.treasure-type[data-index="1"] .content-link')).toContainText("Type J");

      await tab.locator('.treasure-type[data-index="1"] [data-action="unlinkTreasureTable"]').click();
      expect((await stored())[1]).toEqual({ name: "Type J", note: "", table: null });

      await tab.locator('.treasure-type[data-index="0"] [data-action="deleteTreasureType"]').click();
      await expect(tab.locator(".treasure-type")).toHaveCount(1);
      expect(await stored()).toEqual([{ name: "Type J", note: "", table: null }]);
    } finally {
      await page.evaluate((id) => game.tables.get(id)?.delete(), tableId);
    }
  });
});
