/* global foundry */

const { NumberField } = foundry.data.fields;

/** How close 1 ÷ count must come to a whole number for the count to be a fraction 1/N. */
const FRACTION_TOLERANCE = 1e-9;

/**
 * A Hit Dice count (`system.hitDice.count`): a whole number of at least 1, or a fraction 1/N with N of at least 2,
 * stored as the number 1 ÷ N (docs/adr/0008). A string "1/N" or a numeric string is cast to the number, so a sheet
 * input and a macro can both write the count as the rules do. Any other count fails validation.
 */
export default class HitDiceCountField extends NumberField {
  /** @inheritDoc */
  static get _defaults() {
    return Object.assign(super._defaults, { required: true, nullable: false, initial: 1 });
  }

  /**
   * The denominator N of a fractional count 1/N.
   * @param {number} count  A valid count below 1
   * @return {number}
   */
  static denominator(count) {
    return Math.round(1 / count);
  }

  /**
   * Is this a valid count: a whole number of at least 1, or 1/N with N of at least 2?
   * @param {number} count
   * @return {boolean}
   */
  static isValid(count) {
    if (typeof count !== "number" || !Number.isFinite(count) || count <= 0) return false;
    if (count >= 1) return Number.isInteger(count);
    const denominator = 1 / count;
    return Math.abs(denominator - Math.round(denominator)) < FRACTION_TOLERANCE;
  }

  /**
   * Parse a count as the rules write it: "2", "1/2". Anything else becomes NaN.
   * @param {string} text
   * @return {number}
   */
  static parse(text) {
    const trimmed = text.trim();
    const fraction = /^1\s*\/\s*(\d+)$/.exec(trimmed);
    if (fraction) {
      const denominator = Number(fraction[1]);
      return denominator >= 1 ? 1 / denominator : NaN;
    }
    return trimmed === "" ? NaN : Number(trimmed);
  }

  /**
   * A count as the rules write it: "2", "1/2".
   * @param {number} count
   * @return {string}
   */
  static format(count) {
    return count < 1 ? `1/${HitDiceCountField.denominator(count)}` : String(count);
  }

  /** @override */
  _cast(value) {
    return typeof value === "string" ? HitDiceCountField.parse(value) : Number(value);
  }

  /**
   * Store a fraction as exactly 1 ÷ N, so a count that is 1/N within rounding error is stored as the same number
   * as one written "1/N".
   * @override
   */
  _cleanType(value, options, state) {
    value = super._cleanType(value, options, state);
    if (HitDiceCountField.isValid(value) && value < 1) {
      return 1 / HitDiceCountField.denominator(value);
    }
    return value;
  }

  /** @override */
  _validateType(value, options) {
    super._validateType(value, options);
    if (!HitDiceCountField.isValid(value)) {
      throw new Error("must be a whole number of at least 1, or 1/N");
    }
  }
}
