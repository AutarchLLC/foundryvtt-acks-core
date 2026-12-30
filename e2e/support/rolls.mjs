/* global CONFIG, foundry, game */

/**
 * What a roll's chat card shows.
 * @typedef {object} RollCard
 * @property {string} title
 * @property {number} total
 * @property {string} formula
 * @property {"success"|"failure"|null} status
 * @property {string|null} details  The matched table result
 * @property {{label: string, value: string}[]} modifiers
 */

/**
 * Call an actor's roll method with fixed dice. Without a situational modifier the dialog is skipped; with one, it is
 * typed into the simple roll dialog, which is then confirmed.
 * @param {import("@playwright/test").Page} page
 * @param {string} actorId
 * @param {string} method  e.g. "rollCheck"
 * @param {object} [options]
 * @param {Array} [options.args=[]]  Arguments before the options
 * @param {[number, number][]} [options.dice=[]]  The dice in the order they are rolled, each as [result, sides]
 * @param {string|null} [options.situational=null]
 * @returns {Promise<void>}
 */
export async function rollFixed(page, actorId, method, { args = [], dice = [], situational = null } = {}) {
  await page.evaluate(
    async ({ actorId, method, args, dice, situational }) => {
      const original = CONFIG.Dice.randomUniform;
      const queue = [...dice];
      CONFIG.Dice.randomUniform = () => {
        if (!queue.length) throw new Error("The roll used more dice than the test fixed");
        const [result, sides] = queue.shift();
        // Foundry maps `1 - u` onto the faces
        return 1 - (result - 0.5) / sides;
      };
      try {
        const isSkipped = situational === null;
        const skipKey = game.settings.get("acks", "skip-dialog-key");
        const options = isSkipped ? { event: { [skipKey]: true }, skipDialog: true } : {};
        const rolled = game.actors.get(actorId)[method](...args, options);
        if (!isSkipped) {
          const { DialogV2 } = foundry.applications.api;
          const findDialog = () => [...foundry.applications.instances.values()].find((a) => a instanceof DialogV2);
          while (!findDialog()?.rendered) await new Promise((resolve) => setTimeout(resolve, 10));
          const { element } = findDialog();
          element.querySelector('[name="bonus"]').value = situational;
          element.querySelector('button[data-action="ok"]').click();
        }
        await rolled;
      } finally {
        CONFIG.Dice.randomUniform = original;
      }
      if (queue.length) throw new Error(`The roll left ${queue.length} fixed dice unused`);
    },
    { actorId, method, args, dice, situational },
  );
}

/**
 * Read the simple roll card of the newest chat message.
 * @param {import("@playwright/test").Page} page
 * @returns {Promise<RollCard>}
 */
export function readRollCard(page) {
  return page.evaluate(() => {
    const card = document.createElement("div");
    card.innerHTML = game.messages.contents.at(-1).content;
    const text = (selector) => card.querySelector(selector)?.textContent.replace(/\s+/g, " ").trim() ?? null;
    let status = null;
    if (card.querySelector(".roll-success")) status = "success";
    if (card.querySelector(".roll-fail")) status = "failure";
    return {
      title: text(".chat-title"),
      total: Number(text(".dice-total")),
      formula: text(".dice-formula"),
      status,
      details: text(".chat-details"),
      modifiers: [...card.querySelectorAll("[data-roll-modifier]")].map((line) => {
        const [label, value] = line.querySelectorAll("span");
        return { label: label.textContent, value: value.textContent };
      }),
    };
  });
}

/**
 * Roll with fixed dice and read the simple roll card it posts. Takes the arguments of {@link rollFixed}.
 * @returns {Promise<RollCard>}
 */
export async function rollCard(page, ...args) {
  await rollFixed(page, ...args);
  return readRollCard(page);
}
