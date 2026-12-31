/* global Roll */
import { ROLL_TYPE } from "../constants.mjs";

/**
 * Resolves rolls: evaluates the dice and works out the outcome. Posts nothing and reads no settings; house rules are
 * passed in.
 */

/**
 * Evaluate a roll. A blind roll never asks the user to enter dice by hand, as they would learn its result.
 * @param {Roll} roll
 * @param {string} messageMode - a key of CONFIG.ChatMessage.modes
 * @return {Promise<Roll>} the same roll, evaluated
 */
export function evaluateRoll(roll, messageMode) {
  return roll.evaluate({ allowInteractive: messageMode !== "blind" });
}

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
 * Look a total up in a table: the entry with the highest key the total reaches. A total below every key gets the entry
 * with the lowest one.
 * @param {Record<number, string>} table - results by the lowest total that gives them
 * @param {number} total
 * @return {string}
 */
function findTableResult(table, total) {
  const keys = Object.keys(table).map(Number);
  const reached = keys.filter((key) => key <= total);
  return table[reached.length ? Math.max(...reached) : Math.min(...keys)];
}

/**
 * Roll the described dice and work out the outcome.
 * @param {TRollDescription} description
 * @return {Promise<TRollOutcome>}
 */
export async function resolveRoll(description) {
  const { formula, data, targetValue, table, minimum, messageMode } = description;
  const roll = await evaluateRoll(new Roll(formula.formula, data), messageMode);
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
