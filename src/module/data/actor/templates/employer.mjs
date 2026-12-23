/* global foundry */

const { ForeignDocumentField } = foundry.data.fields;

/**
 * The Employer of a Hireling (docs/adr/0012). Stored as an actor id; reads as the Actor, or null when it is not in the
 * world.
 * @return {ForeignDocumentField}
 */
export function employerField() {
  return new ForeignDocumentField(foundry.documents.BaseActor, { initial: null });
}

/**
 * Turn a stored Employer that is not a document id (an empty or malformed one) into null, in place (#342). Acts only
 * on a primitive value, so partial update data, an Actor or an update operator pass through.
 * @param {object} source  Actor system source data. Mutated.
 */
export function migrateEmployerId(source) {
  const id = source?.retainer?.managerid;
  if (id === undefined || id === null || typeof id === "object") return;
  if (!foundry.data.validators.isValidId(id)) source.retainer.managerid = null;
}
