/* global foundry */
import { ITEM_TYPE } from "../../../constants.mjs";

/** The marker colors new weapons and abilities had: they don't group anything. */
const DEFAULT_PATTERNS = ["white", "transparent", "", undefined, null];

/**
 * Attack Routines of a creature (`system.attackRoutines`, #338), see GLOSSARY.md → Attacks:
 * - `list`: the routines, in order. An entry's `itemId` is one of the actor's own items, or null for the weapon slot:
 *   any weapon the creature has that is not a Natural Weapon;
 * - `active`: id of the routine in use this round, or null;
 * - `used`: attacks already made with the active routine, one number per entry.
 *
 * Read and change them through `attack-routine/attack-routine.mjs`.
 * @return {{attackRoutines: SchemaField}}
 */
export function attackRoutinesField() {
  const { ArrayField, DocumentIdField, NumberField, SchemaField, StringField } = foundry.data.fields;
  return {
    attackRoutines: new SchemaField({
      list: new ArrayField(
        new SchemaField({
          id: new DocumentIdField({ nullable: false, readonly: false, initial: () => foundry.utils.randomID() }),
          // optional; the sheet always shows a summary of the entries
          name: new StringField({ required: true, blank: true, initial: "" }),
          entries: new ArrayField(
            new SchemaField({
              itemId: new DocumentIdField({ readonly: false, initial: null }),
              count: new NumberField({ required: true, nullable: false, integer: true, min: 1, initial: 1 }),
            }),
          ),
        }),
      ),
      active: new DocumentIdField({ readonly: false, initial: null }),
      used: new ArrayField(new NumberField({ required: true, nullable: false, integer: true, min: 0, initial: 0 })),
    }),
  };
}

/**
 * Work out Attack Routines from the marker color and the attack counter that weapons had before #338. Weapons that
 * share a color were used together, so they become one routine. The default colors group nothing: there each weapon is
 * a routine of its own. A single attack needs no routine.
 * @param {object[]} items  Stored items of a monster
 * @return {{id: string, name: string, entries: {itemId: string, count: number}[]}[]}
 */
export function attackRoutinesFromPatterns(items) {
  const groups = new Map();
  for (const { _id, type, system } of items ?? []) {
    const count = Math.floor(Number(system?.counter?.max));
    if (type !== ITEM_TYPE.WEAPON || !(count >= 1)) continue;
    const key = DEFAULT_PATTERNS.includes(system.pattern) ? _id : `color:${system.pattern}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ itemId: _id, count });
  }
  return [...groups.values()]
    .filter((entries) => entries.reduce((sum, { count }) => sum + count, 0) > 1)
    .map((entries) => ({ id: foundry.utils.randomID(), name: "", entries }));
}
