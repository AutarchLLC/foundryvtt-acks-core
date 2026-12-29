/* global Item, foundry, game */
import { createActor, expect, openActorSheet, openActorSheetTab, test } from "../support/foundry.mjs";
import { migrateWorldFrom, readStored, reloadWorld, storeRaw } from "../support/stored-data.mjs";

/**
 * Money creation data.
 * @param {string} name
 * @param {number} coppervalue
 * @param {number} [quantity]      Carried coins
 * @param {number} [quantitybank]  Banked coins
 */
function money(name, coppervalue, quantity = 0, quantitybank = 0) {
  return { name, type: "money", system: { coppervalue, quantity, quantitybank } };
}

/**
 * Create a world item and return its uuid.
 * @param {import("@playwright/test").Page} page
 * @param {object} data
 */
function createItem(page, data) {
  return page.evaluate(async (data) => (await Item.implementation.create(data)).uuid, data);
}

/**
 * Add Money to an actor by calling the actor, without a sheet.
 * @param {import("@playwright/test").Page} page
 * @param {string} actorId
 * @param {string} uuid        The Money item
 * @param {number} [quantity]  Coins to add
 */
function addMoney(page, actorId, uuid, quantity) {
  return page.evaluate(
    async ({ actorId, uuid, quantity }) => {
      await game.actors.get(actorId).addMoney(await foundry.utils.fromUuid(uuid), quantity);
    },
    { actorId, uuid, quantity },
  );
}

/**
 * An actor's Money entries as [name, value in cp, Carried, Banked], in the order they were added.
 * @param {import("@playwright/test").Page} page
 * @param {string} actorId
 */
function coinsOf(page, actorId) {
  return page.evaluate(
    (id) =>
      game.actors
        .get(id)
        .items.filter((i) => i.type === "money")
        .map((i) => [i.name, i.system.coppervalue, i.system.quantity, i.system.quantitybank]),
    actorId,
  );
}

test.describe("adding Money to an actor", () => {
  test("a world stack merges into a new character's Gold, again and again", async ({ page }) => {
    const actorId = await createActor(page, { name: "Heir", type: "character" });
    const uuid = await createItem(page, money("Gold", 100, 500));
    const gold = async () => (await coinsOf(page, actorId)).filter(([name]) => name === "Gold");

    await addMoney(page, actorId, uuid);
    expect(await gold()).toEqual([["Gold", 100, 500, 0]]);

    await addMoney(page, actorId, uuid);
    expect(await gold()).toEqual([["Gold", 100, 1000, 0]]);
  });

  test("the compendium's Gold, which holds no coins, adds one coin", async ({ page }) => {
    const actorId = await createActor(page, { name: "Finder", type: "monster" });
    const uuid = "Compendium.acks.acks-all-equipment.Item.beKTpRhOWwhp65bv";

    await addMoney(page, actorId, uuid);
    expect(await coinsOf(page, actorId)).toEqual([["Gold", 100, 1, 0]]);

    await addMoney(page, actorId, uuid);
    expect(await coinsOf(page, actorId)).toEqual([["Gold", 100, 2, 0]]);
  });

  test("another actor's Carried coins are copied, its Banked coins are not", async ({ page }) => {
    const sourceId = await createActor(page, { name: "Giver", type: "monster", items: [money("Gold", 100, 100, 40)] });
    const uuid = await page.evaluate((id) => game.actors.get(id).items.getName("Gold").uuid, sourceId);
    const emptyId = await createActor(page, { name: "Empty", type: "monster" });
    const richId = await createActor(page, { name: "Rich", type: "monster", items: [money("Gold", 100, 5, 7)] });

    await addMoney(page, emptyId, uuid);
    await addMoney(page, richId, uuid);

    expect(await coinsOf(page, emptyId)).toEqual([["Gold", 100, 100, 0]]);
    expect(await coinsOf(page, richId)).toEqual([["Gold", 100, 105, 7]]);
    expect(await coinsOf(page, sourceId)).toEqual([["Gold", 100, 100, 40]]);
  });

  test("coins are the same kind when both their name, ignoring case, and their value match", async ({ page }) => {
    const actorId = await createActor(page, { name: "Banker", type: "monster", items: [money("Gold", 100, 1)] });

    for (const data of [money("gold", 100, 10), money("Gold", 50, 20), money("Temple Crown", 100, 30)]) {
      await addMoney(page, actorId, await createItem(page, data));
    }

    expect(await coinsOf(page, actorId)).toEqual([
      ["Gold", 100, 11, 0],
      ["Gold", 50, 20, 0],
      ["Temple Crown", 100, 30, 0],
    ]);
  });

  test("with duplicate entries, the first one gets the coins", async ({ page }) => {
    const actorId = await createActor(page, {
      name: "Untidy",
      type: "monster",
      items: [money("Gold", 100, 1), money("Gold", 100, 2)],
    });

    await addMoney(page, actorId, await createItem(page, money("Gold", 100, 10)));

    expect(await coinsOf(page, actorId)).toEqual([
      ["Gold", 100, 11, 0],
      ["Gold", 100, 2, 0],
    ]);
  });

  test("a given number of coins is added instead of what the item holds", async ({ page }) => {
    const actorId = await createActor(page, { name: "Counter", type: "monster" });

    await addMoney(page, actorId, await createItem(page, money("Gold", 100, 500, 40)), 25);

    expect(await coinsOf(page, actorId)).toEqual([["Gold", 100, 25, 0]]);
  });

  test("an item that shares a kept id with another kind of coin gets its own entry", async ({ page }) => {
    const actorId = await createActor(page, { name: "Clipper", type: "monster" });
    const uuid = await createItem(page, money("Gold", 100, 10));
    await addMoney(page, actorId, uuid);
    // the actor's copy keeps the world item's id, but is no longer the same coin
    await page.evaluate(
      (id) => game.actors.get(id).items.getName("Gold").update({ "system.coppervalue": 50 }),
      actorId,
    );

    await addMoney(page, actorId, uuid);

    expect(await coinsOf(page, actorId)).toEqual([
      ["Gold", 50, 10, 0],
      ["Gold", 100, 10, 0],
    ]);
  });
});

