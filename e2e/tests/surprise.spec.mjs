/* global CONFIG, Combat, canvas, game */
import { createActor, dialog, expect, joinWorld, openActorSheet, placeToken, test } from "../support/foundry.mjs";

const FRIENDLY = 1;
const HOSTILE = -1;

/** Avoid Surprise values that decide the 1d6 surprise roll whatever the die shows. */
const ALWAYS_SURPRISED = -20;
const NEVER_SURPRISED = 20;

/**
 * Put one token per combatant on the scene and add them all to an active combat.
 * @param {import("@playwright/test").Page} page
 * @param {{name: string, disposition: number, avoid?: number, others?: number, initiative?: number}[]} combatants
 */
async function createCombat(page, combatants) {
  const tokenIds = [];
  for (const { name, disposition, avoid = 0, others = 0, initiative = 0 } of combatants) {
    const actorId = await createActor(page, {
      name,
      type: disposition === FRIENDLY ? "character" : "monster",
      system: {
        surprise: { avoidsurprise: avoid, surpriseothers: others },
        initiative: { base: initiative },
      },
    });
    tokenIds.push(await placeToken(page, actorId, { token: { name, disposition } }));
  }
  await addToCombat(page, tokenIds);
}

/** Add the tokens to a new active combat. */
async function addToCombat(page, tokenIds) {
  await page.evaluate(async (tokenIds) => {
    const combat = await Combat.implementation.create({ scene: canvas.scene.id, active: true });
    await combat.createEmbeddedDocuments(
      "Combatant",
      tokenIds.map((tokenId) => ({
        tokenId,
        sceneId: canvas.scene.id,
        actorId: canvas.scene.tokens.get(tokenId).actorId,
      })),
    );
  }, tokenIds);
}

/** Create a combat of a friendly and a hostile token linked to one actor, "Twin", and return the actor's id. */
async function createLinkedCombat(page) {
  const actorId = await createActor(page, { name: "Twin", type: "character" });
  const tokenIds = [];
  for (const disposition of [FRIENDLY, HOSTILE]) {
    tokenIds.push(await placeToken(page, actorId, { token: { name: "Twin", disposition, actorLink: true } }));
  }
  await addToCombat(page, tokenIds);
  return actorId;
}

/** Set Surprised on a combatant by hand. */
const setSurprised = (page, name) =>
  page.evaluate(async (name) => {
    await game.combat.combatants.getName(name).actor.toggleStatusEffect("surprised", { active: true });
  }, name);

/** Press Begin Combat and return the Surprise Matrix window. */
async function openMatrix(page) {
  await page.evaluate(() => game.combat.startCombat());
  const matrix = page.locator(".surprise-matrix-app");
  await expect(matrix).toBeVisible();
  return matrix;
}

/**
 * Roll surprise in the matrix, which then asks for the action declaration. By default both sides roll (line of sight,
 * no foreknowledge: no matrix modifier).
 */
async function rollSurprise(matrix, { adventurers = "los" } = {}) {
  await matrix.locator(`[data-adventurer-status="${adventurers}"][data-monster-status="los"]`).click();
  await expect(matrix).toHaveCount(0);
}

/** Roll surprise and start round 1. */
async function rollSurpriseAndStart(page, matrix, options) {
  await rollSurprise(matrix, options);
  await dialog(page, "Actions declaration").locator('button[data-action="yes"]').click();
  await page.waitForFunction(() => game.combat.round === 1);
}

/** The state a combat start leaves behind: the combat's own, and the names of the surprised combatants. */
const startState = (page) =>
  page.evaluate(() => ({
    round: game.combat.round,
    initDone: !!game.combat.getFlag("acks", "initDone"),
    surprised: game.combat.combatants.filter((c) => c.actor.hasEffect("surprised")).map((c) => c.name),
  }));

const currentName = (page) => page.evaluate(() => game.combat.combatant?.name ?? null);

/** Surprise cards by speaker name. */
const surpriseMessages = (page) =>
  page.evaluate(() =>
    Object.fromEntries(
      game.messages
        .filter((m) => /surprised/i.test(m.content))
        .map((m) => {
          const card = document.createElement("div");
          card.innerHTML = m.content;
          const modifiers = [...card.querySelectorAll("[data-roll-modifier]")].map((line) =>
            [...line.querySelectorAll("span")].map((span) => span.textContent).join(" "),
          );
          const data = { modifiers, formula: m.rolls[0]?.formula, dice: m.rolls.length, whisper: m.whisper };
          return [m.speaker.alias, { ...data, isSurprised: /Surprised!/.test(m.content) }];
        }),
    ),
  );

