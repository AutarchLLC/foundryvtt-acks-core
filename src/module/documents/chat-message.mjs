/* global canvas, ChatMessage, foundry, game, ui */
import { canSeeTargetAC, TARGET_AC_HIDDEN, TARGET_AC_SHOWN } from "../throw/target-visibility.mjs";
import { isSkipDialogKeyHeld } from "../util/skip-dialog.mjs";

export default class ACKSChatMessage extends ChatMessage {
  /**
   * Whether the message is listed for the current user. Foundry lists a whispered roll for everyone, as "privately
   * rolled some dice". A secret roll is listed only for its author and recipients, so nobody else learns of it.
   * @override
   * @type {boolean}
   */
  get visible() {
    if (this.getFlag("acks", "isSecretRoll") && this.whisper.length) {
      return this.isAuthor || this.whisper.includes(game.user.id);
    }
    return super.visible;
  }

  /**
   * Render the HTML for the ChatMessage which should be added to the log
   * @override
   * @param {object} [options]             Additional options passed to the Handlebars template.
   * @returns {Promise<HTMLElement>}
   */
  async renderHTML(options = {}) {
    const html = await super.renderHTML(options);

    // Show either the target's AC or its hidden replacement, depending on who is viewing the message
    const removedVisibility = canSeeTargetAC() ? TARGET_AC_HIDDEN : TARGET_AC_SHOWN;
    for (const element of html.querySelectorAll(`[data-acks-visibility="${removedVisibility}"]`)) {
      element.remove();
    }

    // Only the Judge applies damage: players don't own the monsters they attack
    if (!game.user.isGM) {
      for (const button of html.querySelectorAll('[data-action="applyDamage"]')) {
        const buttonGroup = button.closest(".card-buttons");
        button.remove();
        if (buttonGroup && !buttonGroup.childElementCount) {
          buttonGroup.remove();
        }
      }
    }

    const itemName = html.querySelector(".card-header__name");
    if (itemName) {
      itemName.addEventListener("click", (e) => this.#onChatCardToggleContent(e));
    }

    const buttons = html.querySelectorAll(".card-buttons > button");
    for (const button of buttons) {
      button.addEventListener("click", (e) => this.#onChatCardAction(e));
    }

    return html;
  }

  /**
   * Handle toggling the visibility of chat card content when the name is clicked
   * @param {Event} e   The originating click event
   * @private
   */
  #onChatCardToggleContent(e) {
    e.preventDefault();
    const header = e.target;
    const card = header.closest(".chat-card");
    const content = card.querySelector(".card-content");

    if (content.classList.contains("expanded")) {
      content.classList.remove("expanded");
    } else {
      content.classList.add("expanded");
    }
  }

  async #onChatCardAction(e) {
    e.preventDefault();

    // Extract card data. The listener is on the button; `target` may be an element inside it.
    const button = e.currentTarget;
    button.disabled = true;
    const card = button.closest(".chat-card");
    const messageId = card.closest(".message").dataset.messageId;
    const message = game.messages.get(messageId);
    const action = button.dataset.action;

    // Validate permission to proceed with the roll
    const isTargeted = action === "save";
    if (!(isTargeted || game.user.isGM || message.isAuthor)) {
      button.disabled = false;
      ui.notifications.warn(`You do not have permission to use this feature for the selected chat card.`);
      return;
    }

    // Applying damage only needs the damage value, not the item. Only the Judge sees this button.
    if (action === "applyDamage") {
      if (!game.user.isGM) {
        button.disabled = false;
        return;
      }
      await this.#applyDamageToTarget(button.dataset.targetUuid, Number(button.dataset.damage));
      button.disabled = false;
      return;
    }

    // Get the Actor from a synthetic Token
    const actor = await this.#getChatCardActor(card);
    if (!actor) {
      button.disabled = false;
      ui.notifications.warn("Unable to get the actor");
      return;
    }
    // Get the Item
    const item = actor.items.get(card.dataset.itemId);
    if (!item) {
      button.disabled = false;
      return ui.notifications.error(
        `The requested item ${card.dataset.itemId} no longer exists on Actor ${actor.name}`,
      );
    }

    // Get card targets
    let targets = [];
    if (isTargeted) {
      targets = this.#getChatCardTargets(card);
    }

    if (action === "formula") {
      await item.rollFormula();
    }
    // Saving Throws for card targets
    else if (action === "save") {
      if (!targets.length) {
        ui.notifications.warn(`You must have one or more controlled Tokens in order to use this option.`);
        button.disabled = false;
        return;
      }
      for (const target of targets) {
        await target.makeSavingThrow(button.dataset.actionParam, { skipDialog: isSkipDialogKeyHeld(e) });
      }
    }

    // Re-enable the button
    button.disabled = false;
  }

  /**
   * Apply damage to the attack's target token through its actor's damage method, which drains Temporary Hit Points
   * first. HP may become negative.
   * The token's actor is used, so an unlinked token loses its own HP rather than its base actor's.
   * @param {string} targetUuid - UUID of the target TokenDocument
   * @param {number} damage
   * @return {Promise<void>}
   */
  async #applyDamageToTarget(targetUuid, damage) {
    const target = targetUuid ? await foundry.utils.fromUuid(targetUuid) : null;
    const actor = target?.actor;
    if (!actor) {
      ui.notifications.warn(game.i18n.localize("ACKS.throw.damage.targetMissing"));
      return;
    }
    await actor.applyDamage(damage);
  }

  async #getChatCardActor(card) {
    // Case 1 - a synthetic actor from a Token
    const tokenUUID = card.dataset.tokenUuid;
    if (tokenUUID) {
      const token = await foundry.utils.fromUuid(tokenUUID);
      return token?.actor ?? null;
    }

    // Case 2 - use Actor ID directory
    const actorId = card.dataset.actorId;
    return game.actors.get(actorId) || null;
  }

  #getChatCardTargets(_card) {
    const character = game.user.character;
    const controlled = canvas.tokens.controlled;
    const targets = controlled.reduce((arr, t) => (t.actor ? arr.concat([t.actor]) : arr), []);
    if (character && controlled.length === 0) {
      targets.push(character);
    }
    return targets;
  }
}
