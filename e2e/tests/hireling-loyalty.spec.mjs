/* global game */
import {
  createActor,
  dialog,
  enter,
  expect,
  openActorSheet,
  openActorSheetTab,
  placeToken,
  test,
} from "../support/foundry.mjs";
import { storedRetainer } from "../support/hirelings.mjs";

const TYPES = ["character", "monster"];

/** CHA scores by the modifier they give. */
const CHA = { "-3": 3, 0: 10, 2: 16, 3: 18 };

const createEmployer = (page, chaModifier, name = "Aria") =>
  createActor(page, {
    name,
    type: "character",
    prototypeToken: { actorLink: true },
    system: { scores: { cha: { value: CHA[chaModifier] } } },
  });

const createHireling = (page, employerId, { type = "character", base = 0, ...retainer } = {}) =>
  createActor(page, {
    name: "Borin",
    type,
    system: { retainer: { enabled: true, managerid: employerId, loyalty: { base }, ...retainer } },
  });

const updateActor = (page, id, changes) =>
  page.evaluate(
    ([id, changes]) =>
      game.actors
        .get(id)
        .update(changes)
        .then(() => {}),
    [id, changes],
  );

const total = (page, id) => page.evaluate((id) => game.actors.get(id).system.retainer.loyalty.value, id);

const plus = (key, value) => ({ key, type: "add", value });
const LOYALTY_MOD = "system.retainer.loyalty.mod";
const CHA_VALUE = "system.scores.cha.value";

/** Put an Active Effect on an actor, and return its UUID. */
const addEffect = (page, id, name, changes) =>
  page.evaluate(
    async ([id, name, changes]) =>
      (await game.actors.get(id).createEmbeddedDocuments("ActiveEffect", [{ name, system: { changes } }]))[0].uuid,
    [id, name, changes],
  );

/** Give an actor an item that carries an Active Effect, and return the item's id. */
const addItemWithEffect = (page, id, name, changes) =>
  page.evaluate(
    async ([id, name, changes]) =>
      (
        await game.actors
          .get(id)
          .createEmbeddedDocuments("Item", [
            { name, type: "item", effects: [{ name, transfer: true, system: { changes } }] },
          ])
      )[0].id,
    [id, name, changes],
  );

test.describe("the Loyalty total", () => {
  for (const type of TYPES) {
    test(`of a ${type} is base + effects + the Employer's CHA modifier, without limits`, async ({ page }) => {
      const good = await createEmployer(page, 3);
      const bad = await createEmployer(page, -3, "Cole");
      const id = await createHireling(page, good, { type, base: 1 });
      expect(await total(page, id)).toBe(4);

      for (const [employer, base, expected] of [
        [good, -1, 2],
        [good, 4, 7],
        [good, -6, -3],
        [good, -9, -6],
        [bad, 1, -2],
        [bad, 6, 3],
        [bad, -2, -5],
        [null, 2, 2],
        // not in the world
        ["0000000000000000", 2, 2],
      ]) {
        await updateActor(page, id, { "system.retainer": { managerid: employer, loyalty: { base } } });
        expect(await total(page, id), `${employer}, base ${base}`).toBe(expected);
      }
    });
  }

  test("adds the Employer's CHA modifier in every Hireling Category", async ({ page }) => {
    const employerId = await createEmployer(page, 2);
    for (const category of ["henchman", "follower", "mercenary", "specialist"]) {
      const id = await createHireling(page, employerId, { base: 1, category });
      expect(await total(page, id), category).toBe(3);
    }
  });

  test("starts at 0", async ({ page }) => {
    const id = await createActor(page, { name: "Borin", type: "character" });
    expect((await storedRetainer(page, id)).loyalty).toEqual({ base: 0 });
    expect(await total(page, id)).toBe(0);
  });

  test("a loyalty given as a plain number, as old data has it, becomes the base", async ({ page }) => {
    for (const type of TYPES) {
      const loyalty = await page.evaluate(
        (type) =>
          new game.actors.documentClass({ name: "Old", type, system: { retainer: { loyalty: -3 } } }).toObject().system
            .retainer.loyalty,
        type,
      );
      expect(loyalty).toEqual({ base: -3 });
    }
  });
});

test.describe("an Active Effect on the Loyalty modifier", () => {
  for (const type of TYPES) {
    test(`changes a ${type}'s total, and editing the sheet stores only what was typed`, async ({ page }) => {
      const id = await createHireling(page, await createEmployer(page, 2), { type });
      await addEffect(page, id, "Oath", [plus(LOYALTY_MOD, 1)]);
      expect(await total(page, id)).toBe(3);

      const header = (await openActorSheet(page, id)).locator(".sheet-header");
      await enter(page, id, header.locator('[name="system.retainer.loyalty.base"]'), "-2");
      await enter(page, id, header.locator('[name="system.retainer.wage"]'), "5");

      expect((await storedRetainer(page, id)).loyalty).toEqual({ base: -2 });
      expect(await total(page, id)).toBe(1);
      const shown = header.locator('[data-control="loyalty"] [data-total]');
      await expect(shown).toHaveValue("+1");
      await expect(shown).not.toBeEditable();
      await expect(shown).toHaveAttribute("data-tooltip", "Base -2, Oath +1, Employer's CHA Modifier +2");
    });
  }

  test("on the base is not written back by the sheet", async ({ page }) => {
    const id = await createHireling(page, null, { base: 1 });
    await addEffect(page, id, "Oath", [plus("system.retainer.loyalty.base", 2)]);
    const header = (await openActorSheet(page, id)).locator(".sheet-header");
    await expect(header.locator('[name="system.retainer.loyalty.base"]')).toHaveValue("1");
    // an emptied base counts as 0, and shows it
    await expect(header.locator('[name="system.retainer.loyalty.base"]')).toHaveAttribute("placeholder", "0");
    await enter(page, id, header.locator('[name="system.retainer.wage"]'), "5");
    expect((await storedRetainer(page, id)).loyalty).toEqual({ base: 1 });
    expect(await total(page, id)).toBe(3);
  });
});

