/* global DataTransfer, DragEvent, foundry, game */
import {
  createActor,
  dialog,
  expect,
  joinWorld,
  openActorSheet,
  openActorSheetTab,
  test,
} from "../support/foundry.mjs";
import { readStored } from "../support/stored-data.mjs";

/** Fixture user with the Player role (e2e/fixtures/world/users/player.json). */
const PLAYER_USER = "Player";
const PLAYER_ID = "e2ePlayer0000000";
const OWNER = 3;
const OBSERVER = 2;

/** Create a linked character. Pass `hireling: true` to turn on its Hireling tweak. */
const createCharacter = (page, name, { hireling = false, ...data } = {}) =>
  createActor(page, {
    name,
    type: "character",
    prototypeToken: { actorLink: true },
    system: { retainer: { enabled: hireling } },
    ...data,
  });

const hire = (page, employerId, hirelingId) =>
  page.evaluate(
    ([employerId, hirelingId]) => game.actors.get(employerId).addHenchman(hirelingId),
    [employerId, hirelingId],
  );

const release = (page, employerId, hirelingId) =>
  page.evaluate(
    ([employerId, hirelingId]) => game.actors.get(employerId).delHenchman(hirelingId),
    [employerId, hirelingId],
  );

const updateActor = (page, id, changes) =>
  page.evaluate(
    ([id, changes]) =>
      game.actors
        .get(id)
        .update(changes)
        .then(() => {}),
    [id, changes],
  );

const deleteActor = (page, id) =>
  page.evaluate(
    (id) =>
      game.actors
        .get(id)
        .delete()
        .then(() => {}),
    id,
  );

/** Names of an Employer's Hirelings, in the order the sheet shows them. */
const hirelingNames = (page, id) =>
  page.evaluate(
    (id) =>
      game.actors
        .get(id)
        .getHenchmen()
        .map((hireling) => hireling.name),
    id,
  );

/** Name of the Employer an actor reads, or null. */
const employerName = (page, id) =>
  page.evaluate((id) => game.actors.get(id).system.retainer.managerid?.name ?? null, id);

const storedRetainer = async (page, id) => (await readStored(page, "Actor", id)).system.retainer;

const errorMessage = (page, text) => page.locator("#notifications .notification.error").filter({ hasText: text });

/** Count the updates of world actors while an action runs. */
async function countUpdates(page, action) {
  await page.evaluate(() => {
    globalThis.actorUpdates = 0;
    globalThis.actorUpdateHook = globalThis.Hooks.on("updateActor", () => globalThis.actorUpdates++);
  });
  await action();
  return page.evaluate(() => {
    globalThis.Hooks.off("updateActor", globalThis.actorUpdateHook);
    return globalThis.actorUpdates;
  });
}

/** Drop a world actor on another actor's open sheet. */
const dropActor = (page, sheet, actorId) =>
  sheet.evaluate((element, uuid) => {
    const dataTransfer = new DataTransfer();
    dataTransfer.setData("text/plain", JSON.stringify({ type: "Actor", uuid }));
    element.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer }));
  }, `Actor.${actorId}`);

