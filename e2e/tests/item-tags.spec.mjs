/* global Actor, game */
import { expect, latestChatMessage, openActorSheetTab, test } from "../support/foundry.mjs";

const SWORD = {
  name: "Bastard Sword",
  type: "weapon",
  system: {
    size: "medium",
    melee: true,
    missile: false,
    range: { short: 10, medium: 20, long: 30 },
    special: { cleave: true, silver: true, thrown: true },
    cleaveLimit: { numeric: 3, addStrMod: true },
    damage: { base: { formula: "1d6" }, alternate: { formula: "1d8" } },
    bonus: { attack: 1, damage: 2 },
    save: "death",
    customTags: ["Heirloom", "<b>Bold</b>"],
  },
};

const SPELL = {
  name: "Fireball",
  type: "spell",
  system: { class: "Magic-User", lvl: 3, range: "240'", duration: "instant", roll: "3d6", save: "blast" },
};

/** Tag icons, as they appear in the expected tags below. */
const DAMAGE = "fa-tint";
const RANGE = "fa-bullseye";
const SAVE = "fa-skull";
const ARMOR = "fa-tshirt";

/** A tag without an icon. */
const plain = (label) => ({ label, icon: null });

const SWORD_SHEET_TAGS = [
  plain("Medium"),
  plain("Melee"),
  { label: "10/20/30", icon: RANGE },
  plain("Cleave 3 + STR mod"),
  plain("Silver"),
  plain("Thrown"),
  { label: "Death", icon: SAVE },
  plain("Heirloom"),
  plain("<b>Bold</b>"),
];

/**
 * Create a character with one item.
 * @param {import("@playwright/test").Page} page
 * @param {object} item - item creation data
 * @returns {Promise<{actorId: string, itemId: string}>}
 */
function createOwner(page, item) {
  return page.evaluate(async (item) => {
    const actor = await Actor.implementation.create({
      name: "Owner",
      type: "character",
      system: { spells: { enabled: true } },
      items: [item],
    });
    return { actorId: actor.id, itemId: actor.items.contents[0].id };
  }, item);
}

/**
 * The tags shown inside an element: their visible text and the class of their icon.
 * @param {import("@playwright/test").Locator} container
 * @returns {Promise<{label: string, icon: ?string}[]>}
 */
function shownTags(container) {
  return container.locator(".tag").evaluateAll((tags) =>
    tags.map((tag) => ({
      label: tag.textContent.trim(),
      icon: [...(tag.querySelector("i")?.classList ?? [])].find((it) => !["fas", "fa-solid"].includes(it)) ?? null,
    })),
  );
}

/**
 * Expand an item's summary on its owner's sheet.
 * @param {import("@playwright/test").Page} page
 * @param {object} item - item creation data
 * @param {string} tabId - the sheet tab that lists the item
 * @returns {Promise<{row: import("@playwright/test").Locator, summary: import("@playwright/test").Locator}>}
 */
async function expandSummary(page, item, tabId) {
  const { actorId, itemId } = await createOwner(page, item);
  const tab = await openActorSheetTab(page, actorId, tabId);
  const row = tab.locator(`.item[data-item-id="${itemId}"]`);
  await row.locator('[data-action="toggleSummary"]').click();
  const summary = row.locator(".item-summary");
  await expect(summary).toHaveClass(/expanded/);
  return { row, summary };
}

/**
 * Open the item sheet of a new character's item.
 * @param {import("@playwright/test").Page} page
 * @param {object} item - item creation data
 * @returns {Promise<import("@playwright/test").Locator>} the sheet's description
 */
async function openItemDescription(page, item) {
  const ids = await createOwner(page, item);
  const elementId = await page.evaluate(async ({ actorId, itemId }) => {
    const { sheet } = game.actors.get(actorId).items.get(itemId);
    await sheet.render({ force: true });
    return sheet.id;
  }, ids);
  const description = page.locator(`[id="${elementId}"] .item-description`);
  await expect(description).toBeVisible();
  return description;
}

