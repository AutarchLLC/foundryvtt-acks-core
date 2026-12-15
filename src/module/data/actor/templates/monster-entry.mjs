/* global foundry */

/**
 * Sections of a Monster Entry, in book order (see GLOSSARY.md).
 * @type {ReadonlyArray<string>}
 */
export const MONSTER_ENTRY_SECTIONS = Object.freeze([
  "description",
  "combat",
  "ecology",
  "spoils",
  "encounter",
  "lore",
  "notes",
]);

/**
 * Monster Entry: the prose after a monster's stat block, one rich-text field per section, all empty by default.
 * Lives in `system.details`. Not named `entry`, which means Encounter Entry in the stat-block code.
 * @return {SchemaField}
 */
export function monsterEntryField() {
  const { HTMLField, SchemaField } = foundry.data.fields;
  return new SchemaField(
    Object.fromEntries(
      MONSTER_ENTRY_SECTIONS.map((section) => [section, new HTMLField({ required: true, blank: true, initial: "" })]),
    ),
  );
}

/**
 * Move a monster's old biography `details.biography` into the Notes section of its Monster Entry (#322), after any
 * Notes already there. Does nothing when `details` has no `biography` key (an update diff, migrated data), and adds
 * only `monsterEntry.notes` to partial data such as a token delta. Does not delete `biography`: the migration marks
 * it for deletion, `migrateData()` deletes it.
 * @param {object} source  Monster system data. Mutated.
 * @return {boolean} whether `details.biography` was there to move
 */
export function migrateBiographyToEntryNotes(source) {
  const details = source?.details;
  if (foundry.utils.getType(details) !== "Object" || !("biography" in details)) return false;

  const biography = typeof details.biography === "string" ? details.biography : "";
  if (biography.trim()) {
    const notes = details.monsterEntry?.notes;
    const existing = typeof notes === "string" ? notes : "";
    foundry.utils.setProperty(details, "monsterEntry.notes", existing.trim() ? existing + biography : biography);
  }
  return true;
}
