import { ACKS } from "../../../config.mjs";

/**
 * Keep only the Item Tags that have a label.
 * @param {TItemTag[]} tags
 * @return {TItemTag[]}
 */
export function withoutEmptyTags(tags) {
  return tags.filter(({ label }) => !!label?.trim());
}

/**
 * Item Tag for the saving throw against an item.
 * @param {string} save - a `SAVING_THROW` key, or blank for none
 * @return {TItemTag} the tag; its label is empty when there is no save
 */
export function createSaveTag(save) {
  return { label: ACKS.saves_long[save] ?? "", icon: "fa-solid fa-skull" };
}
