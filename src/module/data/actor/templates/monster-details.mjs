/* global foundry */
import { migrateAlignment } from "./alignment.mjs";

/**
 * Migrations of a monster's `system.details` and old Number Appearing to the fields of #299 and #354. Each converts
 * stored data in place, does nothing when the old shape is absent (an update diff, a token delta, migrated data), and
 * does not delete the old keys: the migration marks them for deletion, `migrateData()` deletes them.
 */
export default class MonsterDetailsMigration {
  /**
   * Every conversion of Migration 12 for a monster: Number Appearing, treasure link, XP Value and free-text Alignment
   * (kept in the biography). Used by both the migration and `MonsterData.migrateData()`.
   * @param {object} source  Monster system data
   */
  static migrateEncounterCharacteristics(source) {
    MonsterDetailsMigration.migrateAppearing(source);
    MonsterDetailsMigration.migrateTreasure(source);
    MonsterDetailsMigration.migrateXp(source);
    migrateAlignment(source?.details, "biography");
  }

  /**
   * Old Number Appearing `details.appearing.d` / `.w` → the Number Encountered of the outside Dungeon / Wilderness
   * Encounter Entry. "0" meant none, so it becomes empty.
   * @param {object} source  Monster system data
   */
  static migrateAppearing(source) {
    const appearing = source?.details?.appearing;
    if (foundry.utils.getType(appearing) !== "Object") return;
    for (const [key, setting] of [
      ["d", "dungeon"],
      ["w", "wilderness"],
    ]) {
      if (!(key in appearing)) continue;
      const text = appearing[key] === null || appearing[key] === undefined ? "" : String(appearing[key]).trim();
      const path = `encounter.${setting}.outside.number`;
      if (foundry.utils.getProperty(source, path) === undefined) {
        foundry.utils.setProperty(source, path, text === "0" ? "" : text);
      }
    }
  }

  /**
   * Old treasure link `details.treasure.table` (an `@UUID[…]{label}` link) → one Treasure Type named after the link
   * label, keeping the link if it points at a RollTable. Text that is not a link becomes the name.
   * @param {object} source  Monster system data
   */
  static migrateTreasure(source) {
    const details = source?.details;
    const treasure = details?.treasure;
    if (foundry.utils.getType(treasure) !== "Object" || details.treasureTypes !== undefined) return;
    const text = typeof treasure.table === "string" ? treasure.table.trim() : "";
    const type = typeof treasure.type === "string" ? treasure.type.trim() : "";
    if (!text && !type) {
      details.treasureTypes = [];
      return;
    }

    const match = text.match(/^@(UUID|Compendium)\[([^\]]+)\](?:\{([^}]*)\})?$/);
    let name = text || type;
    let table = null;
    if (match) {
      const uuid = match[1] === "Compendium" ? `Compendium.${match[2]}` : match[2];
      name = match[3]?.trim() || type;
      const parsed = foundry.utils.parseUuid(uuid);
      const valid = parsed?.type === "RollTable" && foundry.data.validators.isValidId(parsed.documentId);
      table = valid ? uuid : null;
    }
    details.treasureTypes = [{ name, note: "", table }];
  }

  /**
   * XP Value: a whole number ≥ 0 is kept (0 included), a string holding one is converted, anything else becomes
   * empty (null). An object is left alone: it is the Experience of Migration 19, and an update diff that carries it
   * has no schema version to tell.
   * @param {object} source  Monster system data
   */
  static migrateXp(source) {
    const details = source?.details;
    if (foundry.utils.getType(details) !== "Object" || !("xp" in details) || details.xp === null) return;
    if (typeof details.xp === "object") return;
    const value = typeof details.xp === "string" && details.xp.trim() ? Number(details.xp) : details.xp;
    details.xp = Number.isInteger(value) && value >= 0 ? value : null;
  }

  /**
   * Migration 19: XP Value `details.xp` (a number, or null for none) → `encounter.xpValue`. Does nothing when `xp` is
   * absent or already the Experience object. It replaces an `encounter.xpValue` already there: a token's unconverted delta is
   * merged over its converted base actor, and the delta's own value must win.
   * @param {object} source  Monster system data
   * @return {boolean} whether `details.xp` held an XP Value, and must now be deleted
   */
  static migrateXpValue(source) {
    const xp = source?.details?.xp;
    if (xp !== null && typeof xp !== "number") return false;
    foundry.utils.setProperty(source, "encounter.xpValue", xp);
    return true;
  }
}
