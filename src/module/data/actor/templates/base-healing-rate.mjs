/* global foundry, game, Roll */
import RollFormulaField from "../fields/roll-formula-field.mjs";

const { NumberField, SchemaField, StringField } = foundry.data.fields;

/** The Base Healing Rate of every creature under the standard rule. */
export const DEFAULT_BASE_HEALING_RATE = "1d3";

/**
 * Proportional Healing (JJ 401): the Base Healing Rate by maximum Hit Points. The entry with the highest threshold not
 * above max HP applies; the first one at 0 or below.
 */
const PROPORTIONAL_HEALING = Object.freeze([
  [4, "1d3"],
  [10, "1d4"],
  [17, "1d6"],
  [24, "1d8"],
  [30, "1d10"],
  [37, "2d6"],
  [50, "2d8"],
  [64, "2d10"],
  [77, "2d12"],
  [90, "3d10"],
  [111, "4d10"],
  [141, "5d10"],
  [171, "6d10"],
]);

/** Below the first threshold of {@link PROPORTIONAL_HEALING}. */
const LOWEST_PROPORTIONAL_HEALING = "1d2";

/** From the last threshold of {@link PROPORTIONAL_HEALING} on, every full 30 max HP adds a d10. */
const EXTRA_D10_FROM = 171;
const EXTRA_D10_EVERY = 30;

/**
 * Base Healing Rate of a creature (`system.hp.bhr`):
 * - `manual`: the formula set by hand, used while Proportional Healing is off;
 * - `mod.multiplier`, `mod.flat`: changed only by Active Effects (ADR 0010), under either rule.
 *
 * Derived, see {@link prepareBaseHealingRate}: `proportional`, from max HP; `value`, the formula in effect.
 * @return {SchemaField}
 */
export function baseHealingRateField() {
  return new SchemaField({
    manual: new RollFormulaField({ required: true, nullable: false, blank: false, initial: DEFAULT_BASE_HEALING_RATE }),
    proportional: new StringField({ required: true, initial: LOWEST_PROPORTIONAL_HEALING, persisted: false }),
    value: new StringField({ required: true, initial: DEFAULT_BASE_HEALING_RATE, persisted: false }),
    mod: new SchemaField({
      multiplier: new NumberField({
        required: true,
        nullable: false,
        initial: 1,
        label: "ACKS.bhr.mod.multiplier",
      }),
      flat: new NumberField({ required: true, nullable: false, initial: 0, label: "ACKS.bhr.mod.flat" }),
    }),
  });
}

/**
 * Whether the world uses the Proportional Healing optional rule.
 * @return {boolean}
 */
export function isProportionalHealing() {
  return Boolean(game.settings.get("acks", "proportionalHealing"));
}

/**
 * The Proportional Healing Base Healing Rate (JJ 401) for a maximum Hit Points value.
 * @param {number} maxHP
 * @return {string}
 */
function proportionalHealingRate(maxHP) {
  if (maxHP >= EXTRA_D10_FROM) {
    return `${6 + Math.floor((maxHP - EXTRA_D10_FROM) / EXTRA_D10_EVERY)}d10`;
  }
  let rate = LOWEST_PROPORTIONAL_HEALING;
  for (const [threshold, formula] of PROPORTIONAL_HEALING) {
    if (maxHP >= threshold) rate = formula;
  }
  return rate;
}

/**
 * A formula with the Base Healing Rate modifiers applied: `floor(formula × multiplier) + flat`, never below 0.
 * Without modifiers the formula is returned as it is.
 * @param {string} formula
 * @param {{multiplier: number, flat: number}} mod
 * @return {string}
 */
function applyModifiers(formula, { multiplier, flat }) {
  const factor = Math.max(0, Number(multiplier) || 0);
  const bonus = Number(flat) || 0;
  if (factor === 1 && bonus === 0) return formula;
  let result = formula;
  if (factor !== 1) {
    const term = /^\d*d\d+$/i.test(formula) ? formula : `(${formula})`;
    result = Number.isInteger(factor) ? `${term} * ${factor}` : `floor(${term} * ${factor})`;
  }
  if (bonus > 0) result = `${result} + ${bonus}`;
  if (bonus < 0) result = `max(${result} - ${-bonus}, 0)`;
  return result;
}

/**
 * Derive `proportional` and `value` of a creature's Base Healing Rate, after Active Effects are applied, so effects on
 * max HP count.
 * @param {object} hp  Prepared `system.hp`
 */
export function prepareBaseHealingRate(hp) {
  const bhr = hp.bhr;
  bhr.proportional = proportionalHealingRate(Number(hp.max) || 0);
  const formula = isProportionalHealing() ? bhr.proportional : bhr.manual || DEFAULT_BASE_HEALING_RATE;
  bhr.value = applyModifiers(formula, bhr.mod);
}

/**
 * Turn an old Base Healing Rate string `hp.bhr` into the structured one, in place. Acts only when `hp.bhr` is still a
 * string, so partial update data passes through.
 * @param {object} source  Actor system source data
 * @param {object} [options]
 * @param {boolean} [options.reset=false]  Drop the old formula for the default one (characters, whose stored value
 *   the old code wrote by itself)
 * @return {boolean} whether anything changed
 */
export function migrateBaseHealingRate(source, { reset = false } = {}) {
  const old = source?.hp?.bhr;
  if (typeof old !== "string") return false;
  const keep = !reset && old.trim() && Roll.validate(old);
  source.hp.bhr = { manual: keep ? old.trim() : DEFAULT_BASE_HEALING_RATE };
  return true;
}
