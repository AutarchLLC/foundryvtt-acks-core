/* global foundry */

const { NumberField } = foundry.data.fields;

/** A readable wage: digits, commas only as thousands separators, a decimal part, and an optional "gp". */
const WAGE_PATTERN = /^((?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?)\s*(?:gp)?$/i;

/**
 * Wage: what one Hireling is paid per month, in gold pieces. Zero or more, fractions allowed.
 * @return {NumberField}
 */
export function wageField() {
  return new NumberField({ required: true, nullable: false, min: 0, initial: 0 });
}

/**
 * Turn a wage stored as text into a number of gold pieces, in place (#341): "10", "12.5", "1,000" and "10 gp" become
 * that number, anything else 0. Acts only on a text wage, so partial update data and migrated data pass through.
 * @param {object} source  Actor system source data. Mutated.
 * @return {string|null} the old text if it was not empty and could not be read as a wage, otherwise null
 */
export function migrateWageText(source) {
  const text = source?.retainer?.wage;
  if (typeof text !== "string") return null;

  const amount = text.trim().match(WAGE_PATTERN)?.[1];
  source.retainer.wage = amount ? Number(amount.replaceAll(",", "")) : 0;
  return amount || !text.trim() ? null : text;
}
