/* global game */
import { createActor, enter, expect, openActorSheet, openActorSheetTab, test } from "../support/foundry.mjs";
import { readStored, reloadWorld } from "../support/stored-data.mjs";

test.describe("monster secondary characteristics", () => {
  test("a new monster gets the defaults", async ({ page }) => {
    const actorId = await createActor(page, { name: "New monster", type: "monster" });

    const { system } = await readStored(page, "Actor", actorId);
    expect(system.intelligence).toBe("bestial");
    expect(system.carnivore).toBe(false);
    expect(system.supplyCost).toBe(0);
    expect(system.battleRating).toBe(0);
    expect(system.training).toEqual({ period: 1, modifier: 0 });
    expect(system.lifespan).toEqual({
      indefinite: false,
      oviparous: false,
      juvenile: null,
      adolescent: null,
      adult: null,
      middleAged: null,
      old: null,
      ancient: null,
      maximum: null,
    });
    expect(system.untrainedValue).toEqual({ baby: null, juvenile: null, adult: null });
    expect(system.trainedValues).toEqual([]);
  });

  test("characters do not get them", async ({ page }) => {
    const actorId = await createActor(page, { name: "New character", type: "character" });

    const { system } = await readStored(page, "Actor", actorId);
    for (const key of ["intelligence", "lifespan", "training", "untrainedValue", "trainedValues"]) {
      expect(system).not.toHaveProperty(key);
    }
  });

  test("every value the stat block can print is stored and survives a reload", async ({ page }) => {
    const actorId = await createActor(page, { name: "Elf-like monster", type: "monster" });
    const update = {
      intelligence: "sapient",
      carnivore: true,
      supplyCost: 2.5,
      battleRating: 0.15,
      // trainable, but Sapient: no Training Modifier
      training: { period: 3, modifier: null },
      // the elf's 0/4/15/51/-/-/-/200, hatching from an egg
      lifespan: {
        indefinite: false,
        oviparous: true,
        juvenile: 4,
        adolescent: 15,
        adult: 51,
        middleAged: null,
        old: null,
        ancient: null,
        maximum: 200,
      },
      untrainedValue: { baby: null, juvenile: 0, adult: 37.5 },
      trainedValues: [
        { value: 250, role: "War mount" },
        { value: null, role: "" },
        { value: 0, role: null },
      ],
    };

    await page.evaluate(([id, system]) => game.actors.get(id).update({ system }), [actorId, update]);
    await reloadWorld(page);

    const { system } = await readStored(page, "Actor", actorId);
    expect(system).toMatchObject(update);
    expect(system.trainedValues).toEqual(update.trainedValues);
  });

  test("an untrainable monster with an Indefinite Lifespan is stored as such", async ({ page }) => {
    const actorId = await createActor(page, { name: "Mindless monster", type: "monster" });

    await page.evaluate(
      (id) =>
        game.actors.get(id).update({
          "system.intelligence": "mindless",
          "system.training": { period: null, modifier: null },
          "system.lifespan.indefinite": true,
        }),
      actorId,
    );

    const { system } = await readStored(page, "Actor", actorId);
    expect(system.intelligence).toBe("mindless");
    expect(system.training).toEqual({ period: null, modifier: null });
    expect(system.lifespan.indefinite).toBe(true);
  });

  test("invalid values are rejected", async ({ page }) => {
    const actorId = await createActor(page, { name: "Invalid monster", type: "monster" });

    const errors = await page.evaluate((id) => {
      const { fields } = game.actors.get(id).system.schema;
      const invalid = (field, value) => !!field.validate(value);
      return [
        invalid(fields.intelligence, "genius"),
        invalid(fields.supplyCost, -1),
        invalid(fields.supplyCost, null),
        invalid(fields.battleRating, -0.5),
        invalid(fields.training.fields.period, 0),
        invalid(fields.training.fields.period, 1.5),
        invalid(fields.training.fields.modifier, 0.5),
        invalid(fields.lifespan.fields.maximum, -1),
        invalid(fields.untrainedValue.fields.adult, -1),
      ];
    }, actorId);

    expect(errors).toEqual(Array(9).fill(true));
  });
});

