/* global Actor, foundry, game */
import { createActor, dialog, enter, expect, openActorSheet, openActorSheetTab, test } from "../support/foundry.mjs";
import { migrateWorldFrom, readStored, reloadWorld, storeRaw } from "../support/stored-data.mjs";

/** The schema version before wages became numbers. */
const OLD_VERSION = 16;

/**
 * Create an Employer with the given coins and Hirelings.
 * @param {import("@playwright/test").Page} page
 * @param {object} options
 * @param {{name: string, coppervalue: number, quantity: number}[]} [options.coins]
 * @param {{wage: number, quantity?: number}[]} options.hirelings
 * @returns {Promise<string>} the Employer's id
 */
function createEmployer(page, { coins = [], hirelings }) {
  return page.evaluate(
    async ({ coins, hirelings }) => {
      const prototypeToken = { actorLink: true };
      const employer = await Actor.implementation.create({
        name: "Boss",
        type: "character",
        prototypeToken,
        items: coins.map(({ name, ...system }) => ({ name, type: "money", system })),
      });
      for (const [index, retainer] of hirelings.entries()) {
        const hireling = await Actor.implementation.create({
          name: `Hireling ${index}`,
          type: "character",
          prototypeToken,
          system: { retainer: { enabled: true, ...retainer } },
        });
        await employer.addHenchman(hireling.id);
      }
      return employer.id;
    },
    { coins, hirelings },
  );
}

const totalWages = (page, id) => page.evaluate((id) => game.actors.get(id).getTotalWages(), id);

/** The number of Carried coins of each kind, by name. */
const readCoins = (page, id) =>
  page.evaluate(
    (id) =>
      Object.fromEntries(
        game.actors
          .get(id)
          .items.filter((i) => i.type === "money")
          .map((i) => [i.name, i.system.quantity]),
      ),
    id,
  );

const chatContents = (page) => page.evaluate(() => game.messages.map((message) => message.content));

/** Click Pay Wages on the Employer's sheet. */
async function payWages(page, id) {
  const tab = await openActorSheetTab(page, id, "hirelings");
  await tab.locator('button[data-action="payWages"]').click();
}

test.describe("wage on the sheet", () => {
  for (const type of ["character", "monster"]) {
    test(`the ${type} sheet accepts only numbers of 0 or more, fractions included`, async ({ page }) => {
      const id = await createActor(page, { name: `Paid ${type}`, type, system: { retainer: { enabled: true } } });
      const storedWage = () => page.evaluate((id) => game.actors.get(id).toObject().system.retainer.wage, id);
      expect(await storedWage()).toBe(0);

      const sheet = await openActorSheet(page, id);
      const input = sheet.locator('input[name="system.retainer.wage"]');
      await expect(input).toHaveAttribute("type", "number");
      await expect(input).toHaveAttribute("min", "0");
      await expect(input).toHaveAttribute("step", "any");
      await expect(input).toHaveValue("0");

      await enter(page, id, input, "12.5");
      expect(await storedWage()).toBe(12.5);

      // a negative or emptied wage is stored as 0
      for (const value of ["-3", ""]) {
        await enter(page, id, input, "7");
        await input.fill(value);
        await input.press("Tab");
        await expect.poll(storedWage).toBe(0);
      }
    });
  }

  test("an update that sets the wage as text stores a number", async ({ page }) => {
    const id = await createActor(page, { name: "Macro Target", type: "character" });
    const wages = await page.evaluate(async (id) => {
      const actor = game.actors.get(id);
      const wages = [];
      for (const wage of ["1,000 gp", "2d6", 5]) {
        await actor.update({ "system.retainer.wage": wage });
        wages.push(actor.toObject().system.retainer.wage);
      }
      await actor.update({ "system.retainer.quantity": 3 });
      wages.push(actor.toObject().system.retainer.wage);
      return wages;
    }, id);
    expect(wages).toEqual([1000, 0, 5, 5]);
  });
});

