/* global foundry, game */
import { ALIGNMENT, ALIGNMENT_CHOICES } from "../../../constants.mjs";

/**
 * Alignment: Lawful, Neutral or Chaotic; Neutral by default. Characters and monsters both have one.
 * @return {StringField}
 */
export function alignmentField() {
  const { StringField } = foundry.data.fields;
  return new StringField({ required: true, blank: false, choices: ALIGNMENT_CHOICES, initial: ALIGNMENT.NEUTRAL });
}

/**
 * Alignment read from free text: L/N/C or the full name, in any case. Anything else is not recognised.
 * @param {*} text
 * @return {ALIGNMENT|undefined}
 */
function parseAlignment(text) {
  const value = typeof text === "string" ? text.trim().toLowerCase() : "";
  return Object.values(ALIGNMENT).find((alignment) => value === alignment || value === alignment[0]);
}

/**
 * Convert a stored free-text Alignment to one of {@link ALIGNMENT} (#299). Text that is not an Alignment becomes
 * Neutral, and the original text is appended to the rich-text field `noteKey` of `details`, unless `details` lacks
 * that field (partial data such as a token delta, where it would replace the whole text).
 * Does nothing when the Alignment is already valid or absent, so it is safe on update diffs and repeated calls.
 * @param {object} details  `system.details` of an actor's stored data. Mutated.
 * @param {"biography"|"notes"} noteKey
 */
export function migrateAlignment(details, noteKey) {
  if (foundry.utils.getType(details) !== "Object" || !("alignment" in details)) return;
  const text = details.alignment;
  if (Object.values(ALIGNMENT).includes(text)) return;

  const alignment = parseAlignment(text);
  details.alignment = alignment ?? ALIGNMENT.NEUTRAL;
  const kept = typeof text === "string" ? text.trim() : "";
  if (alignment || !kept || typeof details[noteKey] !== "string") return;

  // Only what HTML needs: quotes and apostrophes stay readable in the stored text.
  const escape = (value) => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  const label = game.i18n?.has("ACKS.alignment.backup")
    ? game.i18n.localize("ACKS.alignment.backup")
    : "Alignment before migration";
  details[noteKey] += `<p>${escape(label)}: ${escape(kept)}</p>`;
}
