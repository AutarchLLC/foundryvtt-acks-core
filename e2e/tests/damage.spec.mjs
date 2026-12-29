/* global ChatMessage, canvas, game, ui */
import { createActor, expect, placeToken, test } from "../support/foundry.mjs";

/**
 * Apply damage through the actor's damage method and return the stored HP.
 * @param {import("@playwright/test").Page} page
 * @param {string} id
 * @param {number} amount  Negative heals
 * @returns {Promise<{value: number, max: number, temp: number}>}
 */
function applyDamage(page, id, amount) {
  return page.evaluate(
    async ({ id, amount }) => {
      const actor = game.actors.get(id);
      await actor.applyDamage(amount);
      const { value, max, temp } = actor._source.system.hp;
      return { value, max, temp };
    },
    { id, amount },
  );
}

/**
 * @param {import("@playwright/test").Page} page
 * @param {object} hp
 * @returns {Promise<string>}
 */
function createWounded(page, hp) {
  return createActor(page, { name: "Wounded Fighter", type: "character", system: { hp } });
}

test.describe("Temporary Hit Points", () => {
  test("a new creature has none", async ({ page }) => {
    const id = await createActor(page, { name: "Fresh Fighter", type: "character" });
    const hp = await page.evaluate((id) => game.actors.get(id)._source.system.hp, id);
    expect(hp).toMatchObject({ value: 4, max: 4, temp: 0 });
  });
});

test.describe("damage", () => {
  test("drains Temporary Hit Points first", async ({ page }) => {
    const id = await createWounded(page, { value: 10, max: 10, temp: 5 });
    expect(await applyDamage(page, id, 3)).toEqual({ value: 10, max: 10, temp: 2 });
  });

  test("carries what Temporary Hit Points cannot take into Hit Points", async ({ page }) => {
    const id = await createWounded(page, { value: 10, max: 10, temp: 5 });
    expect(await applyDamage(page, id, 8)).toEqual({ value: 7, max: 10, temp: 0 });
  });

  test("takes Hit Points below −99 without a limit", async ({ page }) => {
    const id = await createWounded(page, { value: 10, max: 10, temp: 0 });
    expect(await applyDamage(page, id, 150)).toEqual({ value: -140, max: 10, temp: 0 });
  });

  test("healing raises Hit Points up to the maximum and leaves Temporary Hit Points alone", async ({ page }) => {
    const id = await createWounded(page, { value: 2, max: 10, temp: 3 });
    expect(await applyDamage(page, id, -4)).toEqual({ value: 6, max: 10, temp: 3 });
    expect(await applyDamage(page, id, -20)).toEqual({ value: 10, max: 10, temp: 3 });
  });

  test("the attack card's apply damage button drains Temporary Hit Points first", async ({ page }) => {
    const id = await createWounded(page, { value: 10, max: 10, temp: 4 });
    const tokenId = await placeToken(page, id);
    const messageId = await page.evaluate(async (tokenId) => {
      const token = game.scenes.find((s) => s.tokens.has(tokenId)).tokens.get(tokenId);
      const content = `<div class="chat-card"><div class="card-buttons">
        <button type="button" data-action="applyDamage" data-damage="7" data-target-uuid="${token.uuid}">Apply</button>
      </div></div>`;
      return (await ChatMessage.implementation.create({ content })).id;
    }, tokenId);

    await page.evaluate(() => {
      ui.sidebar.expand();
      ui.sidebar.changeTab("chat", "primary");
    });
    await page.locator(`#chat .chat-log li[data-message-id="${messageId}"] button[data-action="applyDamage"]`).click();

    await expect
      .poll(() =>
        page.evaluate((id) => {
          const { value, temp } = game.actors.get(id)._source.system.hp;
          return { value, temp };
        }, id),
      )
      .toEqual({ value: 7, temp: 0 });
  });

  test("the damage button on an attack card stored by 14.0.x damages the controlled token", async ({ page }) => {
    const id = await createWounded(page, { value: 10, max: 10, temp: 0 });
    const tokenId = await placeToken(page, id);
    const messageId = await page.evaluate(async (tokenId) => {
      const content = `<div class="acks chat-card item-card"><div class="acks chat-block">
        <div class="blindable" data-blind="">
          <div class="damage-roll"><div class="dice-roll"><div class="dice-result">
            <div class="dice-formula">1d6 + 1</div><h4 class="dice-total">6</h4>
          </div></div></div>
        </div>
      </div></div>`;
      const message = await ChatMessage.implementation.create({ content });
      ui.sidebar.expand();
      ui.sidebar.changeTab("chat", "primary");
      canvas.tokens.get(tokenId).control();
      return message.id;
    }, tokenId);

    const damageRoll = page.locator(`#chat .chat-log li[data-message-id="${messageId}"] .damage-roll`);
    // The button only shows while the pointer is over the roll.
    await damageRoll.hover();
    await damageRoll.locator("button").click();

    await expect.poll(() => page.evaluate((id) => game.actors.get(id)._source.system.hp.value, id)).toBe(4);
  });
});
