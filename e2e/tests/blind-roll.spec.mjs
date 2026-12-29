/* global game, ui */
import { createActor, expect, joinWorld, test } from "../support/foundry.mjs";

/** Fixture user with the Player role (e2e/fixtures/world/users/player.json). */
const PLAYER_USER = "Player";
const PLAYER_ID = "e2ePlayer0000000";
const OWNER = 3;

/** Locator for the content of a chat message in the sidebar chat log. */
function messageContent(page, messageId) {
  return page.locator(`#chat .chat-log li[data-message-id="${messageId}"] .message-content`);
}

function showChat(page) {
  return page.evaluate(() => {
    ui.sidebar.expand();
    ui.sidebar.changeTab("chat", "primary");
  });
}

test("a player who makes a blind proficiency roll does not see its result, the Judge does", async ({
  page,
  browser,
}, testInfo) => {
  const actorId = await createActor(page, {
    name: "Aria",
    type: "character",
    ownership: { default: 0, [PLAYER_ID]: OWNER },
    items: [
      {
        name: "Listening",
        type: "ability",
        system: { roll: "1d1 + 41", rollType: "above", rollTarget: 18, blindroll: true },
      },
    ],
  });

  const { baseURL, viewport } = testInfo.project.use;
  const context = await browser.newContext({ baseURL, viewport });
  try {
    const player = await context.newPage();
    await joinWorld(player, PLAYER_USER);
    await showChat(player);
    await showChat(page);

    await player.evaluate((id) => game.actors.get(id).items.getName("Listening").rollFormula(), actorId);
    await expect.poll(() => page.evaluate(() => game.messages.size)).toBe(1);
    const messageId = await page.evaluate(() => game.messages.contents[0].id);

    await expect(messageContent(page, messageId)).toContainText("42");
    await expect(messageContent(page, messageId)).toContainText("Success");

    const playerContent = messageContent(player, messageId);
    await expect(playerContent).toHaveCount(1);
    await expect(playerContent).not.toContainText("42");
    await expect(playerContent).not.toContainText("Success");
  } finally {
    await context.close();
  }
});
