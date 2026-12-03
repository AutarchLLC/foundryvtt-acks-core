/* global foundry */
import HitDiceCountField from "../fields/hit-dice-count-field.mjs";

const { NumberField, SchemaField } = foundry.data.fields;

/** The Hit Die when nothing says otherwise. */
export const DEFAULT_HIT_DIE = 8;

/** An old Hit Dice formula that migration 13 reads literally: `NdM`, `NdM+K`, `NdM-K`. */
const OLD_FORMULA = /^\s*(\d+)\s*d\s*(\d+)\s*(?:([+-])\s*(\d+))?\s*$/i;

/**
 * Hit Dice of a creature (`system.hitDice`): a count (whole or 1/N, see {@link HitDiceCountField}), the Hit Die
 * rolled for each (any number of sides, d8 by default) and a modifier added once to the total.
 * @return {{hitDice: SchemaField}}
 */
export function hitDiceField() {
  return {
    hitDice: new SchemaField({
      count: new HitDiceCountField(),
      die: new NumberField({ required: true, nullable: false, integer: true, min: 2, initial: DEFAULT_HIT_DIE }),
      modifier: new NumberField({ required: true, nullable: false, integer: true, initial: 0 }),
    }),
  };
}

/**
 * Hit Dice in rules notation: "HD 2+2", "HD 1/2", "HD 3 (d12)". The Hit Die is shown only when it is not a d8.
 * @param {THitDice} hitDice
 * @param {string} prefix  The localized "HD"
 * @return {string}
 */
export function formatHitDice({ count, die, modifier }, prefix) {
  let notation = `${prefix} ${HitDiceCountField.format(count)}`;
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
    return { count: 1, die: DEFAULT_HIT_DIE, modifier: 0 };
  }
  const modifier = match[4] ? Number(`${match[3]}${match[4]}`) : 0;
  return { count, die, modifier };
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
