/* global foundry, ui */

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
   * Render Item Tags as a list. Labels are escaped.
   * @param {TItemTag[]} [tags]
   * @return {string} HTML of the list, or an empty string when there are no tags
   */
  static createTagListHtml(tags) {
    if (!tags?.length) {
      return "";
    }
    const items = tags.map(({ label, icon }) => {
      const iconHtml = icon ? `<i class="${icon}"></i>` : "";
      return `<li class="tag">${iconHtml}${foundry.utils.escapeHTML(label)}</li>`;
    });
    return `<ul class="tag-list unlist">${items.join("")}</ul>`;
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
