/* global foundry */
import { ENCOUNTER_ENTRY_KEYS, ENCOUNTER_PLACE, ENCOUNTER_SETTING } from "../../../constants.mjs";

/**
 * One Encounter Entry: a Collective Noun and a Number Encountered, which counts creatures or, with `entryRef`, copies
 * of another Encounter Entry. It exists only when `number` is filled in.
 * @return {SchemaField}
 */
function encounterEntryField() {
  const { SchemaField, StringField } = foundry.data.fields;
  return new SchemaField({
    collectiveNoun: new StringField({ required: true, blank: true, initial: "" }),
    // Foundry dice formula; checked when rolled
    number: new StringField({ required: true, blank: true, initial: "" }),
    // key of another Encounter Entry ("wilderness.outside", …), or empty to count creatures
    entryRef: new StringField({ required: true, blank: true, initial: "", choices: [...ENCOUNTER_ENTRY_KEYS] }),
  });
}

/**
 * A Dungeon or Wilderness Encounter: one Encounter Entry for away from the Lair, one for inside it.
 * @return {SchemaField}
 */
function encounterSettingField() {
  const { SchemaField } = foundry.data.fields;
  return new SchemaField({
    [ENCOUNTER_PLACE.OUTSIDE]: encounterEntryField(),
    [ENCOUNTER_PLACE.LAIR]: encounterEntryField(),
  });
}

/**
 * A monster's Lair Chance, its XP Value and its Dungeon and Wilderness Encounters (#299). See GLOSSARY.md → Encounters
 * and docs/adr/0005-encounter-entries-count-each-other.md.
 * @return {{encounter: SchemaField}}
 */
export function encounterField() {
  const { NumberField, SchemaField } = foundry.data.fields;
  return {
    encounter: new SchemaField({
      // percent; null = "None", counts as 0%
      lairChance: new NumberField({ required: true, nullable: true, integer: true, min: 0, max: 100, initial: null }),
      // XP Value of one such creature; null = "—", worth none
      xpValue: new NumberField({ required: true, nullable: true, integer: true, min: 0, initial: null }),
      [ENCOUNTER_SETTING.DUNGEON]: encounterSettingField(),
      [ENCOUNTER_SETTING.WILDERNESS]: encounterSettingField(),
    }),
  };
}

/**
 * Whether an Encounter Entry exists: it has a Number Encountered.
 * @param {TEncounterEntry|undefined} entry
 * @return {boolean}
 */
export function encounterEntryExists(entry) {
  return !!entry?.number?.trim();
}

/**
 * Whether making the entry at `fromKey` count the entry at `toKey` would close a loop: following references from
 * `toKey` leads back to `fromKey` (or `toKey` is `fromKey`). The entry at `fromKey`'s own current reference is ignored.
 * @param {TEncounter} encounter
 * @param {string} fromKey
 * @param {string} toKey
 * @return {boolean}
 */
export function wouldCloseLoop(encounter, fromKey, toKey) {
  const seen = new Set();
  let key = toKey;
  while (key) {
    if (key === fromKey || seen.has(key)) return true;
    seen.add(key);
    key = foundry.utils.getProperty(encounter, key)?.entryRef;
  }
  return false;
}

/**
 * Entries the entry at `key` may count: every other entry that exists and would not close a loop.
 * @param {TEncounter} encounter
 * @param {string} key
 * @return {string[]}
 */
export function referenceableEntries(encounter, key) {
  return ENCOUNTER_ENTRY_KEYS.filter(
    (other) =>
      other !== key &&
      encounterEntryExists(foundry.utils.getProperty(encounter, other)) &&
      !wouldCloseLoop(encounter, key, other),
  );
}
