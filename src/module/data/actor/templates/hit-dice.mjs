/* global foundry, game */

const { NumberField, SchemaField } = foundry.data.fields;

/** The Hit Die when nothing says otherwise. */
export const DEFAULT_HIT_DIE = 8;

/** An old Hit Dice formula that migration 13 reads literally: `NdM`, `NdM+K`, `NdM-K`. */
const OLD_FORMULA = /^\s*(\d+)\s*d\s*(\d+)\s*(?:([+-])\s*(\d+))?\s*$/i;

/** A count as the rules write it: a whole number "3", or a fraction "1/2". */
const COUNT_TEXT = /^\s*(\d+)\s*(?:\/\s*(\d+)\s*)?$/;

/**
 * Hit Dice of a creature (`system.hitDice`), as whole numbers (docs/adr/0008):
 * - `count`: how many Hit Dice, at least 1;
 * - `divisor`: N of a fractional count 1/N, 1 for a whole count. Only a count of 1 can have a divisor above 1;
 * - `die`: the Hit Die rolled for each, any number of sides, d8 by default;
 * - `modifier`: added once to the total.
 *
 * Derived: `countText`, the count as the rules write it ("3", "1/2"), see {@link prepareHitDice}.
 * @return {{hitDice: SchemaField}}
 */
export function hitDiceField() {
  const wholeNumber = (min, initial) =>
    new NumberField({ required: true, nullable: false, integer: true, min, initial });
  return {
    hitDice: new SchemaField({
      count: wholeNumber(1, 1),
      divisor: wholeNumber(1, 1),
      die: wholeNumber(2, DEFAULT_HIT_DIE),
      modifier: new NumberField({ required: true, nullable: false, integer: true, initial: 0 }),
    }),
  };
}

/**
 * Derive `hitDice.countText`: "3" for a whole count, "1/2" for a fractional one. Shown on the sheet, and a key for
 * rules that look up by Hit Dice.
 * @param {THitDice} hitDice
 */
export function prepareHitDice(hitDice) {
  hitDice.countText = hitDice.divisor > 1 ? `1/${hitDice.divisor}` : String(hitDice.count);
}

/**
 * Throw when Hit Dice have a divisor with a count above 1, such as "HD 3 divided by 2", which means nothing in the
 * rules. Hit Dice missing either key (a partial change) are not checked.
 * @param {Partial<THitDice>} [hitDice]
 * @throws {Error}
 */
export function validateHitDice(hitDice) {
  if (hitDice?.count === undefined || hitDice?.divisor === undefined) return;
  if (hitDice.divisor > 1 && hitDice.count !== 1) {
    throw new Error(game.i18n.localize("ACKS.hitDice.invalidDivisor"));
  }
}

/**
 * Read a count as the rules write it: "3" is count 3, "1/2" is count 1 with divisor 2.
 * @param {string} text
 * @return {{count: number, divisor: number}|null} null when the text is not a whole number of at least 1 or 1/N with
 *   N of at least 2
 */
export function parseHitDiceCount(text) {
  const match = COUNT_TEXT.exec(String(text));
  if (!match) return null;
  const count = Number(match[1]);
  const divisor = match[2] === undefined ? 1 : Number(match[2]);
  if (count < 1 || divisor < 1 || (match[2] !== undefined && (count !== 1 || divisor < 2))) return null;
  return { count, divisor };
}

/**
 * Hit Dice in rules notation: "HD 2+2", "HD 1/2", "HD 3 (d12)". The Hit Die is shown only when it is not a d8.
 * @param {THitDice} hitDice  Prepared Hit Dice, with `countText`
 * @param {string} prefix  The localized "HD"
 * @return {string}
 */
export function formatHitDice({ countText, die, modifier }, prefix) {
  let notation = `${prefix} ${countText}`;
  if (modifier) notation += modifier.signedString();
  if (die !== DEFAULT_HIT_DIE) notation += ` (d${die})`;
  return notation;
}

/**
 * Turn an old Hit Dice formula into Hit Dice, literally: "2d8+2" is HD 2+2, "1d4" is HD 1 on a d4. Anything that is
 * not `NdM±K` with N of at least 1 and M of at least 2 becomes HD 1 on a d8.
 * @param {string} formula
 * @return {THitDice}
 */
export function parseOldHitDiceFormula(formula) {
  const match = OLD_FORMULA.exec(String(formula ?? ""));
  const count = match ? Number(match[1]) : 0;
  const die = match ? Number(match[2]) : 0;
  if (count < 1 || die < 2) {
    return { count: 1, divisor: 1, die: DEFAULT_HIT_DIE, modifier: 0 };
  }
  const modifier = match[4] ? Number(`${match[3]}${match[4]}`) : 0;
  return { count, divisor: 1, die, modifier };
}

/**
 * Migration 13: move the old Hit Dice formula `hp.hd` to `hitDice`. Leaves `hp.hd` in place for the caller to delete;
 * does nothing to data without one (a new actor, an update diff, a token delta that only changes HP).
 * @param {object} source  Actor system data
 * @return {boolean} whether there was an old formula
 */
export function migrateHitDiceFormula(source) {
  if (source?.hp?.hd === undefined) return false;
  source.hitDice ??= parseOldHitDiceFormula(source.hp.hd);
  return true;
}