test.describe("total wages and paying them", () => {
  test("the total is wage × quantity over all Hirelings, without floating-point leftovers", async ({ page }) => {
    const id = await createEmployer(page, {
      hirelings: [{ wage: 0.1, quantity: 3 }, { wage: 12.5, quantity: 2 }, { wage: 0 }],
    });
    expect(await totalWages(page, id)).toBe(25.3);

    const tab = await openActorSheetTab(page, id, "hirelings");
    await expect(tab.locator(".wages-panel")).toContainText("Total Wages: 25.3 gp");
  });

  const coins = [
    { name: "Gold", coppervalue: 100, quantity: 20 },
    { name: "Silver", coppervalue: 10, quantity: 5 },
  ];

  test("a whole wage takes that many gold pieces", async ({ page }) => {
    const id = await createEmployer(page, { coins: coins.slice(0, 1), hirelings: [{ wage: 6, quantity: 2 }] });
    await payWages(page, id);
    await expect.poll(() => readCoins(page, id)).toEqual({ Gold: 8 });
    await expect.poll(() => chatContents(page)).toEqual(["Boss paid 12 gp in wages"]);
  });

  test("a fractional wage takes the matching smaller coins", async ({ page }) => {
    const id = await createEmployer(page, { coins, hirelings: [{ wage: 12.5 }] });
    await payWages(page, id);
    await expect.poll(() => readCoins(page, id)).toEqual({ Gold: 8, Silver: 0 });
    await expect.poll(() => chatContents(page)).toEqual(["Boss paid 12.5 gp in wages"]);
  });

  test("wages that do not add up exactly in floating point can be paid with exactly enough coins", async ({ page }) => {
    // 0.1 * 3 is 0.30000000000000004, more than the 0.3 gp carried
    const id = await createEmployer(page, {
      coins: [{ name: "Silver", coppervalue: 10, quantity: 3 }],
      hirelings: [{ wage: 0.1, quantity: 3 }],
    });
    await payWages(page, id);
    await expect.poll(() => readCoins(page, id)).toEqual({ Silver: 0 });
    await expect.poll(() => chatContents(page)).toEqual(["Boss paid 0.3 gp in wages"]);
  });

  test("the largest coins go first, so the exact wage is taken", async ({ page }) => {
    const id = await createEmployer(page, {
      coins: [
        { name: "Gold", coppervalue: 100, quantity: 20 },
        { name: "Silver", coppervalue: 10, quantity: 7 },
      ],
      hirelings: [{ wage: 12.5 }],
    });
    await payWages(page, id);
    await expect.poll(() => readCoins(page, id)).toEqual({ Gold: 8, Silver: 2 });
    await expect.poll(() => chatContents(page)).toEqual(["Boss paid 12.5 gp in wages"]);
  });

  test("an exact payment is found even when it has to leave a larger coin unused", async ({ page }) => {
    const id = await createEmployer(page, {
      coins: [
        { name: "Crown", coppervalue: 70, quantity: 1 },
        { name: "Mark", coppervalue: 60, quantity: 2 },
      ],
      hirelings: [{ wage: 1.2 }],
    });
    await payWages(page, id);
    await expect.poll(() => readCoins(page, id)).toEqual({ Crown: 1, Mark: 0 });
    await expect.poll(() => chatContents(page)).toEqual(["Boss paid 1.2 gp in wages"]);
  });

  /** Gold to pay with, and an empty Silver entry that change can go to. */
  const goldOnly = [
    { name: "Gold", coppervalue: 100, quantity: 20 },
    { name: "Silver", coppervalue: 10, quantity: 0 },
  ];

  test("breaking a coin is offered when the exact wage can't be made up", async ({ page }) => {
    const id = await createEmployer(page, {
      coins: goldOnly,
      hirelings: [{ wage: 12.5 }],
    });
    await payWages(page, id);
    const offer = dialog(page, "Pay Wages");
    await expect(offer).toContainText("Boss doesn't have the exact coins to pay 12.5 gp in wages.");
    await expect(offer).toContainText("Break 1 Gold and get 5 Silver back?");
    expect(await readCoins(page, id)).toEqual({ Gold: 20, Silver: 0 });

    await offer.getByRole("button", { name: "Break coins" }).click();
    await expect.poll(() => readCoins(page, id)).toEqual({ Gold: 7, Silver: 5 });
    await expect.poll(() => chatContents(page)).toEqual(["Boss paid 12.5 gp in wages"]);
  });

  const refusals = {
    "Don't pay": (offer) => offer.getByRole("button", { name: "Don't pay" }).click(),
    "closing the dialog": (offer) => offer.locator('[data-action="close"]').click(),
  };
  for (const [name, refuse] of Object.entries(refusals)) {
    test(`${name} takes no coins and posts nothing`, async ({ page }) => {
      const id = await createEmployer(page, {
        coins: goldOnly,
        hirelings: [{ wage: 12.5 }],
      });
      await payWages(page, id);
      const offer = dialog(page, "Pay Wages");
      await refuse(offer);
      await expect(offer).toHaveCount(0);
      expect(await readCoins(page, id)).toEqual({ Gold: 20, Silver: 0 });
      expect(await chatContents(page)).toEqual([]);
    });
  }

  test("custom coins are broken and given as change, and Banked coins stay banked", async ({ page }) => {
    const id = await createEmployer(page, {
      coins: [
        { name: "Temple Crown", coppervalue: 100, quantity: 2, quantitybank: 7 },
        { name: "Temple Token", coppervalue: 25, quantity: 0, quantitybank: 9 },
      ],
      hirelings: [{ wage: 1.5 }],
    });
    await payWages(page, id);
    const offer = dialog(page, "Pay Wages");
    await expect(offer).toContainText("Break 1 Temple Crown and get 2 Temple Token back?");
    await offer.getByRole("button", { name: "Break coins" }).click();
    await expect.poll(() => readCoins(page, id)).toEqual({ "Temple Crown": 0, "Temple Token": 2 });
    const banked = await page.evaluate((id) => game.actors.get(id).items.map((i) => i.system.quantitybank), id);
    expect(banked.sort()).toEqual([7, 9]);
  });

  test("coins changed while the dialog is open are not overwritten", async ({ page }) => {
    const id = await createEmployer(page, {
      coins: goldOnly,
      hirelings: [{ wage: 12.5 }],
    });
    await payWages(page, id);
    const offer = dialog(page, "Pay Wages");
    await expect(offer).toBeVisible();
    // the player spends coins meanwhile: too few are left to pay
    await page.evaluate((id) => game.actors.get(id).items.getName("Gold").update({ "system.quantity": 3 }), id);
    await offer.getByRole("button", { name: "Break coins" }).click();
    await expect(
      page.locator("#notifications .notification.error").filter({ hasText: "Not enough money" }),
    ).toBeVisible();
    expect(await readCoins(page, id)).toEqual({ Gold: 3, Silver: 0 });
    expect(await chatContents(page)).toEqual([]);
  });

  test("a coin's value changed while the dialog is open makes it ask again", async ({ page }) => {
    const id = await createEmployer(page, { coins: goldOnly, hirelings: [{ wage: 12.5 }] });
    await payWages(page, id);
    const offer = dialog(page, "Pay Wages");
    await expect(offer).toContainText("get 5 Silver back?");
    await page.evaluate((id) => game.actors.get(id).items.getName("Silver").update({ "system.coppervalue": 25 }), id);
    await offer.getByRole("button", { name: "Break coins" }).click();
    // the first dialog may still be closing
    const newOffer = offer.filter({ hasText: "get 2 Silver back?" });
    await expect(newOffer).toBeVisible();
    expect(await readCoins(page, id)).toEqual({ Gold: 20, Silver: 0 });
    await newOffer.getByRole("button", { name: "Break coins" }).click();
    await expect.poll(() => readCoins(page, id)).toEqual({ Gold: 7, Silver: 2 });
  });

  test("change is given in the fewest coins", async ({ page }) => {
    const id = await createEmployer(page, {
      coins: [
        { name: "Gold", coppervalue: 100, quantity: 1 },
        { name: "Forty", coppervalue: 40, quantity: 0 },
        { name: "Thirty", coppervalue: 30, quantity: 0 },
        { name: "Copper", coppervalue: 1, quantity: 0 },
      ],
      hirelings: [{ wage: 0.4 }],
    });
    await payWages(page, id);
    const offer = dialog(page, "Pay Wages");
    await expect(offer).toContainText("Break 1 Gold and get 2 Thirty back?");
    await offer.getByRole("button", { name: "Break coins" }).click();
    await expect.poll(() => readCoins(page, id)).toEqual({ Gold: 0, Forty: 0, Thirty: 2, Copper: 0 });
  });

  test("of two kinds with the same value, the one listed first is spent", async ({ page }) => {
    const id = await createEmployer(page, {
      coins: [
        { name: "Gold", coppervalue: 100, quantity: 5 },
        { name: "Temple Crown", coppervalue: 100, quantity: 5 },
      ],
      hirelings: [{ wage: 3 }],
    });
    const tab = await openActorSheetTab(page, id, "inventory");
    const [first, second] = (await tab.locator('[data-section="coins"] li .item__name').allInnerTexts()).map((name) =>
      name.trim(),
    );
    await payWages(page, id);
    await expect.poll(() => readCoins(page, id)).toEqual({ [first]: 2, [second]: 5 });
  });

  test("coins worth a fraction of a copper piece can pay with exactly enough", async ({ page }) => {
    // 45 * 1.4 is 62.99999999999999, less than the 63 cp owed
    const id = await createEmployer(page, {
      coins: [{ name: "Bit", coppervalue: 1.4, quantity: 45 }],
      hirelings: [{ wage: 0.63 }],
    });
    await payWages(page, id);
    await expect.poll(() => readCoins(page, id)).toEqual({ Bit: 0 });
  });

  test("Banked coins do not count towards the wages", async ({ page }) => {
    const id = await createEmployer(page, {
      coins: [{ name: "Gold", coppervalue: 100, quantity: 5, quantitybank: 50 }],
      hirelings: [{ wage: 6 }],
    });
    await payWages(page, id);
    await expect(
      page.locator("#notifications .notification.error").filter({ hasText: "Not enough money" }),
    ).toBeVisible();
    expect(await readCoins(page, id)).toEqual({ Gold: 5 });
  });

  test("nothing is paid when no coin can be broken into exact change", async ({ page }) => {
    const id = await createEmployer(page, {
      coins: [{ name: "Gold", coppervalue: 100, quantity: 20 }],
      hirelings: [{ wage: 12.5 }],
    });
    await payWages(page, id);
    await expect(page.locator("#notifications .notification.error")).toContainText(
      "Can't pay 12.5 gp exactly: Boss has no smaller coins to take as change.",
    );
    await expect(dialog(page, "Pay Wages")).toHaveCount(0);
    // no Silver entry is created either
    expect(await readCoins(page, id)).toEqual({ Gold: 20 });
    expect(await chatContents(page)).toEqual([]);
  });

  test("paying is refused when there is not enough money", async ({ page }) => {
    const id = await createEmployer(page, { coins, hirelings: [{ wage: 20.51 }] });
    await payWages(page, id);
    await expect(
      page.locator("#notifications .notification.error").filter({ hasText: "Not enough money" }),
    ).toBeVisible();
    expect(await readCoins(page, id)).toEqual({ Gold: 20, Silver: 5 });
    expect(await chatContents(page)).toEqual([]);
  });
});

