/* global foundry, Roll */

const { StringField } = foundry.data.fields;

/**
 * A roll formula a player types: blank (or missing) falls back to the field's initial formula, and a formula that
 * cannot be rolled is rejected.
 */
export default class RollFormulaField extends StringField {
  /** @override */
  clean(value, options, state) {
    if (value === null || (typeof value === "string" && !value.trim())) value = this.initial;
    return super.clean(value, options, state);
  }

  /** @override */
  _validateType(value) {
    super._validateType(value);
    if (!Roll.validate(value)) throw new Error(`"${value}" is not a valid roll formula`);
  }
}
