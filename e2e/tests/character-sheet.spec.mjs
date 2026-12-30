/* global game */
import {
  createActor,
  dialog,
  expect,
  joinWorld,
  latestChatMessage,
  openActorSheet,
  openActorSheetTab,
  test,
} from "../support/foundry.mjs";

/** Fixture user with the Player role (e2e/fixtures/world/users/player.json). */
const PLAYER_USER = "Player";

test.describe("character sheet", () => {
  test("opens and switches tabs", async ({ page }) => {
    const actorId = await createActor(page, { name: "Sheet Fighter", type: "character" });
    const sheet = await openActorSheet(page, actorId);

    await expect(sheet.locator(".window-title")).toContainText("Sheet Fighter");
    await expect(sheet.locator('.tab[data-tab="attributes"]')).toHaveClass(/active/);

    await sheet.locator('nav [data-tab="inventory"]').click();
    await expect(sheet.locator('.tab[data-tab="inventory"]')).toHaveClass(/active/);
    await expect(sheet.locator('.tab[data-tab="attributes"]')).not.toHaveClass(/active/);
  });

  test("the Heroic Fate setting controls the Fate points field", async ({ page }) => {
    const actorId = await createActor(page, { name: "Fated Fighter", type: "character" });
    const fatePoints = (sheet) => sheet.locator('[name="system.details.fatepoints"]');

    try {
      let sheet = await openActorSheet(page, actorId);
      await expect(fatePoints(sheet)).toBeVisible();

      await page.evaluate(() => game.settings.set("acks", "heroicFate", false));
      sheet = await openActorSheet(page, actorId);
      await expect(fatePoints(sheet)).toHaveCount(0);
    } finally {
      await page.evaluate(() => game.settings.set("acks", "heroicFate", true));
    }
  });

  test("rolling a save from the sheet posts a result card to chat", async ({ page }) => {
    const actorId = await createActor(page, { name: "Saving Fighter", type: "character" });
    const sheet = await openActorSheet(page, actorId);
    const messagesBefore = await page.evaluate(() => game.messages.size);

    await sheet.locator('[data-action="makeSavingThrow"][data-save="paralysis"]').click();
    const rollDialog = dialog(page, "Paralysis Save");
    await rollDialog.locator('button[data-action="ok"]').click();
    await expect(rollDialog).toBeHidden();

    await expect.poll(() => page.evaluate(() => game.messages.size)).toBe(messagesBefore + 1);
    const card = await latestChatMessage(page);
    await expect(card).toContainText("Saving Fighter");
    await expect(card).toContainText("Paralysis Save");
    await expect(card.locator(".roll-result")).toHaveText(/^\s*(Success|Failure)\s+\(\d+\)\s*$/);
  });

  test("changing an ability score updates its modifier", async ({ page }) => {
    const actorId = await createActor(page, { name: "Strong Fighter", type: "character" });

    const result = await page.evaluate(async (id) => {
      const actor = game.actors.get(id);
      const wasNew = actor.isNew();
      await actor.update({ "system.scores.str.value": 18 });
      const high = actor.system.scores.str.mod;
      // Changing scores clears the new-actor flag within the same update (AcksActor#_preUpdate).
      const isNew = actor.isNew();
      await actor.update({ "system.scores.str.value": 3 });
      return { wasNew, high, isNew, low: actor.system.scores.str.mod };
    }, actorId);

    expect(result).toEqual({ wasNew: true, high: 3, isNew: false, low: -3 });
  });

  test("an update that resubmits unchanged scores keeps the actor new", async ({ page }) => {
    const actorId = await createActor(page, { name: "Renamed Fighter", type: "character" });

    // Sheets submit every field, scores included, when any one of them changes.
    const isNew = await page.evaluate(async (id) => {
      const actor = game.actors.get(id);
      await actor.update({ name: "Renamed Fighter II", "system.scores": actor.system.toObject().scores });
      return actor.isNew();
    }, actorId);

    expect(isNew).toBe(true);
  });
});