test.describe("Item Tags of a weapon", () => {
  test("the summary shows all of them and the inventory row its special properties", async ({ page }) => {
    const { row, summary } = await expandSummary(page, SWORD, "inventory");

    expect(await shownTags(summary)).toEqual([{ label: "1d6 / 1d8", icon: DAMAGE }, ...SWORD_SHEET_TAGS]);
    expect(await shownTags(row.locator(".item__special"))).toEqual([
      plain("Cleave 3 + STR mod"),
      plain("Silver"),
      plain("Thrown"),
    ]);
  });

  test("the item sheet shows all but the damage", async ({ page }) => {
    const description = await openItemDescription(page, SWORD);

    expect(await shownTags(description)).toEqual(SWORD_SHEET_TAGS);
  });

  test("what does not apply to the weapon has no tag", async ({ page }) => {
    const club = {
      name: "Odd Club",
      type: "weapon",
      system: { size: "na", damage: { base: { formula: "" }, alternate: { formula: "1d8" } } },
    };
    const { summary } = await expandSummary(page, club, "inventory");

    expect(await shownTags(summary)).toEqual([plain("Melee")]);
  });

  test("a missile weapon shows its range but not its size", async ({ page }) => {
    const bow = {
      name: "Short Bow",
      type: "weapon",
      system: {
        size: "medium",
        melee: false,
        missile: true,
        range: { short: 50, medium: 100, long: 150 },
        damage: { base: { formula: "1d6" }, alternate: { formula: "1d8" } },
      },
    };
    const { summary } = await expandSummary(page, bow, "inventory");

    expect(await shownTags(summary)).toEqual([
      { label: "1d6", icon: DAMAGE },
      plain("Missile"),
      { label: "50/100/150", icon: RANGE },
    ]);
  });
});

test.describe("Item Tags of a spell", () => {
  test("the summary shows all of them", async ({ page }) => {
    const { summary } = await expandSummary(page, SPELL, "spells");

    expect(await shownTags(summary)).toEqual([
      plain("Magic-User 3"),
      plain("240'"),
      plain("instant"),
      plain("3d6"),
      { label: "Blast", icon: SAVE },
    ]);
  });

  for (const { title, system, footer } of [
    { title: "class with level, range and duration", system: {}, footer: ["Magic-User 3", "240'", "instant"] },
    { title: "no empty values", system: { range: "", duration: "" }, footer: ["Magic-User 3"] },
  ]) {
    test(`the chat card shows ${title}`, async ({ page }) => {
      const ids = await createOwner(page, { ...SPELL, system: { ...SPELL.system, ...system } });
      await page.evaluate(({ actorId, itemId }) => game.actors.get(actorId).items.get(itemId).showChatCard(), ids);

      const card = await latestChatMessage(page);
      await expect(card.locator(".card-footer span")).toHaveText(footer);
    });
  }

  test("the item sheet shows none", async ({ page }) => {
    const description = await openItemDescription(page, SPELL);

    expect(await shownTags(description)).toEqual([]);
  });
});

test.describe("Item Tags of other items", () => {
  for (const { item, tab, tags } of [
    {
      item: { name: "Plate", type: "armor", system: { type: "heavy" } },
      tab: "inventory",
      tags: [{ label: "Heavy", icon: ARMOR }],
    },
    {
      item: {
        name: "Climbing",
        type: "ability",
        system: { requirements: "Thief", roll: "1d20", rollType: "above", rollTarget: 11 },
      },
      tab: "abilities",
      tags: [plain("Thief"), plain("1d20≥11")],
    },
    { item: { name: "Rope", type: "item" }, tab: "inventory", tags: [] },
  ]) {
    test(`the summary of "${item.name}" (${item.type})`, async ({ page }) => {
      const { summary } = await expandSummary(page, item, tab);

      expect(await shownTags(summary)).toEqual(tags);
    });
  }
});
