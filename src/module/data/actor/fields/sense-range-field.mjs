/* global foundry */

const { NumberField } = foundry.data.fields;

/**
 * The range of one Sense, in whole feet, at least 1. `null` means unlimited: the Sense reaches as far as the creature
 * can perceive. Active Effects treat `null` as larger than any number, so an unlimited range stays unlimited unless an
 * effect overrides or downgrades it.
 */
export default class SenseRangeField extends NumberField {
  /** @inheritdoc */
  static get _defaults() {
    return Object.assign(super._defaults, { required: true, nullable: true, integer: true, min: 1, initial: null });
  }

  /** @override */
  _applyChangeAdd(value, delta, model, change) {
    return value === null ? null : super._applyChangeAdd(value, delta, model, change);
  }

  /** @override */
  _applyChangeSubtract(value, delta, model, change) {
    return value === null ? null : super._applyChangeSubtract(value, delta, model, change);
  }

  /** @override */
  _applyChangeMultiply(value, delta, model, change) {
    return value === null ? null : super._applyChangeMultiply(value, delta, model, change);
  }

  /** @override */
  _applyChangeUpgrade(value, delta, model, change) {
    return value === null ? null : super._applyChangeUpgrade(value, delta, model, change);
  }

  /** @override */
  _applyChangeDowngrade(value, delta, model, change) {
    return value === null ? delta : super._applyChangeDowngrade(value, delta, model, change);
  }
}