test.describe("the Employer link", () => {
  test("is stored on the Hireling alone, and the list is sorted by name", async ({ page }) => {
    const employerId = await createCharacter(page, "Aria");
    for (const name of ["cole", "Borin", "Dain"]) {
      await hire(page, employerId, await createCharacter(page, name, { hireling: true }));
    }

    expect(await hirelingNames(page, employerId)).toEqual(["Borin", "cole", "Dain"]);
    expect((await readStored(page, "Actor", employerId)).system).not.toHaveProperty("henchmenList");
  });

  test("is empty for a new actor, and an empty or malformed id reads as none", async ({ page }) => {
    const id = await createCharacter(page, "Borin");
    expect((await storedRetainer(page, id)).managerid).toBeNull();

    for (const type of ["character", "monster"]) {
      const read = await page.evaluate(
        (type) =>
          ["", "nope", 12, null].map(
            (managerid) =>
              new game.actors.documentClass({ name: "Old", type, system: { retainer: { managerid, wage: 7 } } }).system
                .retainer,
          ),
        type,
      );
      for (const retainer of read) expect(retainer).toMatchObject({ managerid: null, wage: 7 });
    }
  });

  test("hiring from the dialog is one update, tweak and token link included", async ({ page }) => {
    const employerId = await createCharacter(page, "Aria");
    const hirelingId = await createCharacter(page, "Borin", { prototypeToken: { actorLink: false } });
    await updateActor(page, hirelingId, { "prototypeToken.actorLink": false });

    const updates = await countUpdates(page, async () => {
      await page.evaluate(
        ([employerId, hirelingId]) => {
          globalThis.pendingHire = game.actors.get(employerId).addHenchman(hirelingId);
        },
        [employerId, hirelingId],
      );
      await dialog(page, "Borin").locator('button[data-action="yes"]').click();
      await page.evaluate(() => globalThis.pendingHire);
    });

    expect(updates).toBe(1);
    const stored = await readStored(page, "Actor", hirelingId);
    expect(stored.system.retainer).toMatchObject({ enabled: true, managerid: employerId });
    expect(stored.prototypeToken.actorLink).toBe(true);
  });

  test("releasing is one update and keeps the tweak", async ({ page }) => {
    const employerId = await createCharacter(page, "Aria");
    const hirelingId = await createCharacter(page, "Borin", { hireling: true });
    await hire(page, employerId, hirelingId);

    expect(await countUpdates(page, () => release(page, employerId, hirelingId))).toBe(1);

    expect(await storedRetainer(page, hirelingId)).toMatchObject({ enabled: true, managerid: null });
    expect(await hirelingNames(page, employerId)).toEqual([]);
  });

  test("turning the tweak off clears it in the same update and keeps the rest", async ({ page }) => {
    const employerId = await createCharacter(page, "Aria");
    const hirelingId = await createCharacter(page, "Borin", { hireling: true });
    await hire(page, employerId, hirelingId);
    const kept = { loyalty: 2, wage: 12.5, category: "mercenary" };
    await updateActor(page, hirelingId, { "system.retainer": kept });

    const updates = await countUpdates(page, () => updateActor(page, hirelingId, { "system.retainer.enabled": false }));

    expect(updates).toBe(1);
    expect(await storedRetainer(page, hirelingId)).toMatchObject({ enabled: false, managerid: null, ...kept });
  });

  test("a Hireling must be released before another can hire it, unless its Employer was deleted", async ({ page }) => {
    const ariaId = await createCharacter(page, "Aria");
    const coleId = await createCharacter(page, "Cole");
    const hirelingId = await createCharacter(page, "Borin", { hireling: true });
    await hire(page, ariaId, hirelingId);

    await hire(page, coleId, hirelingId);
    await expect(errorMessage(page, "Hireling already added to another actor")).toBeVisible();
    expect(await employerName(page, hirelingId)).toBe("Aria");

    await deleteActor(page, ariaId);
    expect(await employerName(page, hirelingId)).toBeNull();
    await hire(page, coleId, hirelingId);
    expect(await employerName(page, hirelingId)).toBe("Cole");
    expect(await hirelingNames(page, coleId)).toEqual(["Borin"]);
  });

  test("a chain of Hirelings works, but nobody can end up serving themself", async ({ page }) => {
    const [a, b, c] = [
      await createCharacter(page, "Aria", { hireling: true }),
      await createCharacter(page, "Borin", { hireling: true }),
      await createCharacter(page, "Cole", { hireling: true }),
    ];
    await hire(page, a, b);
    await hire(page, b, c);
    expect(await hirelingNames(page, a)).toEqual(["Borin"]);
    expect(await hirelingNames(page, b)).toEqual(["Cole"]);

    for (const [employerId, employer] of [
      [a, "Aria"],
      [b, "Borin"],
      [c, "Cole"],
    ]) {
      await hire(page, employerId, a);
      await expect(errorMessage(page, `Aria can't be a Hireling of ${employer}`)).toBeVisible();
      expect(await employerName(page, a)).toBeNull();
    }
  });

  test("a character in a compendium can't hire", async ({ page }) => {
    const hirelingId = await createCharacter(page, "Borin", { hireling: true });
    const packId = await page.evaluate(async () => {
      const { CompendiumCollection } = foundry.documents.collections;
      const pack = await CompendiumCollection.createCompendium({ type: "Actor", label: "Bosses", name: "bosses" });
      return pack.collection;
    });
    try {
      await page.evaluate(
        async ([packId, hirelingId]) => {
          const data = { name: "Aria", type: "character", prototypeToken: { actorLink: true } };
          const employer = await game.actors.documentClass.create(data, { pack: packId });
          await employer.addHenchman(hirelingId);
        },
        [packId, hirelingId],
      );
      await expect(errorMessage(page, "Aria is in a compendium")).toBeVisible();
      expect((await storedRetainer(page, hirelingId)).managerid).toBeNull();
    } finally {
      await page.evaluate((packId) => game.packs.get(packId).deleteCompendium(), packId);
    }
  });

  test("a duplicated Hireling keeps its Employer", async ({ page }) => {
    const employerId = await createCharacter(page, "Aria");
    const hirelingId = await createCharacter(page, "Borin", { hireling: true });
    await hire(page, employerId, hirelingId);

    await page.evaluate((id) => game.actors.get(id).clone({ name: "Borin II" }, { save: true }), hirelingId);

    expect(await hirelingNames(page, employerId)).toEqual(["Borin", "Borin II"]);
  });
});

