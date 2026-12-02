/* global Roll */
import ModifiedFormula from "./modified-formula.mjs";

/**
 * A damage roll: a weapon damage formula plus modifiers, with the damage types it deals.
 */
export default class AcksDamageRoll extends ModifiedFormula {
  /** @type {DAMAGE_TYPE[]} */
  types;

  /** @type {boolean} */
  extraordinary;

  /**
   * @param {string} base - damage formula, e.g. "1d8"
   * @param {object} [options]
   * @param {Iterable<DAMAGE_TYPE>} [options.types=[]] - damage types dealt
   * @param {boolean} [options.extraordinary=false] - whether the damage is extraordinary
   */
  constructor(base, { types = [], extraordinary = false } = {}) {
    super(base);
    this.types = Array.from(types);
    this.extraordinary = extraordinary;
  }

  /**
   * Average damage of a formula: halfway between its smallest and largest result, rounded to the nearest whole
   * number, halves up.
   * @param {string} formula - damage formula, e.g. "1d6*10"
   * @param {object} [data={}] - roll data for `@` references
   * @return {?number} null for an empty formula or one that cannot be evaluated
   */
  static averageDamage(formula, data = {}) {
    if (!formula?.trim()) return null;
    try {
      const min = new Roll(formula, data).evaluateSync({ minimize: true }).total;
      const max = new Roll(formula, data).evaluateSync({ maximize: true }).total;
      return Math.round((min + max) / 2);
    } catch {
      return null;
    }
  }

  /**
   * @inheritDoc
   * @return {TDamageRollSpec}
   */
  toRollSpec(data) {
    return { ...super.toRollSpec(data), types: [...this.types], extraordinary: this.extraordinary };
  }
}
