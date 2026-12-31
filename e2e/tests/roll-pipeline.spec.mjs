/* global CONFIG, foundry, game */
import { createActor, dialog, expect, openActorSheetTab, test } from "../support/foundry.mjs";
import { readRollCard, rollCard } from "../support/rolls.mjs";

const AVERAGE = Object.fromEntries(["str", "int", "wis", "dex", "con", "cha"].map((key) => [key, { value: 10 }]));

/** Every roll method that posts to chat, called on an actor from {@link createRoller}. */
const ROLLS = {
  "Saving Throw": (actor, options) => actor.makeSavingThrow("death", options),
  "adventuring throw": (actor, options) => actor.makeAdventuringThrow("climb", options),
  "Attribute check": (actor, options) => actor.rollCheck("str", options),
  Morale: (actor, options) => actor.rollMorale(options),
  Loyalty: (actor, options) => actor.rollLoyalty(options),
  reaction: (actor, options) => actor.rollReaction(options),
  "Hit Dice": (actor, options) => actor.rollHitDice(options),
  healing: (actor, options) => actor.rollBHR(options),
  proficiency: (actor, options) => actor.items.getName("Climbing").rollFormula(options),
  "attack throw": (actor, options) => actor.makeAttackThrow({ item: actor.items.getName("Sword"), ...options }),
};
const THROWS = ["Saving Throw", "adventuring throw", "proficiency", "attack throw"];
const WITHOUT_OUTCOME = ["Morale", "Loyalty", "reaction", "Hit Dice", "healing"];
const WITHOUT_DIALOG = ["healing", "proficiency"];

const createRoller = (page) =>
  createActor(page, {
    name: "Aria",
    type: "character",
    system: { scores: AVERAGE },
    items: [
      { name: "Climbing", type: "ability", system: { roll: "1d20", rollType: "above", rollTarget: 11 } },
      { name: "Sword", type: "weapon", system: { melee: true, damage: { base: { formula: "1d6" } } } },
    ],
  });

/** Make a roll without its dialog and return the outcome, with the message it posted. */
const roll = (page, actorId, name, options = {}) =>
  page.evaluate(
    async ({ actorId, source, options }) => {
      const before = game.messages.size;
      const method = new Function(`return ${source}`)();
      const outcome = await method(game.actors.get(actorId), { skipDialog: true, ...options });
      const { message } = outcome;
      return {
        total: outcome.total,
        rolled: outcome.roll.total,
        formula: outcome.roll.formula,
        targetValue: outcome.targetValue,
        isSuccess: outcome.isSuccess,
        tableResult: outcome.tableResult ?? null,
        posted: game.messages.size - before,
        message: message && {
          rolls: message.rolls.map((r) => r.total),
          whisper: message.whisper.map((user) => user.id ?? user).sort(),
          blind: message.blind,
          content: message.content,
        },
      };
    },
    { actorId, source: ROLLS[name].toString(), options },
  );