/**
 * Create a world Bundle and return its uuid.
 * @param {import("@playwright/test").Page} page
 * @param {[string, number][]} entries  Each entry's item uuid and Quantity
 */
function createBundle(page, entries) {
  return page.evaluate(async (entries) => {
    const itemList = [];
    for (const [uuid, quantity] of entries) {
      const { id, name, img, type, inCompendium } = await foundry.utils.fromUuid(uuid);
      itemList.push({ id, uuid, quantity, name, img, type, inCompendium });
    }
    return (await Item.implementation.create({ name: "Kit", type: "bundle", system: { itemList } })).uuid;
  }, entries);
}

/**
 * Add a Bundle to an actor by calling the actor, without a sheet.
 * @param {import("@playwright/test").Page} page
 * @param {string} actorId
 * @param {string} uuid  The Bundle
 */
function addBundle(page, actorId, uuid) {
  return page.evaluate(
    async ({ actorId, uuid }) => {
      await game.actors.get(actorId).addBundle(await foundry.utils.fromUuid(uuid));
    },
    { actorId, uuid },
  );
}

test.describe("adding a Bundle to an actor", () => {
  test("a Money entry adds exactly its Quantity, whatever the source item holds", async ({ page }) => {
    const actorId = await createActor(page, { name: "Kitted", type: "monster", items: [money("gold", 100, 5)] });
    const gold = await createItem(page, money("Gold", 100, 500, 40));
    const silver = await createItem(page, money("Silver", 10, 300));

    await addBundle(
      page,
      actorId,
      await createBundle(page, [
        [gold, 25],
        [silver, 3],
      ]),
    );

    expect(await coinsOf(page, actorId)).toEqual([
      ["gold", 100, 30, 0],
      ["Silver", 10, 3, 0],
    ]);
  });

  test("other entries become new items, and only Physical Items get the entry's Quantity", async ({ page }) => {
    const actorId = await createActor(page, {
      name: "Explorer",
      type: "character",
      items: [{ name: "Torch", type: "item", system: { quantity: 2 } }],
    });
    const torch = await createItem(page, { name: "Torch", type: "item" });
    const spell = await createItem(page, { name: "Light", type: "spell" });

    await addBundle(
      page,
      actorId,
      await createBundle(page, [
        [torch, 6],
        [spell, 4],
      ]),
    );

    const items = await page.evaluate(
      (id) => game.actors.get(id).items.map((i) => [i.name, i.toObject().system.quantity ?? null]),
      actorId,
    );
    expect(items).toEqual([
      ["Torch", 2],
      ["Torch", 6],
      ["Light", null],
    ]);
  });

  test("entries whose item is gone are skipped with one warning naming them all", async ({ page }) => {
    const actorId = await createActor(page, { name: "Shorted", type: "monster" });
    const lost = await createItem(page, { name: "Lost Lamp", type: "item" });
    const rope = await createItem(page, { name: "Rope", type: "item" });
    const gone = await createItem(page, money("Gone Coin", 5));
    const gold = await createItem(page, money("Gold", 100));
    const bundle = await createBundle(page, [
      [lost, 1],
      [rope, 2],
      [gone, 3],
      [gold, 4],
    ]);
    await page.evaluate(
      async (uuids) => {
        for (const uuid of uuids) await (await foundry.utils.fromUuid(uuid)).delete();
      },
      [lost, gone],
    );

    await addBundle(page, actorId, bundle);

    const items = await page.evaluate(
      (id) => game.actors.get(id).items.map((i) => [i.name, i.system.quantity]),
      actorId,
    );
    expect(items).toEqual([
      ["Rope", 2],
      ["Gold", 4],
    ]);
    const warnings = page.locator("#notifications .notification.warning");
    await expect(warnings).toHaveCount(1);
    await expect(warnings).toContainText("Lost Lamp, Gone Coin");
  });
});

