/* global Roll */
import { ROLL_TYPE } from "../constants.mjs";

/**
 * Resolves rolls: evaluates the dice and works out the outcome. Posts nothing and reads no settings; house rules are
 * passed in.
 */

/** A total below this counts as this in a table lookup. */
const LOWEST_TABLE_TOTAL = 2;

/**
 * The unmodified result of a roll's first die, even if it exploded.
 * @param {Roll} roll - evaluated roll
 * @return {?number} null for a roll without dice
 */
function getNaturalRoll(roll) {
  return roll.dice[0]?.results[0]?.result ?? null;
}

/**
 * The success rule of every Throw: it succeeds on a total equal to or above its Target Value. An unmodified 1 or 20
 * decides the Throw only if the caller says so.
 * @param {Roll} roll - evaluated roll; its first die is the d20
 * @param {number} targetValue
 * @param {object} [options]
 * @param {boolean} [options.natural1Fails=false]
 * @param {boolean} [options.natural20Succeeds=false]
 * @return {TThrowResolution}
 */
export function resolveThrow(roll, targetValue, { natural1Fails = false, natural20Succeeds = false } = {}) {
  const naturalRoll = getNaturalRoll(roll);
  const isAutomaticFailure = natural1Fails && naturalRoll === 1;
  const isAutomaticSuccess = natural20Succeeds && naturalRoll === 20;
  const isSuccess = !isAutomaticFailure && (isAutomaticSuccess || roll.total >= targetValue);
  return { naturalRoll, isSuccess, isAutomaticSuccess, isAutomaticFailure };
}

/**
 * @param {TRollDescription} description
 * @param {Roll} roll - evaluated roll
 * @return {?boolean} null for a roll that can't succeed or fail
 */
function isSuccessful({ type, targetValue }, roll) {
  switch (type) {
    case ROLL_TYPE.ABOVE:
      return resolveThrow(roll, targetValue).isSuccess;
    case ROLL_TYPE.BELOW:
      return roll.total <= targetValue;
    case ROLL_TYPE.CHECK: {
      const naturalRoll = getNaturalRoll(roll);
      return naturalRoll === 1 || (naturalRoll !== 20 && roll.total <= targetValue);
    }
    default:
      return null;
  }
}

/**
 * Look a total up in a table: the entry with the highest key the total reaches.
 * @param {Record<number, string>} table - results by the lowest total that gives them
 * @param {number} total
 * @return {?string}
 */
function findTableResult(table, total) {
  const reached = Object.keys(table)
    .map(Number)
    .filter((key) => key <= Math.max(total, LOWEST_TABLE_TOTAL));
  return reached.length ? table[Math.max(...reached)] : null;
}

/**
 * Roll the described dice and work out the outcome.
 * @param {TRollDescription} description
 * @return {Promise<TRollOutcome>}
 */
export async function resolveRoll(description) {
  const { formula, data, targetValue, table, minimum } = description;
  const roll = await new Roll(formula.formula, data).evaluate();
  const isSuccess = isSuccessful(description, roll);
  return {
    roll,
    total: minimum === null ? roll.total : Math.max(roll.total, minimum),
    targetValue: isSuccess === null ? null : targetValue,
    isSuccess,
    tableResult: table && findTableResult(table, roll.total),
    message: null,
  };
}
