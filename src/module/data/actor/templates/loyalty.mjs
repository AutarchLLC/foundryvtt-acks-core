/* global foundry */

const { NumberField, SchemaField } = foundry.data.fields;

/** Lowest and highest Loyalty total. The base and the effects have no range of their own. */
export const LOYALTY_RANGE = Object.freeze({ min: -4, max: 4 });

/**
 * Loyalty of a Hireling (`system.retainer.loyalty`):
 * - `base`: the starting score plus permanent changes, edited on the sheet;
 * - `mod`: changed only by Active Effects (ADR 0010), 0 before them. Unlike the fields that ADR describes it is never
 *   stored, so a stale value can't be left behind.
 *
 * The total also needs the Employer, who may be prepared later, so it is worked out when read, see
 * {@link ActorBaseData#loyaltyTotal}.
 * @return {SchemaField}
 */
export function loyaltyField() {
  return new SchemaField({
    base: new NumberField({ required: true, nullable: false, integer: true, initial: 0 }),
    mod: new NumberField({
      required: true,
      nullable: false,
      integer: true,
      initial: 0,
      persisted: false,
      label: "ACKS.loyalty.mod",
    }),
  });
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
