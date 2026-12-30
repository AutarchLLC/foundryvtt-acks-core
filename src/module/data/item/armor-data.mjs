/* global foundry */
import itemDescriptionSchema from "./templates/item-description-schema.mjs";
import ItemPhysicalTemplate from "./templates/item-physical-template.mjs";
import { ACKS } from "../../config.mjs";
import { isCurrentSchema } from "../../migration/schema-version.mjs";
import PhysicalItemData from "./physical-item-data.mjs";
import { withoutEmptyTags } from "./templates/item-tags.mjs";

/**
 * Armor Item Data Model
 */
export default class ArmorData extends PhysicalItemData {
  /** @override */
  static DEFAULT_IMG = "systems/acks/assets/default/armor.png";

  /**
   * Define the data schema for documents of this type. The schema is populated the first time it is accessed and cached for future reuse.
   * @override
   * @return {{description: HTMLField, cost: NumberField, weight: NumberField, weight6: NumberField, quantity: NumberField, ac, type, equipped}}
   */
  static defineSchema() {
    const { BooleanField, NumberField, SchemaField, StringField } = foundry.data.fields;

    return {
      ...super.defineSchema(),
      // common item description
      ...itemDescriptionSchema(),
      // cost and weight
      ...ItemPhysicalTemplate.schema,
      // AC value
      ac: new SchemaField({
        value: new NumberField({ initial: 0 }),
      }),
      // Armor type
      type: new StringField({ choices: ACKS.armor, required: true, initial: "light" }),
      // Is armor equipped
      equipped: new BooleanField({ initial: false }),
    };
  }

  /**
   * @override
   * @return {TItemTag[]}
   */
  get tags() {
    return withoutEmptyTags([{ label: ACKS.armor[this.type], icon: "fa-solid fa-tshirt" }]);
  }

  /**
   * @inheritDoc
   * @override
   */
  static migrateData(source) {
    if (isCurrentSchema(source)) {
      return super.migrateData(source);
    }

    ItemPhysicalTemplate.migrateWeightToWeight6(source);
    ItemPhysicalTemplate.migrateQuantityToNumber(source);
    this.migrateAacToAc(source);

    return super.migrateData(source);
  }

  /**
   * Copy the old `aac` (ascending AC) field to `ac`.
   * @param {object} source  The candidate source data from which the model will be constructed.
   */
  static migrateAacToAc(source) {
    if (Object.hasOwn(source, "aac") && !Object.hasOwn(source, "ac")) {
      source.ac = source.aac;
    }
  }
}
