/* global User, foundry, game */
import { dialog, expect, joinWorld, test } from "../support/foundry.mjs";
import { storeRaw } from "../support/stored-data.mjs";

const SETTING_KEY = "acks.welcomeMessageVersion";
/** Fixture user with the Player role (e2e/fixtures/world/users/player.json). */
const PLAYER = { _id: "e2ePlayer0000000", name: "Player" };
/** A second GM, created by the tests that need one: a person may be logged in as the fixture Gamemaster. */
const SECOND_GM = { _id: "e2eSecondGm00000", name: "Second GM", role: 4 };
const OLDER_VERSION = "1.0.0";
/** Time for a dialog or a refused write to show up when none is expected. */
const SETTLE_MS = 1500;

/** Every stored value of the setting, for all users and the world. */
function storedVersions(page) {
  return page.evaluate(async (key) => {
    const response = await foundry.helpers.SocketInterface.dispatch("modifyDocument", {
      type: "Setting",
      action: "get",
      operation: { query: { key } },
    });
    return response.result;
  }, SETTING_KEY);
}

/** Replace every stored value of the setting with the given documents. */
async function replaceStoredVersions(page, documents) {
  const ids = (await storedVersions(page)).map((setting) => setting._id);
  await page.evaluate(
    (ids) =>
      foundry.helpers.SocketInterface.dispatch("modifyDocument", {
        type: "Setting",
        action: "delete",
        operation: { ids },
      }),
    ids,
  );
  await storeRaw(page, "Setting", documents);
}

/**
 * Stored documents where the Player was last welcomed on `version`, or never when it is null.
 * @param {object[]} documents
 * @param {string|null} version
 */
function withPlayerVersion(documents, version) {
  return documents.flatMap((setting) => {
    if (setting.user !== PLAYER._id) return [setting];
    return version === null ? [] : [{ ...setting, value: JSON.stringify(version) }];
  });
}

/**
 * Load the world as a user in a new browser context, and check whether the welcome dialog opens.
 * Fails on any uncaught exception or logged permission error.
 * @param {import("@playwright/test").Browser} browser
 * @param {string} userName
 * @param {boolean} welcomed  Whether the dialog is expected
 */
async function expectWelcomeOnLoad(browser, userName, welcomed) {
  const context = await browser.newContext(contextOptions);
  try {
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(String(error)));
    page.on("console", (message) => {
      if (message.type() === "error" && message.text().includes("permission")) errors.push(message.text());
    });
    // The `ready` hook loads the rule tables right after it decides whether to show the dialog.
    const readyHookDone = page.waitForResponse(/internal_tables\.json/, { timeout: 60_000 });
    await Promise.all([readyHookDone, joinWorld(page, userName)]);
    const welcome = dialog(page, "Welcome!");
    if (welcomed) await expect(welcome).toBeVisible();
    await page.waitForTimeout(SETTLE_MS);
    await expect(welcome).toHaveCount(welcomed ? 1 : 0);
    expect(errors, `errors logged for ${userName}`).toEqual([]);
  } finally {
    await context.close();
  }
}

let fixtureVersions;
let contextOptions;

test.beforeEach(async ({ page }, testInfo) => {
  const { baseURL, viewport } = testInfo.project.use;
  contextOptions = { baseURL, viewport };
  fixtureVersions = await storedVersions(page);
});

test.afterEach(async ({ page }) => {
  await page.evaluate((id) => game.users.get(id)?.delete(), SECOND_GM._id);
  await replaceStoredVersions(page, fixtureVersions);
});

for (const [state, version] of [
  ["no stored version", null],
  ["an older stored version", OLDER_VERSION],
]) {
  test(`a Player with ${state} sees the welcome dialog on the first load only`, async ({ page, browser }) => {
    await replaceStoredVersions(page, withPlayerVersion(fixtureVersions, version));

    await expectWelcomeOnLoad(browser, PLAYER.name, true);
    await expectWelcomeOnLoad(browser, PLAYER.name, false);
  });
}

for (const [first, second] of [
  [SECOND_GM, PLAYER],
  [PLAYER, SECOND_GM],
]) {
  test(`${first.name} loading the world first does not stop ${second.name} from being welcomed`, async ({
    page,
    browser,
  }) => {
    await page.evaluate((data) => User.implementation.create(data, { keepId: true }), SECOND_GM);
    await replaceStoredVersions(page, withPlayerVersion(fixtureVersions, OLDER_VERSION));

    await expectWelcomeOnLoad(browser, first.name, true);
    await expectWelcomeOnLoad(browser, second.name, true);
  });
}

test("a world-level version left by an earlier system version does not stop the welcome dialog", async ({
  page,
  browser,
}) => {
  const leftover = { _id: "e2eWelcomeWorld0", key: SETTING_KEY, value: JSON.stringify("9999.0.0"), user: null };
  await replaceStoredVersions(page, [...withPlayerVersion(fixtureVersions, null), leftover]);

  await expectWelcomeOnLoad(browser, PLAYER.name, true);
});
