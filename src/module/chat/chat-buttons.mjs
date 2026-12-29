/* global canvas */

/**
 * A hook event that fires for each ChatMessage which is rendered for addition to the ChatLog.
 * This hook allows for final customization of the message HTML before it is added to the log.
 * @param _message {ChatMessage} The ChatMessage document being rendered.
 * @param html {HTMLElement} The pending HTML
 * @param _context {object} The rendering context.
 * @return {Promise<void>}
 */
export const addChatMessageButtons = async function (_message, html, _context) {
  // Only attack cards stored by 14.0.x have this markup. Current ones carry their own Apply Damage button.
  const rollEl = html.querySelector(".damage-roll");
  if (rollEl) {
    const applyDamageDiv = document.createElement("div");
    applyDamageDiv.classList.add("dice-damage");

    const applyDamageBtn = document.createElement("button");
    applyDamageBtn.type = "button";
    applyDamageBtn.dataset.action = "apply-damage";

    const applyDamageIcon = document.createElement("i");
    applyDamageIcon.classList.add("fas", "fa-tint");

    applyDamageBtn.appendChild(applyDamageIcon);
    applyDamageDiv.appendChild(applyDamageBtn);

    rollEl.appendChild(applyDamageDiv);

    applyDamageBtn.addEventListener("click", (ev) => {
      ev.preventDefault();
      applyChatCardDamageV2(rollEl, 1);
    });
  }
};

/**
 * Apply rolled dice damage to the token or tokens which are currently controlled. Serves attack cards stored by 14.0.x.
 * @param {HTMLElement} rollEl The chat entry which contains the roll data
 * @param {number} multiplier A damage multiplier to apply to the rolled damage.
 * @return {Promise}
 */
function applyChatCardDamageV2(rollEl, multiplier) {
  const totalEl = rollEl.querySelector(".dice-total");
  const amount = parseInt(totalEl.textContent);

  return Promise.all(
    canvas.tokens.controlled.map((token) => {
      const actor = token.actor;
      return actor.applyDamage(amount, multiplier);
    }),
  );
}