test.describe("character biography and notes", () => {
  const EDITORS = ["biography", "notes"];
  const editor = (tab, key) => tab.locator(`prose-mirror[name="system.details.${key}"]`);

  test("an owner sees secret blocks, an observer does not", async ({ page, browser }, testInfo) => {
    const playerId = await page.evaluate((name) => game.users.getName(name).id, PLAYER_USER);
    const text = (key) =>
      `<p>Public ${key}.</p><section class="secret" id="secret-${key}"><p>Hidden ${key}.</p></section>`;
    const id = await createActor(page, {
      name: "Secretive Fighter",
      type: "character",
      ownership: { default: 0, [playerId]: 2 },
      system: { details: { biography: text("biography"), notes: text("notes") } },
    });

    const gmTab = await openActorSheetTab(page, id, "notes");
    for (const key of EDITORS) {
      await expect(editor(gmTab, key)).toContainText(`Public ${key}.`);
      await expect(editor(gmTab, key)).toContainText(`Hidden ${key}.`);
    }

    const { baseURL, viewport } = testInfo.project.use;
    const context = await browser.newContext({ baseURL, viewport });
    try {
      const playerPage = await context.newPage();
      await joinWorld(playerPage, PLAYER_USER);
      const tab = await openActorSheetTab(playerPage, id, "notes");
      for (const key of EDITORS) {
        await expect(editor(tab, key)).toContainText(`Public ${key}.`);
        await expect(editor(tab, key)).not.toContainText(`Hidden ${key}.`);
      }
    } finally {
      await context.close();
    }
  });

  test("relative links resolve against the character", async ({ page }) => {
    const id = await createActor(page, { name: "Linked Fighter", type: "character" });
    const uuid = await page.evaluate(async (id) => {
      const actor = game.actors.get(id);
      const [item] = await actor.createEmbeddedDocuments("Item", [{ name: "Heirloom", type: "item" }]);
      const link = `<p>@UUID[.Item.${item.id}]</p>`;
      await actor.update({ "system.details": { biography: link, notes: link } });
      return item.uuid;
    }, id);

    const tab = await openActorSheetTab(page, id, "notes");
    for (const key of EDITORS) {
      const link = editor(tab, key).locator("a.content-link");
      await expect(link).toHaveText("Heirloom");
      await expect(link).toHaveAttribute("data-uuid", uuid);
    }
  });
});

test.describe("henchmen", () => {
  /** Create a manager and a henchman (both linked characters) and hire the henchman. */
  async function hireHenchman(page) {
    const managerId = await createActor(page, { name: "Manager", type: "character" });
    const henchmanId = await createActor(page, { name: "Henchman", type: "character" });
    await page.evaluate(
      async ({ managerId, henchmanId }) => {
        await game.actors.get(managerId).update({ "prototypeToken.actorLink": true });
        await game.actors.get(henchmanId).update({ "system.retainer.enabled": true, "prototypeToken.actorLink": true });
        await game.actors.get(managerId).addHenchman(henchmanId);
      },
      { managerId, henchmanId },
    );
    return { managerId, henchmanId };
  }

  const henchmenOf = (page, managerId) =>
    page.evaluate(
      (id) =>
        game.actors
          .get(id)
          .getHenchmen()
          .map((hireling) => hireling._id),
      managerId,
    );
  const managerOf = (page, henchmanId) =>
    page.evaluate((id) => game.actors.get(id).system.retainer.managerid?.id ?? null, henchmanId);

  test("disabling the retainer flag releases the henchman", async ({ page }) => {
    const { managerId, henchmanId } = await hireHenchman(page);
    expect(await henchmenOf(page, managerId)).toEqual([henchmanId]);
    expect(await managerOf(page, henchmanId)).toBe(managerId);

    await page.evaluate((id) => game.actors.get(id).update({ "system.retainer.enabled": false }), henchmanId);

    expect(await henchmenOf(page, managerId)).toEqual([]);
    expect(await managerOf(page, henchmanId)).toBeNull();
  });

  test("deleting a henchman removes it from its manager", async ({ page }) => {
    const { managerId, henchmanId } = await hireHenchman(page);

    await page.evaluate((id) => game.actors.get(id).delete(), henchmanId);

    expect(await henchmenOf(page, managerId)).toEqual([]);
  });

  test("disabling the retainer flag after the manager was deleted", async ({ page }) => {
    const { managerId, henchmanId } = await hireHenchman(page);
    await page.evaluate((id) => game.actors.get(id).delete(), managerId);
    expect(await managerOf(page, henchmanId)).toBeNull();

    await page.evaluate((id) => game.actors.get(id).update({ "system.retainer.enabled": false }), henchmanId);

    expect(await page.evaluate((id) => game.actors.get(id).system.retainer.enabled, henchmanId)).toBe(false);
  });
});

test.describe("monster sheet", () => {
  test("opens for a new monster", async ({ page }) => {
    const actorId = await createActor(page, { name: "Test Goblin", type: "monster" });
    const sheet = await openActorSheet(page, actorId);

    await expect(sheet.locator(".window-title")).toContainText("Test Goblin");
  });
});