test.describe("open sheets follow the link", () => {
  test("the sheets of the old and new Employer", async ({ page }) => {
    const ariaId = await createCharacter(page, "Aria");
    const coleId = await createCharacter(page, "Cole");
    const hirelingId = await createCharacter(page, "Borin", { hireling: true });
    const aria = (await openActorSheetTab(page, ariaId, "hirelings")).locator("[data-item-id]");
    const cole = (await openActorSheetTab(page, coleId, "hirelings")).locator("[data-item-id]");

    await hire(page, ariaId, hirelingId);
    await expect(aria).toHaveCount(1);

    await updateActor(page, hirelingId, { name: "Borin the Bold" });
    await expect(aria).toContainText("Borin the Bold");

    // straight from one Employer to the other
    await updateActor(page, hirelingId, { "system.retainer.managerid": coleId });
    await expect(aria).toHaveCount(0);
    await expect(cole).toHaveCount(1);

    await updateActor(page, hirelingId, { "system.retainer.enabled": false });
    await expect(cole).toHaveCount(0);

    await updateActor(page, hirelingId, { "system.retainer": { enabled: true, managerid: coleId } });
    await expect(cole).toHaveCount(1);
    await deleteActor(page, hirelingId);
    await expect(cole).toHaveCount(0);
  });

  test("the Hireling's sheet when its Employer is renamed or deleted", async ({ page }) => {
    const employerId = await createCharacter(page, "Aria");
    const hirelingId = await createCharacter(page, "Borin", { hireling: true });
    await hire(page, employerId, hirelingId);
    const employer = (await openActorSheet(page, hirelingId)).locator('input[id$="-employerName"]');
    await expect(employer).toHaveValue("Aria");

    await updateActor(page, employerId, { name: "Queen Aria" });
    await expect(employer).toHaveValue("Queen Aria");

    await deleteActor(page, employerId);
    await expect(employer).toHaveValue("");
  });
});

test.describe("a player", () => {
  /** @type {import("@playwright/test").BrowserContext} */
  let context;
  /** @type {import("@playwright/test").Page} */
  let player;

  test.beforeEach(async ({ page, browser }, testInfo) => {
    await expect(page).toHaveURL(/game/);
    const { baseURL, viewport } = testInfo.project.use;
    context = await browser.newContext({ baseURL, viewport });
    player = await context.newPage();
    await joinWorld(player, PLAYER_USER);
  });

  test.afterEach(async () => {
    await context.close();
  });

  const createPair = async (page, { employer, hireling }) => {
    const ids = [
      await createCharacter(page, "Aria", { ownership: { default: 0, [PLAYER_ID]: employer } }),
      await createCharacter(page, "Borin", { hireling: true, ownership: { default: 0, [PLAYER_ID]: hireling } }),
    ];
    await player.waitForFunction((ids) => ids.every((id) => game.actors.has(id)), ids);
    return ids;
  };

  for (const [owned, levels] of [
    ["Employer", { employer: OWNER, hireling: OBSERVER }],
    ["Hireling", { employer: OBSERVER, hireling: OWNER }],
  ]) {
    test(`who owns only the ${owned} can't hire and is told to ask the Judge`, async ({ page }) => {
      const [employerId, hirelingId] = await createPair(page, levels);
      const before = [await readStored(page, "Actor", employerId), await readStored(page, "Actor", hirelingId)];

      const sheet = await openActorSheet(player, employerId);
      await dropActor(player, sheet, hirelingId);

      await expect(errorMessage(player, "Ask the Judge")).toBeVisible();
      expect([await readStored(page, "Actor", employerId), await readStored(page, "Actor", hirelingId)]).toEqual(
        before,
      );
    });
  }

  test("who owns both hires by dropping, and every client's Employer sheet follows", async ({ page }) => {
    const [employerId, hirelingId] = await createPair(page, { employer: OWNER, hireling: OWNER });
    const gmList = (await openActorSheetTab(page, employerId, "hirelings")).locator("[data-item-id]");
    const sheet = await openActorSheet(player, employerId);

    await dropActor(player, sheet, hirelingId);
    await expect(gmList).toHaveCount(1);

    // moved by the player, so the GM's client only learns the old Employer from the update
    await release(player, employerId, hirelingId);
    await expect(gmList).toHaveCount(0);
  });

  test("who owns only the Hireling releases it from the Employer's sheet", async ({ page }) => {
    const [employerId, hirelingId] = await createPair(page, { employer: OBSERVER, hireling: OWNER });
    await hire(page, employerId, hirelingId);
    await player.waitForFunction((id) => game.actors.get(id).system.retainer.managerid, hirelingId);

    const tab = await openActorSheetTab(player, employerId, "hirelings");
    await tab.locator('[data-action="hirelingDelete"]').click();
    const confirmation = player.locator('dialog.application button[data-action="yes"]');
    if (await player.evaluate(() => game.settings.get("acks", "confirmDeletion"))) await confirmation.click();

    await expect.poll(async () => (await storedRetainer(page, hirelingId)).managerid).toBeNull();
    await expect(tab.locator("[data-item-id]")).toHaveCount(0);
  });

  test("who owns only the Employer can't release and is told to ask the Judge", async ({ page }) => {
    const [employerId, hirelingId] = await createPair(page, { employer: OWNER, hireling: OBSERVER });
    await hire(page, employerId, hirelingId);
    await player.waitForFunction((id) => game.actors.get(id).system.retainer.managerid, hirelingId);

    await release(player, employerId, hirelingId);

    await expect(errorMessage(player, "Ask the Judge")).toBeVisible();
    expect((await storedRetainer(page, hirelingId)).managerid).toBe(employerId);
  });
});