test.describe("surprise", () => {
  test("a surprised combatant who wins initiative does not get the first turn", async ({ page }) => {
    await createCombat(page, [
      { name: "Hero", disposition: FRIENDLY, avoid: ALWAYS_SURPRISED, initiative: 50 },
      { name: "Orc", disposition: HOSTILE, avoid: NEVER_SURPRISED },
    ]);
    await rollSurpriseAndStart(page, await openMatrix(page));

    expect(await page.evaluate(() => game.combat.turns.map((t) => t.name))).toEqual(["Hero", "Orc"]);
    expect(await currentName(page)).toBe("Orc");
  });

  test("nobody has a turn in round 1 when everyone is surprised", async ({ page }) => {
    await createCombat(page, [
      { name: "Hero", disposition: FRIENDLY, avoid: ALWAYS_SURPRISED, initiative: 50 },
      { name: "Orc", disposition: HOSTILE, avoid: ALWAYS_SURPRISED },
    ]);
    await rollSurpriseAndStart(page, await openMatrix(page));
    expect(await currentName(page)).toBeNull();

    await page.evaluate(() => game.combat.nextTurn());
    await page.waitForFunction(() => game.combat.round === 2);
    await page.waitForFunction(() => game.combat.turns.every((t) => !t.actor.hasEffect("surprised")));

    // Initiative is rolled again each round, and then the winner acts.
    await page.evaluate(() => game.combat.rollAll());
    await expect.poll(() => currentName(page)).toBe("Hero");
  });

  test("the first turn goes to the initiative winner when nobody is surprised", async ({ page }) => {
    await createCombat(page, [
      { name: "Hero", disposition: FRIENDLY, avoid: NEVER_SURPRISED, initiative: 50 },
      { name: "Orc", disposition: HOSTILE, avoid: NEVER_SURPRISED },
    ]);
    await rollSurpriseAndStart(page, await openMatrix(page));
    expect(await currentName(page)).toBe("Hero");
  });

  test("only the smallest Surprise Others penalty of a side applies", async ({ page }) => {
    await createCombat(page, [
      { name: "Barbarian", disposition: FRIENDLY, others: -2 },
      { name: "Fighter", disposition: FRIENDLY, others: -1 },
      { name: "Orc", disposition: HOSTILE, avoid: 7 },
    ]);
    await rollSurpriseAndStart(page, await openMatrix(page));
    const { Orc } = await surpriseMessages(page);
    expect(Orc.formula).toBe("1d6 - 1 + 7");
    expect(Orc.modifiers).toEqual(["Opponents' Surprise Others -1", "Avoid Surprise +7"]);
  });

  test("one roll posts a card with its die for every combatant, all created together", async ({ page }) => {
    await createCombat(page, [
      { name: "Hero", disposition: FRIENDLY, avoid: NEVER_SURPRISED },
      { name: "Orc", disposition: HOSTILE, avoid: ALWAYS_SURPRISED },
      { name: "Goblin", disposition: HOSTILE },
    ]);
    const matrix = await openMatrix(page);
    await page.evaluate(() => {
      const cls = CONFIG.ChatMessage.documentClass;
      const original = cls.createDocuments;
      globalThis.acksCreatedTogether = [];
      cls.createDocuments = function (data, ...args) {
        globalThis.acksCreatedTogether.push(data.length);
        return original.call(this, data, ...args);
      };
      globalThis.acksRestore = () => (cls.createDocuments = original);
    });
    try {
      await rollSurpriseAndStart(page, matrix);
      expect(await page.evaluate(() => globalThis.acksCreatedTogether)).toContain(3);
    } finally {
      await page.evaluate(() => globalThis.acksRestore());
    }
    const cards = await surpriseMessages(page);
    expect(Object.keys(cards).sort()).toEqual(["Goblin", "Hero", "Orc"]);
    expect(Object.values(cards).map(({ dice }) => dice)).toEqual([1, 1, 1]);
    expect(cards.Hero.isSurprised).toBe(false);
    expect(cards.Orc.isSurprised).toBe(true);
  });

  test("a player does not see the card of a hidden combatant", async ({ page, browser }, testInfo) => {
    await createCombat(page, [
      { name: "Hero", disposition: FRIENDLY, avoid: NEVER_SURPRISED },
      { name: "Lurker", disposition: HOSTILE, avoid: ALWAYS_SURPRISED },
    ]);
    await page.evaluate(() => canvas.scene.tokens.getName("Lurker").update({ hidden: true }));
    await rollSurpriseAndStart(page, await openMatrix(page));

    const cards = await surpriseMessages(page);
    expect(cards.Hero.whisper).toEqual([]);
    expect(cards.Lurker.whisper.sort()).toEqual(
      await page.evaluate(() =>
        game.users
          .filter((u) => u.isGM)
          .map((u) => u.id)
          .sort(),
      ),
    );

    const { baseURL, viewport } = testInfo.project.use;
    const context = await browser.newContext({ baseURL, viewport });
    try {
      const player = await context.newPage();
      await joinWorld(player, "Player");
      // Foundry lists a private roll as "privately rolled some dice"; that alone would give the ambush away.
      const lurkerId = await page.evaluate(
        () => game.messages.find((m) => m.speaker.alias === "Lurker" && /surprised/i.test(m.content)).id,
      );
      expect(await player.evaluate((id) => game.messages.get(id).visible, lurkerId)).toBe(false);
      await expect(player.locator(`#chat .chat-log li[data-message-id="${lurkerId}"]`)).toHaveCount(0);
      expect(
        await player.evaluate(() =>
          game.messages.filter((m) => /surprised/i.test(m.content) && m.sound).map((m) => m.speaker.alias),
        ),
      ).toEqual(["Hero"]);
      const shown = await player.evaluate(async () => {
        const messages = game.messages.filter((m) => m.visible && /surprised/i.test(m.content));
        const elements = await Promise.all(messages.map((m) => m.renderHTML()));
        return elements.map((el) => el.textContent).join(" ");
      });
      expect(shown).toContain("Hero");
      expect(shown).toContain("Not surprised");
      expect(shown).not.toContain("Lurker");
      expect(shown).not.toContain("Surprised!");
    } finally {
      await context.close();
    }
  });

  test("surprise can be rolled when the other side has no combatants", async ({ page }) => {
    await createCombat(page, [{ name: "Hero", disposition: FRIENDLY, avoid: NEVER_SURPRISED }]);
    await rollSurpriseAndStart(page, await openMatrix(page));
    expect(Object.keys(await surpriseMessages(page))).toEqual(["Hero"]);
    expect(await currentName(page)).toBe("Hero");
  });

  test("dismissing the individual modifiers dialog keeps the modifiers entered before", async ({ page }) => {
    await createCombat(page, [
      { name: "Hero", disposition: FRIENDLY },
      { name: "Orc", disposition: HOSTILE },
    ]);
    const matrix = await openMatrix(page);
    const modifiers = page.locator("dialog.scrollable-dialog-form");

    await matrix.locator('[data-action="setIndividualModifiers"]').click();
    await modifiers.locator(".form-group", { hasText: "Hero" }).locator("input").fill("20");
    await modifiers.locator('button[data-action="ok"]').click();
    await expect(modifiers).toHaveCount(0);

    await matrix.locator('[data-action="setIndividualModifiers"]').click();
    await modifiers.locator('.window-header [data-action="close"]').click();
    await expect(modifiers).toHaveCount(0);

    await rollSurpriseAndStart(page, matrix);
    expect((await surpriseMessages(page)).Hero.modifiers).toEqual(["Individual Modifier +20"]);
  });

  for (const { how, button } of [
    { how: "cancelling", button: 'button[data-action="no"]' },
    { how: "closing", button: '.window-header [data-action="close"]' },
  ]) {
    test(`${how} the action declaration undoes the start, and combat can begin again`, async ({ page }) => {
      await createCombat(page, [
        { name: "Hero", disposition: FRIENDLY, avoid: NEVER_SURPRISED, initiative: 50 },
        { name: "Orc", disposition: HOSTILE, avoid: ALWAYS_SURPRISED },
      ]);
      await rollSurprise(await openMatrix(page));
      const declaration = dialog(page, "Actions declaration");
      await expect(declaration).toBeVisible();
      expect(await startState(page)).toEqual({ round: 0, initDone: true, surprised: ["Orc"] });

      await declaration.locator(button).click();
      await expect.poll(() => startState(page)).toEqual({ round: 0, initDone: false, surprised: [] });

      await rollSurpriseAndStart(page, await openMatrix(page));
      expect(await startState(page)).toEqual({ round: 1, initDone: true, surprised: ["Orc"] });
      expect(await currentName(page)).toBe("Hero");
    });
  }

  test("cancelling one of two open action declarations leaves the other able to start the combat", async ({ page }) => {
    await createCombat(page, [
      { name: "Hero", disposition: FRIENDLY, avoid: NEVER_SURPRISED, initiative: 50 },
      { name: "Orc", disposition: HOSTILE, avoid: ALWAYS_SURPRISED },
    ]);
    const declarations = dialog(page, "Actions declaration");
    await rollSurprise(await openMatrix(page));
    await expect(declarations).toHaveCount(1);
    await rollSurprise(await openMatrix(page));
    await expect(declarations).toHaveCount(2);

    await declarations.last().locator('button[data-action="no"]').click();
    await expect(declarations).toHaveCount(1);
    await declarations.locator('button[data-action="yes"]').click();
    await page.waitForFunction(() => game.combat.round === 1);
    expect(await startState(page)).toEqual({ round: 1, initDone: true, surprised: ["Orc"] });
    expect(await page.evaluate(() => game.combat.turns.every((t) => t.initiative !== null))).toBe(true);
  });

  test("a new surprise roll replaces the Surprised a combatant already has", async ({ page }) => {
    await createCombat(page, [
      { name: "Hero", disposition: FRIENDLY, avoid: NEVER_SURPRISED, initiative: 50 },
      { name: "Orc", disposition: HOSTILE, avoid: NEVER_SURPRISED },
    ]);
    await setSurprised(page, "Hero");
    await rollSurpriseAndStart(page, await openMatrix(page));
    expect((await startState(page)).surprised).toEqual([]);
    expect(await currentName(page)).toBe("Hero");
  });

  test("a combatant on a side that does not roll keeps the Surprised set by hand", async ({ page }) => {
    await createCombat(page, [
      { name: "Hero", disposition: FRIENDLY, avoid: NEVER_SURPRISED, initiative: 50 },
      { name: "Orc", disposition: HOSTILE, avoid: NEVER_SURPRISED },
    ]);
    await setSurprised(page, "Hero");
    // Adventurers with foreknowledge and line of sight cannot be surprised, so only the monsters roll.
    await rollSurpriseAndStart(page, await openMatrix(page), { adventurers: "forelos" });
    expect(Object.keys(await surpriseMessages(page))).toEqual(["Orc"]);
    expect((await startState(page)).surprised).toEqual(["Hero"]);
    expect(await currentName(page)).toBe("Orc");
  });

  // Monsters roll before adventurers, so a linked actor with a token on each side is surprised on its first roll in
  // one case and on its second in the other.
  for (const { order, hostileMod, friendlyMod } of [
    { order: "first", hostileMod: ALWAYS_SURPRISED, friendlyMod: NEVER_SURPRISED },
    { order: "last", hostileMod: NEVER_SURPRISED, friendlyMod: ALWAYS_SURPRISED },
  ]) {
    test(`a linked actor surprised on only the ${order} of its rolls is Surprised`, async ({ page }) => {
      await createLinkedCombat(page);
      const matrix = await openMatrix(page);
      await matrix.locator('[name="hostileGlobalMod"]').fill(String(hostileMod));
      await matrix.locator('[name="friendlyGlobalMod"]').fill(String(friendlyMod));
      await rollSurpriseAndStart(page, matrix);

      // The cards are created together, so find each by its token's side.
      const results = await page.evaluate(() =>
        Object.fromEntries(
          game.messages
            .filter((m) => /surprised/i.test(m.content))
            .map((m) => [canvas.scene.tokens.get(m.speaker.token).disposition, /Surprised!/.test(m.content)]),
        ),
      );
      expect(results).toEqual({ [HOSTILE]: order === "first", [FRIENDLY]: order === "last" });
      expect((await startState(page)).surprised).toEqual(["Twin", "Twin"]);
    });
  }

  for (const { how, act } of [
    { how: "the next round starts", act: () => game.combat.nextRound() },
    { how: "the combat is deleted", act: () => game.combat.delete() },
  ]) {
    test(`combatants sharing a linked actor lose its conditions without an error when ${how}`, async ({ page }) => {
      const actorId = await createLinkedCombat(page);
      await page.evaluate(async (actorId) => {
        await game.combat.update({ round: 1, turn: 0 });
        for (const status of ["surprised", "delayed", "done"]) {
          await game.actors.get(actorId).toggleStatusEffect(status, { active: true });
        }
      }, actorId);

      await page.evaluate(act);
      await expect.poll(() => page.evaluate((actorId) => game.actors.get(actorId).effects.size, actorId)).toBe(0);
      // The server answers in order: once it has answered this, a second removal has failed if there was one.
      await page.evaluate((actorId) => game.actors.get(actorId).update({ name: "Renamed" }), actorId);
      // The `page` fixture fails the test on an uncaught error.
    });
  }

  test("the sheets explain the sign of both surprise modifiers", async ({ page }) => {
    for (const type of ["character", "monster"]) {
      const sheet = await openActorSheet(page, await createActor(page, { name: type, type }));
      for (const [field, hint] of [
        ["surpriseothers", /opponents' surprise rolls.*Negative/],
        ["avoidsurprise", /own surprise rolls.*Positive/],
      ]) {
        const group = sheet.locator(".form-group", { has: page.locator(`[name="system.surprise.${field}"]`) });
        const tooltips = await group.evaluate((el) =>
          [el, ...el.querySelectorAll("[data-tooltip]")].map((e) => e.dataset.tooltip ?? "").join("\n"),
        );
        expect(tooltips, `${type} ${field}`).toMatch(hint);
      }
    }
  });
});
