/* global game */
import { createActor, expect, joinWorld, openActorSheet, openActorSheetTab, test } from "../support/foundry.mjs";
import { migrateWorldFrom, readStored, reloadWorld, storeRaw } from "../support/stored-data.mjs";

const SECTIONS = ["description", "combat", "ecology", "spoils", "encounter", "lore", "notes"];
const HEADINGS = ["Description", "Combat", "Ecology", "Spoils", "Encounter", "Lore", "Notes"];
/** Fixture user with the Player role (e2e/fixtures/world/users/player.json). */
const PLAYER_USER = "Player";
const EMPTY_ENTRY = Object.fromEntries(SECTIONS.map((section) => [section, ""]));

test.describe("monster entry", () => {
  test("a new monster has an empty Monster Entry and no biography", async ({ page }) => {
    const id = await createActor(page, { name: "New monster", type: "monster" });

    const { system } = await readStored(page, "Actor", id);
    expect(system.details.monsterEntry).toEqual(EMPTY_ENTRY);
    expect(system.details).not.toHaveProperty("biography");
  });

  test("a new character has no Monster Entry and keeps its Biography and Notes", async ({ page }) => {
    const id = await createActor(page, { name: "New character", type: "character" });

    const { system } = await readStored(page, "Actor", id);
    expect(system.details).not.toHaveProperty("monsterEntry");
    expect(system.details.biography).toBe("");
    expect(system.details.notes).toBe("");
  });

  test("text in every section is stored and survives a reload", async ({ page }) => {
    const id = await createActor(page, { name: "Described monster", type: "monster" });
    const monsterEntry = Object.fromEntries(SECTIONS.map((section) => [section, `<p>The ${section}.</p>`]));

    await page.evaluate(
      ([id, monsterEntry]) => game.actors.get(id).update({ "system.details.monsterEntry": monsterEntry }),
      [id, monsterEntry],
    );
    await reloadWorld(page);

    const { system } = await readStored(page, "Actor", id);
    expect(system.details.monsterEntry).toEqual(monsterEntry);
  });
});

