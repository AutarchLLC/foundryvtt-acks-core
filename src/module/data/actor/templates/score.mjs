/* global foundry */

const { NumberField } = foundry.data.fields;

/**
 * The fields of a score built from a typed number and modifiers (ADR 0013), for Armor Class, Initiative, Morale and
 * Loyalty:
 * - `base`: typed by hand;
 * - `mod`: the modifier, changed by Active Effects;
 * - `value`: the derived total, never stored.
 * @param {object} [options]
 * @param {boolean} [options.integer=false]  Only whole numbers
 * @param {boolean} [options.baseNullable=false]  An empty base means the creature doesn't have this score, and then its
 *   `value` is null too
 * @param {boolean} [options.basePersisted=true]  Store the base; otherwise it is 0 before Active Effects
 * @param {boolean} [options.modPersisted=true]  Store the modifier; otherwise it is 0 before Active Effects
 * @param {string} [options.modLabel=""]  Names the modifier in the Active Effect form
 * @param {boolean} [options.valueField=true]  Include `value`. Off for a data model that has its own `value` getter
 * @return {{base: NumberField, mod: NumberField, value?: NumberField}}
 */
export function scoreFields({
  integer = false,
  baseNullable = false,
  basePersisted = true,
  modPersisted = true,
  modLabel = "",
  valueField = true,
} = {}) {
  const common = { required: true, integer, initial: 0 };
  const fields = {
    base: new NumberField({ ...common, nullable: baseNullable, persisted: basePersisted }),
    mod: new NumberField({ ...common, nullable: false, persisted: modPersisted, label: modLabel }),
  };
  if (valueField) fields.value = new NumberField({ ...common, nullable: baseNullable, persisted: false });
  return fields;
}