test.describe("the roll, the header and the Hirelings list", () => {
  for (const type of TYPES) {
    test(`show the same total for a ${type}`, async ({ page }) => {
      const employerId = await createEmployer(page, 3);
      const id = await createHireling(page, employerId, { type, base: -2 });
      await addEffect(page, id, "Oath", [plus(LOYALTY_MOD, 1)]);

      const header = (await openActorSheet(page, id)).locator(".sheet-header");
      await expect(header.locator('[data-control="loyalty"] [data-total]')).toHaveValue("+2");
      const tab = await openActorSheetTab(page, employerId, "hirelings");
      await expect(tab.locator('[data-column="loyalty"]')).toHaveText("2");

      await tab.locator('[data-action="hirelingLoyalty"]').click();
      await dialog(page, "Loyalty Check").locator("button[data-action]").filter({ hasText: "Roll" }).first().click();
      await expect
        .poll(() => page.evaluate(() => game.messages.contents.at(-1)?.content.replaceAll(" ", "")))
        .toContain("2d6-2+1+3<");
    });
  }
});

test.describe("open sheets follow the total", () => {
  test("when the Employer's CHA modifier changes, by any route", async ({ page }) => {
    const employerId = await createEmployer(page, 0);
    const id = await createHireling(page, employerId);
    const shown = (await openActorSheet(page, id)).locator('[data-control="loyalty"] [data-total]');
    const listed = (await openActorSheetTab(page, employerId, "hirelings")).locator('[data-column="loyalty"]');
    const expectShown = async (value, signed) => {
      await expect(shown).toHaveValue(signed);
      await expect(listed).toHaveText(value);
    };
    await expectShown("0", "+0");

    await updateActor(page, employerId, { [CHA_VALUE]: 13 });
    await expectShown("1", "+1");

    const effect = await addEffect(page, employerId, "Glamour", [plus(CHA_VALUE, 3)]);
    await expectShown("2", "+2");
    await page.evaluate((uuid) => globalThis.fromUuid(uuid).then((e) => e.update({ disabled: true })), effect);
    await expectShown("1", "+1");

    const itemId = await addItemWithEffect(page, employerId, "Crown", [plus(CHA_VALUE, 5)]);
    await expectShown("3", "+3");
    await page.evaluate(
      async ([id, itemId]) => {
        const [effect] = game.actors.get(id).items.get(itemId).effects;
        await effect.update({ disabled: true });
      },
      [employerId, itemId],
    );
    await expectShown("1", "+1");

    await page.evaluate(
      (id) =>
        game.actors
          .get(id)
          .delete()
          .then(() => {}),
      employerId,
    );
    await expect(shown).toHaveValue("+0");
  });

  test("when an effect changes the Hireling's own modifier", async ({ page }) => {
    const employerId = await createEmployer(page, 0);
    const id = await createHireling(page, employerId);
    const listed = (await openActorSheetTab(page, employerId, "hirelings")).locator('[data-column="loyalty"]');
    await expect(listed).toHaveText("0");
    await addEffect(page, id, "Oath", [plus(LOYALTY_MOD, 1)]);
    await expect(listed).toHaveText("1");
    const itemId = await addItemWithEffect(page, id, "Ring", [plus(LOYALTY_MOD, 2)]);
    await expect(listed).toHaveText("3");
    await page.evaluate(
      ([id, itemId]) =>
        game.actors
          .get(id)
          .items.get(itemId)
          .delete()
          .then(() => {}),
      [id, itemId],
    );
    await expect(listed).toHaveText("1");
  });

  test("when an effect brings back a total shown before an edit or a change to the Employer", async ({ page }) => {
    const employerId = await createEmployer(page, 0);
    const id = await createHireling(page, employerId);
    const listed = (await openActorSheetTab(page, employerId, "hirelings")).locator('[data-column="loyalty"]');
    await addEffect(page, id, "Oath", [plus(LOYALTY_MOD, 1)]);
    await expect(listed).toHaveText("1");

    await updateActor(page, id, { "system.retainer.loyalty.base": 2 });
    await expect(listed).toHaveText("3");
    await addEffect(page, id, "Insult", [plus(LOYALTY_MOD, -2)]);
    await expect(listed).toHaveText("1");

    await updateActor(page, employerId, { [CHA_VALUE]: 16 });
    await expect(listed).toHaveText("3");
    await addEffect(page, id, "Slight", [plus(LOYALTY_MOD, -2)]);
    await expect(listed).toHaveText("1");
  });

  test("an unlinked token of a Hireling adds the Employer's modifier too", async ({ page }) => {
    const employerId = await createEmployer(page, 2);
    const id = await createHireling(page, employerId, { type: "monster", base: 1 });
    const tokenId = await placeToken(page, id, { token: { actorLink: false } });
    const sheetId = await page.evaluate(async (tokenId) => {
      const { sheet } = game.scenes.viewed.tokens.get(tokenId).actor;
      await sheet.render({ force: true });
      return sheet.id;
    }, tokenId);
    const shown = page.locator(`[id="${sheetId}"] [data-control="loyalty"] [data-total]`);
    await expect(shown).toHaveValue("+3");
    await updateActor(page, employerId, { [CHA_VALUE]: 13 });
    await expect(shown).toHaveValue("+2");
  });
});
