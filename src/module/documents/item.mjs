/* global Item, foundry, ui, ChatMessage, game */
import AcksDice from "../roll/dice.mjs";
import { ACKS } from "../config.mjs";
import { ACTOR_TYPE, ITEM_TYPE } from "../constants.mjs";
import { AcksHtmlUtil } from "../util/html-util.mjs";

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
    const { type } = itemData;
    switch (type) {
      case ITEM_TYPE.SPELL:
        return { img: "systems/acks/assets/default/spell.png" };
      case ITEM_TYPE.PROFICIENCY:
        return { img: "systems/acks/assets/default/ability.png" };
      case ITEM_TYPE.ARMOR:
        return { img: "systems/acks/assets/default/armor.png" };
      case ITEM_TYPE.WEAPON:
        return { img: "systems/acks/assets/default/weapon.png" };
      case ITEM_TYPE.MONEY:
        return { img: "systems/acks/assets/gold.png" };
      case ITEM_TYPE.LANGUAGE:
        return { img: "systems/acks/assets/icons/language.png" };
      default:
        return { img: "systems/acks/assets/default/item.png" };
    }
  }

  /**
   * Uses the weapon item to perform an attack roll.
   * @protected
   * @param {TItemRollOptions} options
   * @return {Promise<void>}
   */
  async _useWeapon(options = {}) {
    const result = await this.actor.makeAttackThrow({ item: this, skipDialog: options.skipDialog });
    if (!result) {
      return;
    }

    if (this.actor.type === ACTOR_TYPE.MONSTER) {
      await this.update({ "system.counter.value": this.system.counter.value - 1 });
    }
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
   *
   * @param {TItemRollOptions} _options
   */
  async _useSpell(_options = {}) {
    await this.update({ "system.cast": this.system.cast + 1 });
    void this.showChatCard();
  }

  getTags() {
    switch (this.type) {
      case ITEM_TYPE.WEAPON: {
        let tagHtmlString = AcksHtmlUtil.createTagHtmlString(this.system.damage.base.formula, "fa-tint");
        this.system.customTags.forEach((tag) => {
          tagHtmlString += AcksHtmlUtil.createTagHtmlString(tag);
        });
        tagHtmlString += AcksHtmlUtil.createTagHtmlString(ACKS.saves_long[this.system.save], "fa-skull");
        if (this.system.isRanged) {
          tagHtmlString += AcksHtmlUtil.createTagHtmlString(
            this.system.range.short + "/" + this.system.range.medium + "/" + this.system.range.long,
            "fa-bullseye",
          );
        }
        return tagHtmlString;
      }
      case ITEM_TYPE.ARMOR:
        return `${AcksHtmlUtil.createTagHtmlString(ACKS.armor[this.system.type], "fa-tshirt")}`;
      case ITEM_TYPE.SPELL: {
        let tagHtmlString = `${AcksHtmlUtil.createTagHtmlString(this.system.class)}${AcksHtmlUtil.createTagHtmlString(
          this.system.range,
        )}${AcksHtmlUtil.createTagHtmlString(this.system.duration)}${AcksHtmlUtil.createTagHtmlString(this.system.roll)}`;
        if (this.system.save) {
          tagHtmlString += AcksHtmlUtil.createTagHtmlString(ACKS.saves_long[this.system.save], "fa-skull");
        }
        return tagHtmlString;
      }
      case ITEM_TYPE.PROFICIENCY: {
        let roll = "";
        roll += this.system.roll ? this.system.roll : "";
        roll += this.system.rollTarget ? ACKS.roll_type[this.system.rollType] : "";
        roll += this.system.rollTarget ? this.system.rollTarget : "";
        return `${AcksHtmlUtil.createTagHtmlString(this.system.requirements)}${AcksHtmlUtil.createTagHtmlString(roll)}`;
      }
      default:
        return "";
    }
  }

  /**
   * Tries to use the item, which may involve rolling a formula, spending a spell, or showing a chat card.
   * @param {TItemRollOptions} options
   * @return {Promise<void>}
   */
  async use(options = {}) {
    switch (this.type) {
      case ITEM_TYPE.WEAPON:
        void this._useWeapon(options);
        break;
      case ITEM_TYPE.SPELL:
        void this._useSpell(options);
        break;
      case ITEM_TYPE.PROFICIENCY:
        if (this.system.roll) {
          void this.rollFormula(options);
        } else {
          void this.showChatCard();
        }
        break;
      case ITEM_TYPE.ITEM:
      case ITEM_TYPE.ARMOR:
      case ITEM_TYPE.LANGUAGE:
      case ITEM_TYPE.MONEY:
        void this.showChatCard();
        break;
      case ITEM_TYPE.BUNDLE:
      default:
        // do nothing
        break;
    }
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
