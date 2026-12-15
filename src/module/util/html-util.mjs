/* global ui */

export class AcksHtmlUtil {
  /**
   * Does this HTML show anything: text, or an element such as an image or a table? Empty paragraphs do not count.
   * @param {string} html
   * @return {boolean}
   */
  static showsContent(html) {
    const element = document.createElement("div");
    element.innerHTML = html;
    return !!element.textContent.trim() || !!element.querySelector("img, table, hr, iframe, video, audio, svg");
  }

  /**
   * Create HTML string for the item tag.
   * @param {string} tagText  The text to display inside the tag.
   * @param {string|undefined} faIcon Font Awesome icon class.
   * @return {string} HTML string for the tag.
   */
  static createTagHtmlString(tagText, faIcon = undefined) {
    if (!tagText) {
      return "";
    }

    let fa = "";
    if (faIcon) {
      fa = `<i class="fas ${faIcon}"></i> `;
    }

    return `<li class='tag'>${fa}${tagText}</li>`;
  }
  /**
   *
   * @param {PointerEvent} event
   * @param {HTMLElement} target
   */
  static toggleListSection(event, target) {
    const section = target.closest("section.item-list-section");
    const itemListWrapper = section.querySelector(".item-list-wrapper");
    const icon = target.children.item(0);

    itemListWrapper.classList.toggle("expanded");

    if (icon.classList.contains("fa-caret-down")) {
      icon.classList.remove("fa-caret-down");
      icon.classList.add("fa-caret-right");
    } else {
      icon.classList.remove("fa-caret-right");
      icon.classList.add("fa-caret-down");
    }
  }

  /**
   * Finds closest DOM element with class 'item' and returns its data-item-id attribute.
   * @param {HTMLElement} htmlElement
   * @return {string}
   */
  static getItemIdFromDOM(htmlElement) {
    const itemEl = htmlElement.closest(".item");
    return itemEl.dataset.itemId;
  }

  /**
   * Will return the item corresponding to the clicked element, or null if not found.
   * @param {HTMLElement} htmlElement
   * @param {Actor} actor
   * @return {AcksItem|null}
   */
  static getActorItemFromDOM(htmlElement, actor) {
    const itemId = AcksHtmlUtil.getItemIdFromDOM(htmlElement);
    const item = actor.items.get(itemId);
    if (!item) {
      ui.notifications.error("Can't find item on actor to show summary for.");
      return null;
    }
    return item;
  }

  static getActorIdFromDOM(htmlElement) {
    return htmlElement.closest("[data-actor-id]").dataset.actorId;
  }
}