test.describe("monster entry migration", () => {
  /**
   * A raw actor at schema version 13.
   * @param {string} _id
   * @param {"character"|"monster"} type
   * @param {object} system
   */
  const legacy = (_id, type, system) => ({ _id, name: _id, type, system: { _schemaVersion: 13, ...system } });

  test("a monster's biography moves to its Entry Notes; a character's stays", async ({ page }) => {
    await storeRaw(page, "Actor", [
      legacy("bioMonster000001", "monster", { details: { biography: "<p>Old notes</p>" } }),
      legacy("bothMonster00001", "monster", {
        details: { biography: "<p>Old notes</p>", monsterEntry: { notes: "<p>New notes</p>" } },
      }),
      legacy("emptyMonster0001", "monster", { details: { biography: "" } }),
      legacy("bioCharacter0001", "character", { details: { biography: "<p>Life story</p>", notes: "<p>Notes</p>" } }),
    ]);

    await migrateWorldFrom(page, 13);
    await reloadWorld(page);

    const stored = async (id) => (await readStored(page, "Actor", id)).system;

    const bio = await stored("bioMonster000001");
    expect(bio._schemaVersion).toBeGreaterThanOrEqual(14);
    expect(bio.details.monsterEntry.notes).toBe("<p>Old notes</p>");
    expect(bio.details).not.toHaveProperty("biography");
    expect(await page.evaluate(() => game.actors.get("bioMonster000001").system.details.monsterEntry.notes)).toBe(
      "<p>Old notes</p>",
    );

    const both = await stored("bothMonster00001");
    expect(both.details.monsterEntry.notes).toBe("<p>New notes</p><p>Old notes</p>");
    expect(both.details).not.toHaveProperty("biography");

    const empty = await stored("emptyMonster0001");
    expect(empty.details).not.toHaveProperty("biography");
    expect(empty.details.monsterEntry?.notes ?? "").toBe("");

    const character = await stored("bioCharacter0001");
    expect(character.details.biography).toBe("<p>Life story</p>");
    expect(character.details.notes).toBe("<p>Notes</p>");
    expect(character.details).not.toHaveProperty("monsterEntry");
  });

  test("an unlinked token's overridden biography moves to its delta's Entry Notes", async ({ page }) => {
    const sceneId = "entryScene000001";
    const tokenId = "entryToken000001";
    const base = legacy("deltaMonster0001", "monster", { details: { biography: "<p>Base notes</p>" } });
    await storeRaw(page, "Actor", [base]);
    await storeRaw(page, "Scene", [
      {
        _id: sceneId,
        name: "Entry Scene",
        tokens: [
          {
            _id: tokenId,
            name: "Scarred Ogre",
            actorId: base._id,
            actorLink: false,
            delta: { system: { _schemaVersion: 13, details: { biography: "<p>Token notes</p>" } } },
          },
        ],
      },
    ]);

    try {
      await migrateWorldFrom(page, 13);

      const delta = (await readStored(page, "Scene", sceneId)).tokens.find((t) => t._id === tokenId).delta;
      expect(delta.system.details).toEqual({ monsterEntry: { notes: "<p>Token notes</p>" } });
      const notes = await page.evaluate(
        ({ sceneId, tokenId }) => {
          const actor = game.scenes.get(sceneId).tokens.get(tokenId).actor;
          return { notes: actor.system.details.monsterEntry.notes, lore: actor.system.details.monsterEntry.lore };
        },
        { sceneId, tokenId },
      );
      expect(notes).toEqual({ notes: "<p>Token notes</p>", lore: "" });
    } finally {
      await page.evaluate((id) => game.scenes.get(id)?.delete(), sceneId);
    }
  });

  test("an imported old monster shows its biography in its Entry Notes", async ({ page }) => {
    const id = await createActor(page, {
      name: "Imported monster",
      type: "monster",
      system: { _schemaVersion: 13, details: { biography: "<p>Imported notes</p>" } },
    });

    const notes = await page.evaluate((id) => game.actors.get(id).system.details.monsterEntry.notes, id);
    expect(notes).toBe("<p>Imported notes</p>");
  });
});

test.describe("monster entry tab", () => {
  test("the Entry tab comes right after Encounter, in place of Notes", async ({ page }) => {
    const id = await createActor(page, { name: "Tabbed monster", type: "monster" });

    const sheet = await openActorSheet(page, id);
    const tabs = await sheet
      .locator('nav [data-group="primary"][data-tab]')
      .evaluateAll((links) => links.map((link) => link.dataset.tab));
    expect(tabs.slice(tabs.indexOf("encounter"), tabs.indexOf("encounter") + 2)).toEqual(["encounter", "entry"]);
    expect(tabs).not.toContain("notes");
  });

  test("the GM sees all seven section headings in book order on an empty monster", async ({ page }) => {
    const id = await createActor(page, { name: "Empty monster", type: "monster" });

    const tab = await openActorSheetTab(page, id, "entry");
    await expect(tab.locator(".monster-entry__heading")).toHaveText(HEADINGS);
    await expect(tab.locator('prose-mirror[name="system.details.monsterEntry.combat"]')).toHaveCount(1);
  });

  test("an observing player sees only the sections with text", async ({ page, browser }, testInfo) => {
    const playerId = await page.evaluate((name) => game.users.getName(name).id, PLAYER_USER);
    const id = await createActor(page, {
      name: "Observed monster",
      type: "monster",
      ownership: { default: 0, [playerId]: 2 },
      system: {
        details: {
          monsterEntry: { description: "<p>Big and green.</p>", lore: "<p>Sung of in the north.</p>", notes: "" },
        },
      },
    });

    const { baseURL, viewport } = testInfo.project.use;
    const context = await browser.newContext({ baseURL, viewport });
    try {
      const playerPage = await context.newPage();
      await joinWorld(playerPage, PLAYER_USER);
      const tab = await openActorSheetTab(playerPage, id, "entry");
      await expect(tab.locator(".monster-entry__heading")).toHaveText(["Description", "Lore"]);
      await expect(tab).toContainText("Sung of in the north.");
    } finally {
      await context.close();
    }
  });
});
