/* global Combat, canvas, game, ui */
import { createActor, expect, placeToken, test } from "../support/foundry.mjs";

/** World settings the tests change, restored after each one. */
let savedSettings;

test.beforeEach(async ({ page }) => {
  savedSettings = await page.evaluate(async () => {
    const tracker = game.settings.get("core", "combatTrackerConfig");
    const persistence = game.settings.get("acks", "initiativePersistence");
    await game.settings.set("core", "combatTrackerConfig", { ...tracker, skipDefeated: true });
    await game.settings.set("acks", "initiativePersistence", "keep");
    return { tracker, persistence };
  });
});

test.afterEach(async ({ page }) => {
  await page.evaluate(async ({ tracker, persistence }) => {
    await game.settings.set("core", "combatTrackerConfig", tracker);
    await game.settings.set("acks", "initiativePersistence", persistence);
  }, savedSettings);
});

/** Start a combat of A, B and C, in that initiative order, at the given round and turn. */
async function startCombat(page, { round, turn }) {
  const tokenIds = [];
  for (const [index, name] of ["A", "B", "C"].entries()) {
    // The Initiative Modifiers keep the order when initiative is rolled again.
    const system = { initiative: { manual: 60 - 20 * index } };
    const actorId = await createActor(page, { name, type: "character", system });
    tokenIds.push(await placeToken(page, actorId, { token: { name, disposition: 1 } }));
  }
  await page.evaluate(
    async ({ tokenIds, round, turn }) => {
      const combat = await Combat.implementation.create({ scene: canvas.scene.id, active: true });
      const combatants = tokenIds.map((tokenId, index) => ({
        tokenId,
        sceneId: canvas.scene.id,
        actorId: canvas.scene.tokens.get(tokenId).actorId,
        initiative: 60 - 20 * index,
      }));
      await combat.createEmbeddedDocuments("Combatant", combatants);
      await combat.setFlag("acks", "initDone", true);
      await combat.update({ round, turn });
    },
    { tokenIds, round, turn },
  );
}

/** Go to the next round; return whose turn it is and the warnings shown meanwhile. */
function nextRound(page) {
  return page.evaluate(async () => {
    const warnings = [];
    const { warn } = ui.notifications;
    ui.notifications.warn = (message) => warnings.push(message);
    try {
      await game.combat.nextRound();
    } finally {
      ui.notifications.warn = warn;
    }
    return { round: game.combat.round, current: game.combat.combatant?.name ?? null, warnings };
  });
}

test.describe("the first turn of a round, skipping defeated combatants", () => {
  test("a combatant surprised in round 1 can open round 2", async ({ page }) => {
    await startCombat(page, { round: 1, turn: 1 });
    await page.evaluate(() => game.combat.turns[0].actor.toggleStatusEffect("surprised", { active: true }));
    expect(await nextRound(page)).toEqual({ round: 2, current: "A", warnings: [] });
  });

  test("a later round opens without a warning", async ({ page }) => {
    await startCombat(page, { round: 2, turn: 2 });
    expect(await nextRound(page)).toEqual({ round: 3, current: "A", warnings: [] });
  });

  test("a later round passes over a defeated combatant, also after rolling initiative", async ({ page }) => {
    await startCombat(page, { round: 2, turn: 2 });
    await page.evaluate(() => game.combat.turns[0].update({ defeated: true }));
    expect(await nextRound(page)).toEqual({ round: 3, current: "B", warnings: [] });

    await page.evaluate(() => game.combat.rollInitiative(game.combat.combatants.map((c) => c.id)));
    // Rolling initiative sets the turn 200 ms after the roll.
    await page.waitForTimeout(600);
    expect(await page.evaluate(() => [game.combat.turns[0].name, game.combat.combatant.name])).toEqual(["A", "B"]);
  });

  test("it warns when everyone is defeated", async ({ page }) => {
    await startCombat(page, { round: 2, turn: 2 });
    await page.evaluate(() =>
      game.combat.updateEmbeddedDocuments(
        "Combatant",
        game.combat.combatants.map((c) => ({ _id: c.id, defeated: true })),
      ),
    );
    expect((await nextRound(page)).warnings).toEqual(["COMBAT.NoneRemaining"]);
  });
});
