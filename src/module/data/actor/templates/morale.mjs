/* global foundry */
import { scoreFields } from "./score.mjs";

const { SchemaField } = foundry.data.fields;

/**
 * Morale of a creature (`system.details.morale`):
 * - `base`: the starting score or stat block value plus permanent changes, edited on the sheet; null means the creature
 *   has no Morale;
 * - `mod`: changed only by Active Effects (ADR 0010), 0 before them. Never stored, like the Loyalty modifier;
 * - `value`: the total, null without Morale, derived in {@link ActorBaseData#_prepareMorale} and never stored.
 * @return {SchemaField}
 */
export function moraleField() {
  return new SchemaField(
    scoreFields({ integer: true, baseNullable: true, modPersisted: false, modLabel: "ACKS.morale.mod" }),
  );
}

/**
 * Turn a morale stored as one value into the base, in place (#314). An empty morale (null or a blank text) becomes an
 * empty base, not the default one. Missing morale, partial update data and migrated data pass through.
 * @param {object} source  Actor system source data. Mutated.
 */
export function migrateMoraleToBase(source) {
  const morale = source?.details?.morale;
  if (morale === null || morale === "") source.details.morale = { base: null };
  else if (typeof morale === "number") source.details.morale = { base: morale };
  else if (typeof morale === "string") source.details.morale = { base: Number(morale) || 0 };
}
