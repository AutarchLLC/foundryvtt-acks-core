import ItemBaseData from "./item-base-data.mjs";

/**
 * Base for the Physical Items (gear, weapons and armour): items with a weight and a Quantity, see
 * {@link ItemPhysicalTemplate}.
 */
export default class PhysicalItemData extends ItemBaseData {
  /**
   * Weight of the whole entry in sixths of a stone: the weight of one object times the Quantity.
   * @return {number}
   */
  get totalWeight6() {
    return this.weight6 * this.quantity;
  }
}