test.describe("every roll", () => {
  for (const name of Object.keys(ROLLS)) {
    test(`${name}: returns its outcome and posts its dice`, async ({ page }) => {
      const outcome = await roll(page, await createRoller(page), name);
      expect(outcome.posted).toBe(1);
      expect(outcome.message.rolls[0]).toBe(outcome.rolled);
      if (WITHOUT_OUTCOME.includes(name)) {
        expect(outcome).toMatchObject({ isSuccess: null, targetValue: null });
      } else {
        expect(typeof outcome.isSuccess).toBe("boolean");
        expect(typeof outcome.targetValue).toBe("number");
      }
    });

    test(`${name}: rolls without a message when createMessage is false`, async ({ page }) => {
      const outcome = await roll(page, await createRoller(page), name, { createMessage: false });
      expect(outcome).toMatchObject({ posted: 0, message: null });
      expect(typeof outcome.total).toBe("number");
    });

    test(`${name}: adds and lists extra modifiers`, async ({ page }) => {
      const modifiers = [{ label: "Blessing", value: 2 }];
      const outcome = await roll(page, await createRoller(page), name, { modifiers });
      expect(outcome.formula).toMatch(/\+ 2$/);
      expect(outcome.message.content.replace(/<[^>]*>|\s/g, "")).toContain("Blessing+2");
    });

    if (!WITHOUT_DIALOG.includes(name)) {
      test(`${name}: a dismissed dialog returns null and posts nothing`, async ({ page }) => {
        const id = await createRoller(page);
        const pending = await page.evaluateHandle(
          ({ id, source }) => ({ rolled: new Function(`return ${source}`)()(game.actors.get(id), {}) }),
          { id, source: ROLLS[name].toString() },
        );
        const open = page.locator("dialog.application, .attack-throw-dialog");
        await open.locator('.window-header [data-action="close"]').click();
        expect(await pending.evaluate(({ rolled }) => rolled)).toBeNull();
        expect(await page.evaluate(() => game.messages.size)).toBe(0);
      });
    }
  }

  test("only Throws take another Target Value", async ({ page }) => {
    const id = await createRoller(page);
    for (const name of THROWS) {
      expect(await roll(page, id, name, { targetValue: -40 }), name).toMatchObject({ targetValue: -40 });
    }
    expect((await roll(page, id, "Attribute check", { targetValue: -40 })).targetValue).toBe(10);
    expect((await roll(page, id, "Morale", { targetValue: -40 })).targetValue).toBeNull();
  });
});

test.describe("message modes", () => {
  for (const name of ["Saving Throw", "attack throw"]) {
    test(`${name}: public, GM, blind and self`, async ({ page }) => {
      const id = await createRoller(page);
      const { gms, self } = await page.evaluate(() => ({
        gms: game.users
          .filter((u) => u.isGM)
          .map((u) => u.id)
          .sort(),
        self: [game.user.id],
      }));
      for (const [messageMode, whisper, blind] of [
        ["public", [], false],
        ["gm", gms, false],
        ["blind", gms, true],
        ["self", self, false],
      ]) {
        const { message } = await roll(page, id, name, { messageMode });
        expect(message, messageMode).toMatchObject({ whisper, blind });
      }
    });
  }

  test("a roll uses the user's current mode by default", async ({ page }) => {
    const id = await createRoller(page);
    await page.evaluate(() => game.settings.set("core", "messageMode", "self"));
    try {
      expect((await roll(page, id, "Morale")).message.whisper).toHaveLength(1);
    } finally {
      await page.evaluate(() => game.settings.set("core", "messageMode", "public"));
    }
  });

  test("a GM's blind proficiency roll is for themself, whatever mode is asked for", async ({ page }) => {
    const id = await createRoller(page);
    await page.evaluate((id) => game.actors.get(id).items.getName("Climbing").update({ "system.blindroll": true }), id);
    const { message } = await roll(page, id, "proficiency", { messageMode: "public" });
    expect(message).toMatchObject({ whisper: [await page.evaluate(() => game.user.id)], blind: false });
  });
});

test.describe("the simple roll dialog", () => {
  test("offers the current message modes and uses the chosen one", async ({ page }) => {
    const id = await createRoller(page);
    await page.evaluate((id) => void game.actors.get(id).makeSavingThrow("death"), id);
    const rollDialog = dialog(page, "Death Save");
    const select = rollDialog.locator('[name="messageMode"]');
    expect(await select.locator("option").evaluateAll((els) => els.map((el) => el.value))).toEqual(
      await page.evaluate(() => Object.keys(CONFIG.ChatMessage.modes)),
    );
    await select.selectOption("blind");
    await rollDialog.locator('button[data-action="ok"]').click();
    await expect.poll(() => page.evaluate(() => game.messages.contents.at(-1)?.blind)).toBe(true);
  });

  test("does not roll with an invalid situational modifier", async ({ page }) => {
    const id = await createRoller(page);
    await page.evaluate((id) => void game.actors.get(id).makeSavingThrow("death"), id);
    const rollDialog = dialog(page, "Death Save");
    const bonus = rollDialog.locator('[name="bonus"]');
    const ok = rollDialog.locator('button[data-action="ok"]');

    await bonus.fill("1d");
    await expect(ok).toBeDisabled();
    await bonus.press("Enter");
    await expect(rollDialog).toBeVisible();
    expect(await page.evaluate(() => game.messages.size)).toBe(0);

    await bonus.fill("1d4");
    await expect(ok).toBeEnabled();
    await bonus.press("Enter");
    await expect.poll(() => page.evaluate(() => game.messages.contents[0]?.rolls[0].formula)).toBe("1d20 + 1d4");
  });
});

