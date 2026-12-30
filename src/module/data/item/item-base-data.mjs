/* global foundry */
import BaseDataModel from "../common/base-data-model.mjs";

/**
 * Base for all items. Holds the defaults for an item's artwork, Item Tags and use, which item types override.
 */
export default class ItemBaseData extends BaseDataModel {
  /**
   * Image of a new item of this type.
   * @type {string}
   */
  static DEFAULT_IMG = "systems/acks/assets/default/item.png";

  /**
   * All Item Tags of the item, in display order. Shown in the expanded summary on actor sheets.
   * @return {TItemTag[]}
   */
  get tags() {
    return [];
  }

  /**
   * The Item Tags shown on the item's own sheet.
   * @return {TItemTag[]}
   */
  get sheetTags() {
    return [];
  }

  /**
   * The Item Tags shown on the item's chat card.
   * @return {TItemTag[]}
   */
  get chatTags() {
    return [];
  }

  /**
   * Use the item. By default, this posts its chat card.
   * @param {TItemRollOptions} [_options]
   * @return {Promise<boolean>} whether the item was used; false when its dialog was dismissed or it can't be used
   */
  async use(_options = {}) {
    await this.parent.showChatCard();
    return true;
  }

  /**
   * @return {Promise<{description: string, buttons: object[], tags: TItemTag[]}>}
   */
  async prepareChatCardContext() {
    return {
      description: await foundry.applications.ux.TextEditor.implementation.enrichHTML(this.description ?? ""),
      buttons: [],
      tags: this.chatTags,
    };
  }
}
