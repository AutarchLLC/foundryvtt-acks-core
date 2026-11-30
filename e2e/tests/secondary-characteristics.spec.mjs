/* global game */
import { createActor, expect, test } from "../support/foundry.mjs";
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