test("a blind roll never asks for manual dice", async ({ page }) => {
  const id = await createRoller(page);
  const monsterId = await createActor(page, {
    name: "Goblin",
    type: "monster",
    system: { encounter: { dungeon: { outside: { number: "2d4" } } } },
  });
  /** The names of the rolls that open Foundry's window for entering dice results by hand. */
  const findPrompted = (messageMode) =>
    page.evaluate(
      async ({ id, monsterId, rolls, messageMode }) => {
        const setting = foundry.dice.Roll.DICE_CONFIGURATION_SETTING;
        const { randomUniform } = CONFIG.Dice;
        const stored = game.settings.get("core", setting);
        await game.settings.set("core", setting, { default: "manual" });
        // a natural 20, so that the attack also rolls damage
        CONFIG.Dice.randomUniform = () => 0.001;
        const { RollResolver } = foundry.applications.dice;
        const findResolver = () =>
          [...foundry.applications.instances.values()].find((app) => app instanceof RollResolver && app.rendered);
        const prompted = [];
        try {
          for (const [name, source] of rolls) {
            const actor = game.actors.get(name === "encounter" ? monsterId : id);
            let isDone = false;
            const rolling = new Function(`return ${source}`)()(actor, { skipDialog: true, messageMode }).then(() => {
              isDone = true;
            });
            while (!isDone) {
              const resolver = findResolver();
              if (resolver) {
                if (!prompted.includes(name)) prompted.push(name);
                await resolver.close();
              }
              await new Promise((resolve) => setTimeout(resolve, 10));
            }
            await rolling;
          }
        } finally {
          CONFIG.Dice.randomUniform = randomUniform;
          await game.settings.set("core", setting, stored);
        }
        return prompted;
      },
      {
        id,
        monsterId,
        messageMode,
        rolls: [
          ...Object.entries(ROLLS).map(([name, method]) => [name, method.toString()]),
          ["encounter", `(actor, options) => actor.rollEncounterEntry("dungeon.outside", options)`],
        ],
      },
    );
  expect(await findPrompted("gm")).toEqual([...Object.keys(ROLLS), "encounter"]);
  expect(await findPrompted("blind")).toEqual([]);
});

test.describe("clicking a roll on the sheet", () => {
  test("shows the dialog, unless the skip-dialog key is held", async ({ page }) => {
    const id = await createRoller(page);
    const tab = await openActorSheetTab(page, id, "attributes");
    const save = tab.locator('[data-save="death"]').first();
    await save.click({ modifiers: ["Shift"] });
    await expect.poll(() => page.evaluate(() => game.messages.size)).toBe(1);
    await expect(dialog(page, "Death Save")).toHaveCount(0);
    await save.click();
    await expect(dialog(page, "Death Save")).toBeVisible();
  });

  test("Hit Dice show the dialog even with the skip-dialog key", async ({ page }) => {
    const id = await createRoller(page);
    await openActorSheetTab(page, id, "attributes");
    await page.locator('[data-action="rollHitDice"]').click({ modifiers: ["Shift"] });
    await expect(dialog(page, "Hit Dice roll")).toBeVisible();
  });
});

