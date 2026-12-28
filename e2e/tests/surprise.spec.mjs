/* global Combat, canvas, game */
import { createActor, dialog, expect, openActorSheet, placeToken, test } from "../support/foundry.mjs";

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
        initiative: { manual: initiative },
      },
    });
    tokenIds.push(await placeToken(page, actorId, { token: { name, disposition } }));
  }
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

/** Press Begin Combat and return the Surprise Matrix window. */
async function openMatrix(page) {
  await page.evaluate(() => game.combat.startCombat());
  const matrix = page.locator(".surprise-matrix-app");
  await expect(matrix).toBeVisible();
  return matrix;
}

/** Roll surprise for both sides (line of sight, no foreknowledge: no matrix modifier) and start round 1. */
async function rollSurpriseAndStart(page, matrix) {
  await matrix.locator('[data-adventurer-status="los"][data-monster-status="los"]').click();
  await dialog(page, "Actions declaration").locator('button[data-action="yes"]').click();
  await page.waitForFunction(() => game.combat.round === 1);
  // Rolling initiative sets the turn once more, 200 ms after the roll.
  await page.waitForTimeout(600);
}

const currentName = (page) => page.evaluate(() => game.combat.combatant?.name ?? null);

/** Surprise chat messages by speaker name. */
const surpriseMessages = (page) =>
  page.evaluate(() =>
    Object.fromEntries(
      game.messages.filter((m) => /surprised/i.test(m.content)).map((m) => [m.speaker.alias, m.content]),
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
    // surprisePenalty, avoidSurprise, statusMod, globalMod, personalMod
    expect(Orc.replace(/\s/g, "")).toMatch(/1d6(\+-|-)1\+7\+0\+0\+0/);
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
    expect((await surpriseMessages(page)).Hero).toContain("+ 20");
  });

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
