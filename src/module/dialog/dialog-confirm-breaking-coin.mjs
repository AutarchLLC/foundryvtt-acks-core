/* global foundry, game */

/**
 * Ask whether to break a coin into smaller ones, when the exact wages can't be made up.
 * @param {object} options
 * @param {string} options.name    Who pays
 * @param {number} options.wages   In gold pieces
 * @param {string} options.broken  Name of the coin to break
 * @param {{name: string, quantity: number}[]} options.change  The coins returned for it
 * @return {Promise<boolean|null>} true to break the coin; false or null (dialog closed) not to pay
 */
export default async function confirmBreakingCoin({ name, wages, broken, change }) {
  const { escapeHTML } = foundry.utils;
  const coins = change.map(({ name, quantity }) => `${quantity} ${name}`);
  const problem = game.i18n.format("ACKS.wages.noExactCoins", { name, wages });
  const offer = game.i18n.format("ACKS.wages.breakOffer", {
    coin: broken,
    change: game.i18n.getListFormatter().format(coins),
  });
  return foundry.applications.api.DialogV2.confirm({
    window: { title: game.i18n.localize("ACKS.payWages") },
    content: `<p>${escapeHTML(problem)}</p><p>${escapeHTML(offer)}</p>`,
    yes: { label: game.i18n.localize("ACKS.wages.breakCoins"), icon: "fa-solid fa-coins" },
    no: { label: game.i18n.localize("ACKS.wages.dontPay") },
  });
}
