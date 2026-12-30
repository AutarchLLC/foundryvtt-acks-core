/* global CONFIG, Item, foundry, ui, ChatMessage, game */
import { ROLL_TYPE } from "../constants.mjs";
import { describeRoll, makeRoll } from "../roll/make-roll.mjs";
import ItemBaseData from "../data/item/item-base-data.mjs";

/**
 * Override and extend the basic :class:`Item` implementation
 */
export default class AcksItem extends Item {
  constructor(data, context) {
    super(data, context);
  }

  /**
   * Determine default artwork based on the provided item data.
   * @param {ItemData} itemData  The source item data.
   * @returns {{img: string}}    Candidate item image.
   * @override
   */
  static getDefaultArtwork(itemData) {
    const dataModel = CONFIG.Item.dataModels[itemData.type];
    return { img: dataModel?.DEFAULT_IMG ?? ItemBaseData.DEFAULT_IMG };
  }

  /**
   * Roll the item's formula, comparing it with its target if it has one. Never shows a dialog (#65). An item marked as a
   * blind roll ignores the requested message mode: a player rolls it blind, and a GM only for themself.
   * @param {TRollOptions} [options]
   * @return {Promise<?TRollOutcome>} null if the item has no formula
   */
  async rollFormula(options = {}) {
    const { roll: formula, rollType, rollTarget, blindroll } = this.system;
    if (!formula) {
      ui.notifications.warn("This Item does not have a formula to roll!");
      return null;
    }

    const type = rollType ?? ROLL_TYPE.RESULT;
    const messageMode = blindroll ? (game.user.isGM ? "self" : "blind") : options.messageMode;
    const description = describeRoll(
      {
        title: game.i18n.format("ACKS.roll.formula", { label: this.name }),
        formula,
        type,
        targetValue: type === ROLL_TYPE.RESULT ? null : (rollTarget ?? 0),
        img: this.img,
        data: { actor: this.actor.toObject(), item: this.toObject() },
        speaker: { actor: this.actor, token: this.actor.token },
      },
      { ...options, messageMode },
    );
    return makeRoll(description, { ...options, skipDialog: true });
  }

  /**
   * Tries to use the item, which may involve rolling a formula, spending a spell, or showing a chat card.
   * @param {TItemRollOptions} options
   * @return {Promise<boolean>} whether the item was used; false when its dialog was dismissed or it can't be used
   */
  async use(options = {}) {
    // the types a module adds may have no data model, or one that doesn't extend ItemBaseData
    return (await this.system.use?.(options)) ?? false;
  }

  /**
   * Show the item to Chat
   * @return {Promise}
   */
  async showChatCard() {
    // Basic template rendering data
    const token = this.actor.token;
    const templateContext = {
      actorId: this.actor.id,
      tokenUUID: token ? token.uuid : null,
      item: { id: this.id, img: this.img, name: this.name },
      data: await this.system.prepareChatCardContext(),
    };
    // Render the chat card template
    const templatePath = `systems/acks/templates/chat/item-card.hbs`;
    const htmlString = await foundry.applications.handlebars.renderTemplate(templatePath, templateContext);

    // Basic chat message data
    /** @type TChatMessageData */
    const chatMessageData = {
      content: htmlString,
      speaker: ChatMessage.getSpeaker({ actor: this.actor, token: this.actor.token }),
    };

    // Create the chat message. The message mode is a creation option, not message data.
    return ChatMessage.create(chatMessageData, { messageMode: game.settings.get("core", "messageMode") });
  }
}
