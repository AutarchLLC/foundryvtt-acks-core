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
import { readStored } from "../support/stored-data.mjs";

const TYPES = ["character", "monster"];
const DASH = "—";

const BASE = "system.details.morale.base";
const MOD = "system.details.morale.mod";
const CHA_VALUE = "system.scores.cha.value";

/** An actor with morale and, on a character, the header fields that only Hirelings show. */
const create = (page, type, { base = 0, cha = 10, employerId = null, ...system } = {}) =>
  createActor(page, {
    name: "Borin",
    type,
    system: {
      details: { morale: { base } },
      scores: { cha: { value: cha } },
      retainer: { enabled: true, managerid: employerId },
      ...system,
    },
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

const total = (page, id) => page.evaluate((id) => game.actors.get(id).system.details.morale.value, id);
const stored = async (page, id) => (await readStored(page, "Actor", id)).system.details.morale;

const effect = (name, value, key = MOD) => ({ name, system: { changes: [{ key, type: "add", value }] } });

const addEffect = (page, id, data) =>
  page.evaluate(
    ([id, data]) =>
      game.actors
        .get(id)
        .createEmbeddedDocuments("ActiveEffect", [data])
        .then(() => {}),
    [id, data],
  );

const addItemWithEffect = (page, id, data) =>
  page.evaluate(
    ([id, data]) =>
      game.actors
        .get(id)
        .createEmbeddedDocuments("Item", [{ name: data.name, type: "item", effects: [{ ...data, transfer: true }] }])
        .then(() => {}),
    [id, data],
  );

/** The parts of the morale control in a sheet's header. */
const control = (sheet) => {
  const root = sheet.locator('.sheet-header [data-control="morale"]');
  return {
    base: root.locator(`[name="${BASE}"]`),
    total: root.locator("[data-total]"),
    roll: root.locator('[data-action="rollMorale"]'),
    label: root.locator("label"),
  };
};

/** Roll morale as a macro would, without the dialog. The formula lists each part of the Morale total. */
const rollFormula = (page, id) =>
  page.evaluate(async (id) => {
    const outcome = await game.actors.get(id).rollMorale({ skipDialog: true });
    return outcome?.roll.formula ?? null;
  }, id);

test.describe("the Morale total", () => {
  test("of a monster adds its own CHA modifier, a character's does not", async ({ page }) => {
    expect(await total(page, await create(page, "monster", { base: 1, cha: 16 }))).toBe(3);
    expect(await total(page, await create(page, "character", { base: 1, cha: 16 }))).toBe(1);
  });

  for (const type of TYPES) {
    test(`of a ${type} starts at 0`, async ({ page }) => {
      const id = await createActor(page, { name: "New", type });
      expect(await stored(page, id)).toEqual({ base: 0 });
      expect(await total(page, id)).toBe(0);
    });

    test(`of a ${type} adds effects on it and on its items, without limits`, async ({ page }) => {
      const id = await create(page, type, { base: 4 });
      await addEffect(page, id, effect("Bless", 1));
      expect(await total(page, id)).toBe(5);
      await addItemWithEffect(page, id, effect("Banner", 2));
      expect(await total(page, id)).toBe(7);
      await updateActor(page, id, { [BASE]: -12 });
      expect(await total(page, id)).toBe(-9);
      expect(await stored(page, id)).toEqual({ base: -12 });
    });
  }

  test("does not add the Employer's CHA modifier", async ({ page }) => {
    const employerId = await create(page, "character", { cha: 18 });
    expect(await total(page, await create(page, "character", { base: 1, employerId }))).toBe(1);
  });

  test("the Active Effect form names the modifier", async ({ page }) => {
    const labels = await page.evaluate(
      ([types, path]) =>
        types.map((type) =>
          game.i18n.localize(new game.actors.documentClass({ name: "A", type }).system.schema.getField(path).label),
        ),
      [TYPES, "details.morale.mod"],
    );
    expect(labels).toEqual(["Morale Modifier", "Morale Modifier"]);
  });
});

test.describe("the sheet header", () => {
  for (const [type, cha, before, after, parts] of [
    ["character", 16, "+2", "-1", "Base -2, Bless +1"],
    ["monster", 16, "+4", "+1", "Base -2, Bless +1, CHA Modifier +2"],
  ]) {
    test(`edits a ${type}'s base and shows the total with its parts`, async ({ page }) => {
      const id = await create(page, type, { base: 1, cha });
      await addEffect(page, id, effect("Bless", 1));
      const sheet = await openActorSheet(page, id);
      const morale = control(sheet);
      await expect(morale.base).toHaveValue("1");
      await expect(morale.total).toHaveValue(before);
      await expect(morale.total).not.toBeEditable();

      // an edit elsewhere on the sheet
      await enter(page, id, sheet.locator('[name="system.retainer.wage"]'), "5");
      expect(await stored(page, id)).toEqual({ base: 1 });

      await enter(page, id, morale.base, "-2");
      await expect(morale.total).toHaveValue(after);
      await expect(morale.total).toHaveAttribute("data-tooltip", parts);
      expect(await stored(page, id)).toEqual({ base: -2 });
    });
  }

  test("does not write an effect on the base back", async ({ page }) => {
    const id = await create(page, "monster", { base: 1 });
    await addEffect(page, id, effect("Bless", 2, BASE));
    const sheet = await openActorSheet(page, id);
    await expect(control(sheet).base).toHaveValue("1");
    await expect(control(sheet).total).toHaveValue("+3");
    await enter(page, id, sheet.locator('[name="system.retainer.wage"]'), "5");
    expect(await stored(page, id)).toEqual({ base: 1 });
  });

  test("lays out Morale like Loyalty", async ({ page }) => {
    for (const type of TYPES) {
      const sheet = await openActorSheet(page, await create(page, type));
      const shape = (name) =>
        sheet.locator(`.sheet-header [data-control="${name}"]`).evaluate((el) => {
          const top = el.getBoundingClientRect().top;
          return [...el.querySelectorAll("label, input")].map((child) => {
            const box = child.getBoundingClientRect();
            return [child.tagName, Math.round(box.top - top), Math.round(box.height)];
          });
        });
      expect(await shape("morale"), type).toEqual(await shape("loyalty"));
    }
  });
});

test.describe("a creature with no Morale", () => {
  const cases = [
    ["a character with an empty base", "character", { base: null }],
    ["a monster with an empty base", "monster", { base: null }],
    ["a Mindless monster", "monster", { base: 2, intelligence: "mindless" }],
  ];

  for (const [name, type, data] of cases) {
    test(`${name}: neither CHA nor effects give it a total, and it never rolls`, async ({ page }) => {
      const employerId = await create(page, "character");
      const id = await create(page, type, { ...data, cha: 16, employerId });
      await addEffect(page, id, effect("Bless", 1));
      await addEffect(page, id, effect("Courage", 1, BASE));
      expect(await total(page, id)).toBeNull();

      const morale = control(await openActorSheet(page, id));
      await expect(morale.base).toHaveValue(data.base === null ? "" : "2");
      await expect(morale.base).not.toHaveAttribute("placeholder", /./);
      await expect(morale.total).toHaveValue(DASH);
      await expect(morale.label).toHaveText("Morale");
      await expect(morale.roll).toHaveCount(0);

      const listed = (await openActorSheetTab(page, employerId, "hirelings")).locator('[data-column="morale"]');
      await expect(listed).toHaveText(DASH);
      await expect(listed.locator("a")).toHaveCount(0);

      const messages = await page.evaluate(() => game.messages.size);
      expect(await rollFormula(page, id)).toBeNull();
      await expect(page.locator("#notifications .notification.warning")).toContainText("Borin has no Morale");
      expect(await page.evaluate(() => game.messages.size)).toBe(messages);
    });
  }

  test("a Mindless monster's base is disabled, says why, and returns with its Intelligence", async ({ page }) => {
    const id = await create(page, "monster", { base: 2, intelligence: "mindless" });
    const sheet = await openActorSheet(page, id);
    const morale = control(sheet);
    await expect(morale.base).toBeDisabled();
    await morale.base.hover({ force: true });
    await expect(page.locator("#tooltip")).toHaveText("A Mindless monster has no Morale");

    await enter(page, id, sheet.locator('[name="system.retainer.wage"]'), "5");
    expect(await stored(page, id)).toEqual({ base: 2 });

    await updateActor(page, id, { "system.intelligence": "bestial" });
    await expect(morale.base).toBeEnabled();
    await expect(morale.total).toHaveValue("+2");
    expect(await total(page, id)).toBe(2);
  });

  for (const type of TYPES) {
    test(`clearing a ${type}'s base takes its Morale away, and typing 0 gives it back`, async ({ page }) => {
      const id = await create(page, type, { base: 1 });
      const morale = control(await openActorSheet(page, id));
      await enter(page, id, morale.base, "");
      await expect(morale.total).toHaveValue(DASH);
      expect(await stored(page, id)).toEqual({ base: null });
      await enter(page, id, morale.base, "0");
      await expect(morale.total).toHaveValue("+0");
      await expect(morale.roll).toHaveCount(1);
    });
  }
});

test.describe("the roll and the Hirelings list", () => {
  for (const [type, shown, formula] of [
    ["character", "2", "2d6 + 1 + 1"],
    ["monster", "4", "2d6 + 1 + 1 + 2"],
  ]) {
    test(`use the total of a ${type}`, async ({ page }) => {
      const employerId = await create(page, "character");
      const id = await create(page, type, { base: 1, cha: 16, employerId });
      const listed = (await openActorSheetTab(page, employerId, "hirelings")).locator('[data-column="morale"]');
      await addEffect(page, id, effect("Bless", 1));
      await expect(listed).toHaveText(shown);
      expect(await rollFormula(page, id)).toBe(formula);

      await listed.locator("a").click();
      await dialog(page, "Morale").locator("button[data-action]").filter({ hasText: "Roll" }).first().click();
      await expect
        .poll(() => page.evaluate(() => game.messages.contents.at(-1)?.content.replaceAll(" ", "")))
        .toContain(`${formula.replaceAll(" ", "")}<`);
    });
  }

  test("the list follows effects on the Hireling, its items and its CHA", async ({ page }) => {
    const employerId = await create(page, "character");
    const id = await create(page, "monster", { employerId });
    const listed = (await openActorSheetTab(page, employerId, "hirelings")).locator('[data-column="morale"]');
    await expect(listed).toHaveText("0");
    await addEffect(page, id, effect("Bless", 1));
    await expect(listed).toHaveText("1");
    await addItemWithEffect(page, id, effect("Banner", 2));
    await expect(listed).toHaveText("3");
    await addEffect(page, id, effect("Glamour", 6, CHA_VALUE));
    await expect(listed).toHaveText("5");
  });

  test("an unlinked token has a base of its own", async ({ page }) => {
    const id = await create(page, "monster", { base: 1, cha: 16 });
    const tokenId = await placeToken(page, id, { token: { actorLink: false } });
    const totals = await page.evaluate(
      async ([id, tokenId, path]) => {
        const token = game.scenes.viewed.tokens.get(tokenId);
        await token.actor.update({ [path]: 3 });
        const own = token.actor.system.details.morale.value;
        await token.actor.update({ [path]: null });
        return [own, token.actor.system.details.morale.value, game.actors.get(id).system.details.morale.value];
      },
      [id, tokenId, BASE],
    );
    expect(totals).toEqual([5, null, 3]);
  });
});
