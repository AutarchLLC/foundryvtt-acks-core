/* global Roll */
import { evaluateRoll, resolveThrow } from "../roll/roll-resolution.mjs";

/**
 * Resolves an attack throw into hit, miss or critical hit, and rolls damage. Posts nothing and reads no settings.
 *
 * Rules:
 * - The attack hits if the roll total meets or beats the target value.
 * - An unmodified 1 always misses.
 * - An unmodified 20 always hits, unless the "Exploding 20s" rule (JJ 392) is used.
 * - With the "Critical Hits" rule (JJ 391), a hit that beats the target value by 10 or more is a critical hit,
 *   which doubles the damage dice.
 * - Damage modifiers cannot reduce the damage of a hit below 1.
 */

/** Margin over the target value needed for a critical hit. */
const CRITICAL_HIT_MARGIN = 10;

/** Minimum damage dealt by a hit. */
const MINIMUM_DAMAGE = 1;

/**
 * Roll the attack throw, work out whether it hits, and roll damage on a hit.
 * @param {TAttackThrowDescription} description - attack throw to make
 * @return {Promise<TAttackThrowOutcome>}
 */
export async function resolveAttackThrow(description) {
  const { messageMode } = description;
  const { exploding20s = false, criticalHits = false } = description.houseRules;
  const { formula, data, targetValue } = description.attack;
  const roll = await evaluateRoll(new Roll(formula, data), messageMode);
  const { total } = roll;
  const { naturalRoll, isSuccess, isAutomaticSuccess, isAutomaticFailure } = resolveThrow(roll, targetValue, {
    natural1Fails: true,
    natural20Succeeds: !exploding20s,
  });
  const isCritical = criticalHits && isSuccess && total - targetValue >= CRITICAL_HIT_MARGIN;
  const damageRoll =
    isSuccess && description.damage ? await rollDamage(description.damage, messageMode, { isCritical }) : null;

  return {
    roll,
    total,
    targetValue,
    isSuccess,
    description,
    resolution: {
      naturalRoll,
      isHit: isSuccess,
      isCritical,
      isAutomaticHit: isAutomaticSuccess,
      isAutomaticMiss: isAutomaticFailure,
    },
    damageRoll,
    damageTotal: damageRoll ? getDamageTotal(damageRoll) : null,
    message: null,
  };
}

/**
 * Roll damage. A critical hit doubles the number of damage dice; flat modifiers are not doubled.
 * @param {TDamageRollSpec} damage
 * @param {string} messageMode
 * @param {object} [options]
 * @param {boolean} [options.isCritical=false]
 * @return {Promise<Roll>} evaluated damage roll
 */
async function rollDamage(damage, messageMode, { isCritical = false } = {}) {
  const roll = new Roll(damage.formula, damage.data);
  if (isCritical) {
    roll.alter(2, 0);
  }
  return evaluateRoll(roll, messageMode);
}

/**
 * Damage dealt by an evaluated damage roll: its total, but never less than 1.
 * The roll itself is left untouched so it still shows what was rolled.
 * @param {Roll} damageRoll - evaluated damage roll
 * @return {number}
 */
function getDamageTotal(damageRoll) {
  return Math.max(MINIMUM_DAMAGE, damageRoll.total);
}
