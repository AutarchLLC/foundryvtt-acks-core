/* global game */
import { createActor, dialog, expect, latestChatMessage, openActorSheet, test } from "../support/foundry.mjs";

test.describe("monster attributes", () => {
  test("a fresh monster has every Attribute at 10, with a modifier of 0", async ({ page }) => {
    const id = await createActor(page, { name: "Plain Ogre", type: "monster" });

    const scores = await page.evaluate((id) => game.actors.get(id).system.scores, id);

    for (const key of ["str", "int", "wis", "dex", "con", "cha"]) {
      expect(scores[key]).toEqual({ value: 10, mod: 0 });
    }
  });

  test("STR adds to a melee bite by the bite's average damage, from the monster table", async ({ page }) => {
    const id = await createActor(page, {
      name: "Mighty Beast",
      type: "monster",
      system: { scores: { str: { value: 18 } } },
    });

    // 1d6 averages 3.5, rounded up to 4: the 3–6 column gives +3
    const small = await buildMeleeBite(page, id, "1d6");
    expect(small.attack.modifiers).toContainEqual({ label: "STR Modifier", value: "+3" });
    expect(small.damage.modifiers).toContainEqual({ label: "STR Modifier", value: "+3" });

    // 1d6×10 averages 35: the 25-or-more column gives +12
    const huge = await buildMeleeBite(page, id, "1d6*10");
    expect(huge.attack.modifiers).toContainEqual({ label: "STR Modifier", value: "+12" });
    expect(huge.damage.modifiers).toContainEqual({ label: "STR Modifier", value: "+12" });
  });

  test("DEX shifts AC and initiative, on top of the stat block", async ({ page }) => {
    const id = await createActor(page, {
      name: "Nimble Cat",
      type: "monster",
      system: { ac: { value: 5 }, initiative: { manual: 1 }, scores: { dex: { value: 16 } } },
    });

    const result = await page.evaluate((id) => {
      const actor = game.actors.get(id);
      return {
        ac: actor.system.ac.value,
        storedAC: actor._source.system.ac.value,
        initiative: actor.system.initiative.value,
      };
    }, id);

    expect(result).toEqual({ ac: 7, storedAC: 5, initiative: 3 });
  });

  test("the Armor Class Bonus adds to AC once, on top of the stat block and DEX", async ({ page }) => {
    const id = await createActor(page, {
      name: "Warded Cat",
      type: "monster",
      system: { ac: { value: 5, mod: 1 }, scores: { dex: { value: 16 } } },
    });

    const result = await page.evaluate((id) => {
      const actor = game.actors.get(id);
      return { ac: actor.system.ac.value, storedAC: actor._source.system.ac.value };
    }, id);

    expect(result).toEqual({ ac: 8, storedAC: 5 });
  });

  test("the monster header edits the stat block AC, not the total AC", async ({ page }) => {
    const id = await createActor(page, {
      name: "Clumsy Ox",
      type: "monster",
      system: { ac: { value: 4, mod: 2 }, scores: { dex: { value: 3 } } },
    });
    const sheet = await openActorSheet(page, id);
    const acInput = sheet.locator('input[name="system.ac.value"]');
    await expect(acInput).toHaveValue("4");
    await expect(acInput).toHaveAttribute("data-tooltip", "Stat block AC. Total with all modifiers: 3");

    // Submitting the sheet must not store the derived AC back
    await sheet.locator('input[name="system.initiative.manual"]').fill("2");
    await sheet.locator('input[name="system.initiative.manual"]').press("Enter");
    await expect.poll(() => page.evaluate((id) => game.actors.get(id).system.initiative.manual, id)).toBe(2);

    const ac = await page.evaluate((id) => {
      const actor = game.actors.get(id);
      return { total: actor.system.ac.value, stored: actor._source.system.ac.value };
    }, id);
    expect(ac).toEqual({ total: 3, stored: 4 });
  });

  test("STR is not added to missile damage", async ({ page }) => {
    const id = await createActor(page, {
      name: "Mighty Archer",
      type: "monster",
      system: { scores: { str: { value: 18 } } },
    });

    const { damage } = await page.evaluate(async (id) => {
      const { buildAttackThrow } = await import("/systems/acks/module/throw/attack-throw-builder.mjs");
      const actor = game.actors.get(id);
      const [weapon] = await actor.createEmbeddedDocuments("Item", [
        { name: "Spines", type: "weapon", system: { missile: true, damage: { base: { formula: "1d6" } } } },
      ]);
      return buildAttackThrow(actor, weapon, { attackType: "missile" });
    }, id);

    expect(damage.modifiers.map((m) => m.label)).not.toContain("STR Modifier");
  });

  test("WIL shifts a saving throw", async ({ page }) => {
    const id = await createActor(page, {
      name: "Stubborn Mule",
      type: "monster",
      system: { scores: { wis: { value: 16 } } },
    });

    const formula = await page.evaluate(async (id) => {
      const skipKey = game.settings.get("acks", "skip-dialog-key");
      const roll = await game.actors.get(id).rollSave("paralysis", { event: { [skipKey]: true } });
      return roll.formula;
    }, id);

    expect(formula).toBe("1d20 + 2");
  });

  test("an Attribute check rolls against the monster's score", async ({ page }) => {
    const id = await createActor(page, {
      name: "Clever Fox",
      type: "monster",
      system: { scores: { int: { value: 14 } } },
    });

    const messagesBefore = await page.evaluate(() => game.messages.size);
    await page.evaluate(async (id) => {
      const skipKey = game.settings.get("acks", "skip-dialog-key");
      await game.actors.get(id).rollCheck("int", { event: { [skipKey]: true } });
    }, id);
    await expect.poll(() => page.evaluate(() => game.messages.size)).toBe(messagesBefore + 1);

    const card = await latestChatMessage(page);
    await expect(card).toContainText("Intellect");
    await expect(card.locator(".roll-result")).toHaveText(/^\s*(Success|Failure)\s+\(14\)\s*$/);
  });

  test("the sheet hides the Attributes until Actor Tweaks shows them; they roll from the sheet", async ({ page }) => {
    const id = await createActor(page, {
      name: "Shown Wolf",
      type: "monster",
      system: { scores: { dex: { value: 13 } } },
    });
    const strength = (sheet) => sheet.locator('[data-action="rollAttribute"][data-attribute="str"]');

    let sheet = await openActorSheet(page, id);
    await expect(strength(sheet)).toHaveCount(0);

    await page.evaluate((id) => game.actors.get(id).update({ "system.showAttributes": true }), id);
    sheet = await openActorSheet(page, id);
    await expect(strength(sheet)).toBeVisible();
    await expect(sheet.locator('input[name="system.scores.dex.value"]')).toHaveValue("13");

    await strength(sheet).click();
    const rollDialog = dialog(page, "Strength");
    await rollDialog.locator('button[data-action="ok"]').click();
    await expect(rollDialog).toBeHidden();
    await expect(await latestChatMessage(page)).toContainText("Strength check");
  });

  test("Actor Tweaks offers the Show Attributes toggle for monsters only", async ({ page }) => {
    const monsterId = await createActor(page, { name: "Tweaked Bear", type: "monster" });
    const characterId = await createActor(page, { name: "Tweaked Fighter", type: "character" });

    const hasToggle = (id) =>
      page.evaluate(async (id) => {
        const { default: ActorTweaksConfig } = await import("/systems/acks/module/apps/actor-tweaks-config.mjs");
        const tweaks = new ActorTweaksConfig({ document: game.actors.get(id) });
        await tweaks.render({ force: true });
        const found = Boolean(tweaks.element.querySelector('[name="system.showAttributes"]'));
        await tweaks.close();
        return found;
      }, id);

    expect(await hasToggle(monsterId)).toBe(true);
    expect(await hasToggle(characterId)).toBe(false);
  });

  test("the Mortal Wounds and Tampering with Mortality apps read the monster's CON and WIL", async ({ page }) => {
    const id = await createActor(page, {
      name: "Hardy Troll",
      type: "monster",
      system: { scores: { con: { value: 18 }, wis: { value: 3 } } },
    });

    const mods = await page.evaluate((id) => {
      const actor = game.actors.get(id);
      return { con: actor.getConModifier(), will: actor.getWillModifier() };
    }, id);

    expect(mods).toEqual({ con: 3, will: -3 });
  });
});

/**
 * Build a melee attack throw with a new natural weapon, as the Attack Throw dialog does.
 * @param {import("@playwright/test").Page} page
 * @param {string} actorId
 * @param {string} formula  Damage formula of the bite
 * @returns {Promise<{attack: TRollSpec, damage: TRollSpec}>}
 */
function buildMeleeBite(page, actorId, formula) {
  return page.evaluate(
    async ({ id, formula }) => {
      const { buildAttackThrow } = await import("/systems/acks/module/throw/attack-throw-builder.mjs");
      const actor = game.actors.get(id);
      const [weapon] = await actor.createEmbeddedDocuments("Item", [
        { name: "Bite", type: "weapon", system: { melee: true, damage: { base: { formula } } } },
      ]);
      const { attack, damage } = buildAttackThrow(actor, weapon, { attackType: "melee" });
      return { attack, damage };
    },
    { id: actorId, formula },
  );
}