for (const type of ["character", "monster"]) {
  test.describe(`dropping on a ${type} sheet`, () => {
    /**
     * Drop an item on the actor's open sheet, as dragging it from the sidebar or another sheet does.
     * @param {import("@playwright/test").Page} page
     * @param {string} actorId
     * @param {string} uuid
     */
    async function drop(page, actorId, uuid) {
      const sheet = await openActorSheet(page, actorId);
      await sheet.locator(".window-content").evaluate((element, uuid) => {
        const dataTransfer = new DataTransfer();
        dataTransfer.setData("text/plain", JSON.stringify({ type: "Item", uuid }));
        element.firstElementChild.dispatchEvent(new DragEvent("drop", { dataTransfer, bubbles: true }));
      }, uuid);
    }

    /** Create an actor of this type that holds 10 Carried and 3 Banked Gold and nothing else. */
    function createOwner(page) {
      return createActor(page, { name: "Owner", type, items: [money("Gold", 100, 10, 3)] });
    }

    test("Money adds its coins and a Bundle its contents", async ({ page }) => {
      const actorId = await createOwner(page);
      const gold = await createItem(page, money("Gold", 100, 500));

      await drop(page, actorId, gold);
      await expect.poll(() => coinsOf(page, actorId)).toEqual([["Gold", 100, 510, 3]]);

      await drop(page, actorId, await createBundle(page, [[gold, 25]]));
      await expect.poll(() => coinsOf(page, actorId)).toEqual([["Gold", 100, 535, 3]]);
    });

    test("Money dropped on its own actor's sheet changes nothing", async ({ page }) => {
      const actorId = await createOwner(page);
      const own = await page.evaluate((id) => game.actors.get(id).items.getName("Gold").uuid, actorId);
      const silver = await createItem(page, money("Silver", 10, 1));

      await drop(page, actorId, own);
      // a second drop that does add something shows the first one is done
      await drop(page, actorId, silver);

      await expect.poll(async () => (await coinsOf(page, actorId)).length).toBe(2);
      expect(await coinsOf(page, actorId)).toEqual([
        ["Gold", 100, 10, 3],
        ["Silver", 10, 1, 0],
      ]);
    });
  });
}