test.describe("wage migration", () => {
  /** Stored text, the number it becomes, and whether the GM is told about it. */
  const CONVERSIONS = [
    ["10", 10],
    ["12.5", 12.5],
    ["1,000", 1000],
    ["1,234,567.5 gp", 1234567.5],
    ["10 gp", 10],
    ["10gp", 10],
    [" 10 GP ", 10],
    ["", 0],
    ["  ", 0],
    ["5 sp", 0, true],
    ["2d6", 0, true],
    ["12,5", 0, true],
    ["1,0000", 0, true],
    ["-3", 0, true],
    ["<b>lots</b>", 0, true],
  ];

  const oldActor = (_id, name, type, wage) => ({
    _id,
    name,
    type,
    system: { _schemaVersion: OLD_VERSION, retainer: { enabled: true, wage, quantity: 2 } },
  });

  test("an old actor loaded without migrating gets its wage as a number", async ({ page }) => {
    const wages = await page.evaluate(
      ({ texts, version }) =>
        ["character", "monster"].map((type) =>
          texts.map(
            (wage) =>
              new Actor.implementation({
                name: "Compendium Actor",
                type,
                system: { _schemaVersion: version, retainer: { wage } },
              }).system.retainer.wage,
          ),
        ),
      { texts: CONVERSIONS.map(([text]) => text), version: OLD_VERSION },
    );
    const expected = CONVERSIONS.map(([, wage]) => wage);
    expect(wages).toEqual([expected, expected]);
  });

  test("stored wages become numbers and the GM is told which could not be read", async ({ page }) => {
    const sceneId = "wageScene0000001";
    const packName = "legacy-wages";
    const packId = `world.${packName}`;
    const baseId = "wageTokenBase001";
    const worldActors = CONVERSIONS.map(([text], index) =>
      oldActor(
        `wageActor${String(index).padStart(7, "0")}`,
        `World ${index}`,
        index % 2 ? "monster" : "character",
        text,
      ),
    );
    const token = (_id, name, delta) => ({ _id, name, actorId: baseId, actorLink: false, delta });
    const tokens = [
      token("wageToken0000001", "Readable Token", {
        system: { _schemaVersion: OLD_VERSION, retainer: { wage: "3 gp" } },
      }),
      token("wageToken0000002", "Unreadable Token", {
        system: { _schemaVersion: OLD_VERSION, retainer: { wage: "a pint" } },
      }),
      // takes its wage from the base actor, so it is not reported itself
      token("wageToken0000003", "Plain Token", {
        system: { _schemaVersion: OLD_VERSION, details: { morale: 1 } },
      }),
    ];

    await page.evaluate(
      (name) =>
        foundry.documents.collections.CompendiumCollection.createCompendium({ type: "Actor", label: "Wages", name }),
      packName,
    );
    try {
      await storeRaw(page, "Actor", [...worldActors, oldActor(baseId, "Token Base", "monster", "half share")]);
      await storeRaw(page, "Scene", [{ _id: sceneId, name: "Old Wages", tokens }]);
      await storeRaw(
        page,
        "Actor",
        [
          oldActor("wagePacked000001", "Packed Readable", "character", "1,500 gp"),
          oldActor("wagePacked000002", "Packed Unreadable", "monster", "1 ox"),
        ],
        packId,
      );

      await migrateWorldFrom(page, OLD_VERSION);
      await reloadWorld(page);

      for (const [index, [, wage]] of CONVERSIONS.entries()) {
        const { _id } = worldActors[index];
        const stored = await readStored(page, "Actor", _id);
        expect(stored.system.retainer, `stored ${JSON.stringify(CONVERSIONS[index][0])}`).toMatchObject({
          enabled: true,
          wage,
          quantity: 2,
        });
        expect(await page.evaluate((id) => game.actors.get(id).system.retainer.wage, _id)).toBe(wage);
      }

      const scene = await readStored(page, "Scene", sceneId);
      const deltas = Object.fromEntries(scene.tokens.map(({ name, delta }) => [name, delta]));
      expect(deltas["Readable Token"].system.retainer).toEqual({ wage: 3 });
      expect(deltas["Unreadable Token"].system.retainer).toEqual({ wage: 0 });
      expect(deltas["Plain Token"].system.retainer?.wage).toBeUndefined();
      expect(deltas["Readable Token"].name ?? null).toBeNull();
      const tokenWage = await page.evaluate(
        (sceneId) => game.scenes.get(sceneId).tokens.get("wageToken0000001").actor.system.retainer.wage,
        sceneId,
      );
      expect(tokenWage).toBe(3);

      expect((await readStored(page, "Actor", "wagePacked000001", packId)).system.retainer.wage).toBe(1500);
      expect((await readStored(page, "Actor", "wagePacked000002", packId)).system.retainer.wage).toBe(0);

      const messages = await page.evaluate(() => {
        const gmIds = game.users.filter((user) => user.isGM).map((user) => user.id);
        return game.messages.map((message) => {
          const content = document.createElement("div");
          content.innerHTML = message.content;
          return {
            gmOnly: message.whisper.length === gmIds.length && gmIds.every((id) => message.whisper.includes(id)),
            lines: [...content.querySelectorAll("li")].map((li) => li.textContent.trim()),
          };
        });
      });
      expect(messages).toHaveLength(1);
      expect(messages[0].gmOnly).toBe(true);
      const reported = CONVERSIONS.flatMap(([text, , isReported], index) =>
        isReported ? [`World ${index}: ${text}`] : [],
      );
      expect(messages[0].lines.toSorted()).toEqual(
        [...reported, "Token Base: half share", "Unreadable Token: a pint", "Packed Unreadable: 1 ox"].toSorted(),
      );
    } finally {
      await page.evaluate(
        async ({ sceneId, packId }) => {
          await game.scenes.get(sceneId)?.delete();
          await game.packs.get(packId)?.deleteCompendium();
        },
        { sceneId, packId },
      );
    }
  });

  test("there is no message when every wage could be read", async ({ page }) => {
    await storeRaw(page, "Actor", [
      oldActor("wageQuiet0000001", "Paid", "character", "10 gp"),
      oldActor("wageQuiet0000002", "Unpaid", "monster", ""),
    ]);
    await migrateWorldFrom(page, OLD_VERSION);
    expect((await readStored(page, "Actor", "wageQuiet0000001")).system.retainer.wage).toBe(10);
    expect(await chatContents(page)).toEqual([]);
  });
});