test("the character stat generator posts its dice", async ({ page }) => {
  const id = await createRoller(page);
  await page.evaluate(async (id) => {
    const { default: Generator } = await import("/systems/acks/module/apps/character-stat-generator.mjs");
    await new Generator({ actor: game.actors.get(id) }).render({ force: true });
  }, id);
  const app = page.locator(".stat-gen-app");
  await app.locator('[data-score="str"][data-formula="3d6"]').click();
  await expect.poll(() => page.evaluate(() => game.messages.contents[0]?.rolls.length)).toBe(1);
  const total = await page.evaluate(() => game.messages.contents[0].rolls[0].total);
  await expect(app.locator('input[name="scores.str"]')).toHaveValue(String(total));
  await app.locator('.window-header [data-action="close"]').click();
});

test.describe("cards", () => {
  for (const [name, title] of [
    ["Morale", "Morale Roll"],
    ["reaction", "Reaction Roll"],
    ["Loyalty", "Loyalty Roll"],
    ["adventuring throw", "Climb Throw"],
    ["Attribute check", "Strength check"],
  ]) {
    test(`the ${name} card is titled "${title}"`, async ({ page }) => {
      await roll(page, await createRoller(page), name);
      expect((await readRollCard(page)).title).toBe(title);
    });
  }

  test("a Morale card lists each modifier by its source", async ({ page }) => {
    const id = await createActor(page, {
      name: "Orc",
      type: "monster",
      system: { scores: { cha: { value: 16 } }, details: { morale: { base: -1 } } },
      effects: [{ name: "Bless", system: { changes: [{ key: "system.details.morale.mod", type: "add", value: 1 }] } }],
    });
    const card = await rollCard(page, id, "rollMorale", {
      dice: [
        [3, 6],
        [4, 6],
      ],
    });
    expect(card.total).toBe(9);
    expect(card.modifiers).toEqual([
      { label: "Base", value: "-1" },
      { label: "Bless", value: "+1" },
      { label: "CHA Modifier", value: "+2" },
    ]);
  });

  test("a Loyalty card lists each modifier by its source", async ({ page }) => {
    const employerId = await createActor(page, {
      name: "Employer",
      type: "character",
      system: { scores: { cha: { value: 16 } } },
    });
    const id = await createActor(page, {
      name: "Borin",
      type: "character",
      system: { retainer: { enabled: true, managerid: employerId, loyalty: { base: -1 } } },
      effects: [{ name: "Oath", system: { changes: [{ key: "system.retainer.loyalty.mod", type: "add", value: 1 }] } }],
    });
    const card = await rollCard(page, id, "rollLoyalty", {
      dice: [
        [3, 6],
        [4, 6],
      ],
    });
    expect(card).toMatchObject({ total: 9, details: "Loyal" });
    expect(card.modifiers).toEqual([
      { label: "Base", value: "-1" },
      { label: "Oath", value: "+1" },
      { label: "Employer's CHA Modifier", value: "+2" },
    ]);
  });

  test("a table roll below 2 shows its real total", async ({ page }) => {
    const id = await createActor(page, {
      name: "Borin",
      type: "character",
      system: { retainer: { enabled: true, loyalty: { base: -5 } } },
    });
    const card = await rollCard(page, id, "rollLoyalty", {
      dice: [
        [1, 6],
        [1, 6],
      ],
    });
    expect(card).toMatchObject({ total: -3, details: "Becomes Hostile" });
  });

  test("a Hit Dice roll below 1 shows the real roll and the minimum, and its outcome's total is 1", async ({
    page,
  }) => {
    const outcome = await roll(page, await createRoller(page), "Hit Dice", {
      modifiers: [{ label: "Curse", value: -20 }],
    });
    expect(outcome.total).toBe(1);
    expect(outcome.rolled).toBeLessThan(1);
    expect((await readRollCard(page)).total).toBe(outcome.rolled);
    expect(outcome.message.content).toContain("The minimum is 1");
  });

  test("a name with HTML in it is shown as text", async ({ page }) => {
    const id = await createActor(page, { name: "Orc <b>Boss</b>", type: "monster" });
    const { details } = await rollCard(page, id, "rollReaction", {
      dice: [
        [1, 6],
        [1, 6],
      ],
    });
    expect(details).toBe("Orc <b>Boss</b> is Hostile and attacks");
  });
});