test.describe("Money totals", () => {
  const items = [money("Gold", 100, 2000, 50), money("Silver", 10, 5, 100)];

  test("each entry's value and the actor's totals follow the coins, without a sheet", async ({ page }) => {
    const actorId = await createActor(page, { name: "Treasurer", type: "monster", items });

    const totals = await page.evaluate(async (id) => {
      const actor = game.actors.get(id);
      const read = () => ({
        entries: actor.items.map((i) => i.system.totalvalue),
        carried: actor.getCarriedMoneyValue(),
        total: actor.getTotalMoneyValue(),
      });
      const before = read();
      await actor.items.getName("Gold").update({ "system.quantity": 1000 });
      return { before, after: read() };
    }, actorId);

    expect(totals.before).toEqual({ entries: [2050, 10.5], carried: 2000.5, total: 2060.5 });
    expect(totals.after).toEqual({ entries: [1050, 10.5], carried: 1000.5, total: 1060.5 });
    const stored = await readStored(page, "Actor", actorId);
    for (const item of stored.items) expect(item.system).not.toHaveProperty("totalvalue");
  });

  test("the Inventory tab shows the Carried and total values, the Hirelings tab the Carried one", async ({ page }) => {
    // copies of creation data with items keep them as they are: no starting coins are added
    const actorId = await createActor(page, { name: "Employer", type: "character", items });

    const inventory = await openActorSheetTab(page, actorId, "inventory");
    const header = inventory.locator('[data-section="coins"] .list-header');
    await expect(header).toContainText("Carried: 2000.5 gp (2 stones)");
    await expect(header).toContainText("Total: 2060.5 gp");
    await expect(inventory.locator("li[data-item-id]", { hasText: "Gold" }).locator(".money__value")).toHaveText(
      "2050",
    );

    const hirelings = await openActorSheetTab(page, actorId, "hirelings");
    await expect(hirelings).toContainText("Available Money: 2000.5 gp");
  });
});

test.describe("stat generator gold", () => {
  /**
   * Roll gold in the stat generator, save, and return the amount.
   * @param {import("@playwright/test").Page} page
   * @param {string} actorId
   */
  async function rollGold(page, actorId) {
    await page.evaluate(async (id) => {
      const { default: Generator } = await import("/systems/acks/module/apps/character-stat-generator.mjs");
      await new Generator({ actor: game.actors.get(id) }).render({ force: true });
    }, actorId);
    const app = page.locator(".stat-gen-app");
    await app.locator('[data-action="rollGold"]').click();
    const input = app.locator('input[name="scores.gold"]');
    await expect(input).not.toHaveValue("");
    const amount = Number(await input.inputValue());
    await app.locator('button[type="submit"]').click();
    await expect(app).toHaveCount(0);
    return amount;
  }

  test("rolled gold is added to the Gold entry", async ({ page }) => {
    const actorId = await createActor(page, {
      name: "Novice",
      type: "character",
      // an item that only shares the name is not Money
      items: [{ name: "Gold", type: "item" }, money("Gold", 100, 7, 2)],
    });

    const amount = await rollGold(page, actorId);

    expect(amount).toBeGreaterThan(0);
    await expect.poll(() => coinsOf(page, actorId)).toEqual([["Gold", 100, 7 + amount, 2]]);
  });

  test("without a Gold entry, a warning names the amount and the character", async ({ page }) => {
    const actorId = await createActor(page, { name: "Pauper", type: "character", items: [money("Silver", 10, 1)] });

    const amount = await rollGold(page, actorId);

    const warning = page.locator("#notifications .notification.warning");
    await expect(warning).toContainText("Pauper");
    await expect(warning).toContainText(`${amount} gp`);
    expect(await coinsOf(page, actorId)).toEqual([["Silver", 10, 1, 0]]);
  });
});

test.describe("Money migration", () => {
  test("the stored total value and unit weight are deleted", async ({ page }) => {
    const legacy = (id) => ({
      _id: id,
      name: "Gold",
      type: "money",
      system: { _schemaVersion: 22, coppervalue: 100, quantity: 12, quantitybank: 3, unitweight: 1, totalvalue: 999 },
    });
    await storeRaw(page, "Item", [legacy("worldMoney000001")]);
    await storeRaw(page, "Actor", [
      {
        _id: "moneyActor000001",
        name: "Saver",
        type: "character",
        system: { _schemaVersion: 22 },
        items: [legacy("ownedMoney000001")],
      },
    ]);
    expect((await readStored(page, "Item", "worldMoney000001")).system).toMatchObject({
      unitweight: 1,
      totalvalue: 999,
    });

    await migrateWorldFrom(page, 22);
    await reloadWorld(page);

    const world = await readStored(page, "Item", "worldMoney000001");
    const [owned] = (await readStored(page, "Actor", "moneyActor000001")).items;
    for (const { system } of [world, owned]) {
      expect(system).toMatchObject({ coppervalue: 100, quantity: 12, quantitybank: 3 });
      expect(system).not.toHaveProperty("unitweight");
      expect(system).not.toHaveProperty("totalvalue");
    }
    const loaded = await page.evaluate(() => [
      game.items.get("worldMoney000001").system.totalvalue,
      game.actors.get("moneyActor000001").items.contents[0].system.totalvalue,
    ]);
    expect(loaded).toEqual([15, 15]);
  });
});
