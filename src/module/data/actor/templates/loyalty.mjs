/* global foundry */
import { scoreFields } from "./score.mjs";

const { EmbeddedDataField } = foundry.data.fields;

/**
 * Loyalty of a Hireling (`system.retainer.loyalty`):
 * - `base`: the starting score plus permanent changes, edited on the sheet;
 * - `mod`: changed only by Active Effects (ADR 0010), 0 before them. Unlike the fields that ADR describes it is never
 *   stored, so a stale value can't be left behind;
 * - `value`: the total, see {@link LoyaltyData#value}.
 */
export class LoyaltyData extends foundry.abstract.DataModel {
  /** @override */
  static defineSchema() {
    return scoreFields({ integer: true, modPersisted: false, modLabel: "ACKS.loyalty.mod", valueField: false });
  }

  /**
   * The Loyalty total: the base, the Active Effects' modifier and the Employer's CHA modifier. Worked out on every read,
   * because the Employer may be prepared after its Hireling.
   *
   * The rulebook limits Loyalty, but its wording is vague, so the system sets no limit and leaves it to the Judge.
   * @type {number}
   */
  get value() {
    return this.base + this.mod + this.employerModifier;
  }

  /**
   * CHA modifier of the Hireling's Employer, 0 without one in the world.
   * @type {number}
   */
  get employerModifier() {
    // the parent is the Hireling's system data
    return this.parent.retainer.managerid?.system.scores.cha.mod ?? 0;
  }
}

/**
 * The schema field of a Hireling's Loyalty, see {@link LoyaltyData}.
 * @return {EmbeddedDataField}
 */
export function loyaltyField() {
  return new EmbeddedDataField(LoyaltyData);
}

/**
 * Turn a loyalty stored as one number into the base, in place (#345). Acts only on a number, so partial update data and
 * migrated data pass through. It does not know the Employer: the migration takes the CHA modifier out by itself.
 * @param {object} source  Actor system source data. Mutated.
 */
export function migrateLoyaltyToBase(source) {
  const loyalty = source?.retainer?.loyalty;
  if (typeof loyalty === "number") source.retainer.loyalty = { base: loyalty };
}