test.describe("monster sheet: Secondary Characteristics tab", () => {
  test("the tab comes after Primary Characteristics and before Encounter, with the fields in stat block order", async ({
    page,
  }) => {
    const actorId = await createActor(page, { name: "Tabbed monster", type: "monster" });
    const sheet = await openActorSheet(page, actorId);

    const tabIds = await sheet.locator("nav.tabs [data-tab]").evaluateAll((tabs) => tabs.map((t) => t.dataset.tab));
    expect(tabIds.slice(1, 4)).toEqual(["primaryCharacteristics", "secondaryCharacteristics", "encounter"]);
    await expect(sheet.locator('nav [data-tab="secondaryCharacteristics"]')).toHaveText(/Secondary Characteristics/);

    const tab = await openActorSheetTab(page, actorId, "secondaryCharacteristics");
    const labels = await tab.locator("[data-field]").evaluateAll((els) => els.map((el) => el.dataset.field));
    expect(labels).toEqual([
      "intelligence",
      "carnivore",
      "supplyCost",
      "training",
      "battleRating",
      "lifespan",
      "untrainedValue",
      "trainedValues",
    ]);

    // the defaults of a new monster
    await expect(tab.locator('[name="system.intelligence"]')).toHaveValue("bestial");
    await expect(tab.locator('[name="system.carnivore"]')).not.toBeChecked();
    await expect(tab.locator('[name="system.supplyCost"]')).toHaveValue("0");
    await expect(tab.locator('[name="system.training.period"]')).toHaveValue("1");
    await expect(tab.locator('[name="system.training.modifier"]')).toHaveValue("0");
    await expect(tab.locator('[name="system.battleRating"]')).toHaveValue("0");
    await expect(tab.locator('[name="system.lifespan.adult"]')).toHaveValue("");
    await expect(tab.locator('[name="system.lifespan.adult"]')).toHaveAttribute("placeholder", "—");
    await expect(tab.locator('[name="system.untrainedValue.baby"]')).toHaveAttribute("placeholder", "—");
    await expect(tab.locator(".trained-value")).toHaveCount(0);

    // units
    await expect(tab.locator('[data-field="supplyCost"]')).toContainText("gp / week");
    await expect(tab.locator('[data-field="training"]')).toContainText("months");
    await expect(tab.locator('[data-field="lifespan"]')).toContainText("years");
    await expect(tab.locator('[data-field="untrainedValue"]')).toContainText("gp");
  });

  test("each field is edited in place, an emptied number is stored as null, and all survive a reload", async ({
    page,
  }) => {
    const actorId = await createActor(page, { name: "Edited monster", type: "monster" });
    let tab = await openActorSheetTab(page, actorId, "secondaryCharacteristics");
    const field = (name) => tab.locator(`[name="system.${name}"]`);

    await enter(page, actorId, field("intelligence"), "sapient");
    await enter(page, actorId, field("carnivore"), "true");
    await enter(page, actorId, field("supplyCost"), "2.5");
    await enter(page, actorId, field("training.period"), "3");
    await enter(page, actorId, field("training.modifier"), "-1");
    await enter(page, actorId, field("battleRating"), "0.15");
    await enter(page, actorId, field("lifespan.juvenile"), "4");
    await enter(page, actorId, field("lifespan.maximum"), "200");
    await enter(page, actorId, field("untrainedValue.adult"), "37.5");
    await enter(page, actorId, field("untrainedValue.adult"), "");
    await enter(page, actorId, field("training.modifier"), "");

    await page.evaluate((id) => game.actors.get(id).sheet.close(), actorId);
    await reloadWorld(page);
    const { system } = await readStored(page, "Actor", actorId);
    expect(system).toMatchObject({
      intelligence: "sapient",
      carnivore: true,
      supplyCost: 2.5,
      battleRating: 0.15,
      training: { period: 3, modifier: null },
      untrainedValue: { baby: null, juvenile: null, adult: null },
    });
    expect(system.lifespan).toMatchObject({ juvenile: 4, adolescent: null, maximum: 200 });

    tab = await openActorSheetTab(page, actorId, "secondaryCharacteristics");
    await expect(field("intelligence")).toHaveValue("sapient");
    await expect(field("carnivore")).toBeChecked();
    await expect(field("supplyCost")).toHaveValue("2.5");
    await expect(field("battleRating")).toHaveValue("0.15");
    await expect(field("training.modifier")).toHaveValue("");
    await expect(field("training.modifier")).toHaveAttribute("placeholder", "None");
    await expect(field("lifespan.maximum")).toHaveValue("200");
  });

  test("an untrainable monster's Training Modifier is disabled and kept", async ({ page }) => {
    const actorId = await createActor(page, {
      name: "Untrainable monster",
      type: "monster",
      system: { training: { period: 2, modifier: 1 } },
    });
    const tab = await openActorSheetTab(page, actorId, "secondaryCharacteristics");
    const modifier = tab.locator('[name="system.training.modifier"]');

    await expect(modifier).toBeEnabled();
    await enter(page, actorId, tab.locator('[name="system.training.period"]'), "");
    await expect(tab.locator('[name="system.training.period"]')).toHaveAttribute("placeholder", "None");
    await expect(modifier).toBeDisabled();
    expect((await readStored(page, "Actor", actorId)).system.training).toEqual({ period: null, modifier: 1 });

    await enter(page, actorId, tab.locator('[name="system.training.period"]'), "6");
    await expect(modifier).toBeEnabled();
    await expect(modifier).toHaveValue("1");
  });

  test("Baby shows 0, or E when Oviparous, and Indefinite disables the ages but keeps them", async ({ page }) => {
    const actorId = await createActor(page, {
      name: "Aging monster",
      type: "monster",
      system: { lifespan: { juvenile: 2, adult: 10, maximum: 60 } },
    });
    const tab = await openActorSheetTab(page, actorId, "secondaryCharacteristics");
    const baby = tab.locator('.lifespan [data-age="baby"]');
    const ages = tab.locator(".lifespan input[type=number]");

    await expect(baby).toHaveText("0");
    await expect(baby.locator("input")).toHaveCount(0);
    await expect(ages).toHaveCount(7);

    await enter(page, actorId, tab.locator('[name="system.lifespan.oviparous"]'), "true");
    await expect(baby).toHaveText("E");

    await enter(page, actorId, tab.locator('[name="system.lifespan.indefinite"]'), "true");
    for (const age of await ages.all()) await expect(age).toBeDisabled();
    // a later edit elsewhere on the sheet does not wipe the disabled ages
    await enter(page, actorId, tab.locator('[name="system.supplyCost"]'), "1");
    expect((await readStored(page, "Actor", actorId)).system.lifespan).toMatchObject({
      indefinite: true,
      oviparous: true,
      juvenile: 2,
      adult: 10,
      maximum: 60,
    });

    await enter(page, actorId, tab.locator('[name="system.lifespan.indefinite"]'), "false");
    for (const age of await ages.all()) await expect(age).toBeEnabled();
    await expect(tab.locator('[name="system.lifespan.adult"]')).toHaveValue("10");
  });

  test("Trained Values are added, edited and deleted", async ({ page }) => {
    const actorId = await createActor(page, { name: "Trainable monster", type: "monster" });
    const tab = await openActorSheetTab(page, actorId, "secondaryCharacteristics");
    const stored = async () => (await readStored(page, "Actor", actorId)).system.trainedValues;

    await tab.locator('[data-action="addTrainedValue"]').click();
    await expect(tab.locator(".trained-value")).toHaveCount(1);
    await expect(tab.locator('[name="system.trainedValues.0.value"]')).toHaveAttribute("placeholder", "—");
    await enter(page, actorId, tab.locator('[name="system.trainedValues.0.value"]'), "250");
    await enter(page, actorId, tab.locator('[name="system.trainedValues.0.role"]'), "War mount");

    await tab.locator('[data-action="addTrainedValue"]').click();
    await enter(page, actorId, tab.locator('[name="system.trainedValues.1.role"]'), "Guard animal");
    expect(await stored()).toEqual([
      { value: 250, role: "War mount" },
      { value: null, role: "Guard animal" },
    ]);

    await tab.locator('.trained-value[data-index="0"] [data-action="deleteTrainedValue"]').click();
    await expect(tab.locator(".trained-value")).toHaveCount(1);
    expect(await stored()).toEqual([{ value: null, role: "Guard animal" }]);
  });
});
