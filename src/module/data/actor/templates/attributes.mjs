/* global foundry */
import { ATTRIBUTE_KEYS } from "../../../constants.mjs";

/**
 * The six Attributes every creature has: Strength, Intellect, Will, Dexterity, Constitution and Charisma.
 * Only each score's value is stored; its modifier is derived (`scores.<key>.mod`).
 * @param {object} [options]
 * @param {number} [options.initial=10]  Starting value of every Attribute
 * @return {{scores: foundry.data.fields.SchemaField}}
 */
export function attributesField({ initial = 10 } = {}) {
  const { NumberField, SchemaField } = foundry.data.fields;
  const score = () => new SchemaField({ value: new NumberField({ required: true, initial }) });
  return {
    scores: new SchemaField(Object.fromEntries(ATTRIBUTE_KEYS.map((key) => [key, score()]))),
  };
}
