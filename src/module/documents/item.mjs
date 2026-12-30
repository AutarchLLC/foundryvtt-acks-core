/* global CONFIG, Item, foundry, ui, ChatMessage, game */
import AcksDice from "../roll/dice.mjs";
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
   *
   * @param {TItemRollOptions} options
   * @return {Promise<*>}
   */
  async rollFormula(options = {}) {
    if (!this.system.roll) {
      ui.notifications.warn("This Item does not have a formula to roll!");
      return null;
    }

    const label = `${this.name}`;
    const rollParts = [this.system.roll];
    const type = this.system.rollType;

    const newData = {
      actor: this.actor.toObject(),
      item: this.toObject(),
      roll: {
        type: type,
        target: this.system.rollTarget,
        blindroll: this.system.blindroll,
      },
    };

    // Roll and return
    return AcksDice.roll({
      event: options.event,
      parts: rollParts,
      data: newData,
      skipDialog: true, // TODO: why we always are skipping dialog? Can't we have bonuses to proficiency rolls?
      speaker: ChatMessage.getSpeaker({ actor: this }),
      flavor: game.i18n.format("ACKS.roll.formula", { label: label }),
      title: game.i18n.format("ACKS.roll.formula", { label: label }),
    });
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
