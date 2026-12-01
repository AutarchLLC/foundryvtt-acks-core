import MigrationBase from "../runner/migration-base.mjs";
import MigrationUtil from "../migration-util.mjs";
import MonsterDetailsMigration from "../../data/actor/templates/monster-details.mjs";
import { migrateAlignment } from "../../data/actor/templates/alignment.mjs";
import { ACTOR_TYPE } from "../../constants.mjs";

/**
 * Moves a monster's encounter characteristics to the fields of #299 and gives every actor one of three Alignments.
 *
 * - Monsters: Number Appearing `details.appearing.d` / `.w` → `encounter.dungeon.outside.number` /
 *   `encounter.wilderness.outside.number` ("0" → empty); the treasure link `details.treasure.table` → one Treasure
 *   Type; `details.xp` → a whole number or empty. Free-text Alignment that is not one of the three is kept in the
 *   biography.
 * - Characters: free-text Alignment that is not one of the three is kept in their notes.
 *
 * Deletes `details.appearing` and `details.treasure`. The same conversion runs in memory in each actor data model's
 * `migrateData()`.
 */
export class Migration12EncounterCharacteristics extends MigrationBase {
  static version = 12;

  /**
   * @override
   * @inheritDoc
   */
  async updateActor(source) {
    const system = source.system;
    if (!system) return;

    if (source.type === ACTOR_TYPE.MONSTER) {
      MonsterDetailsMigration.migrateEncounterCharacteristics(system);
      MigrationUtil.markPropertyForDeletion(system, "details.appearing");
      MigrationUtil.markPropertyForDeletion(system, "details.treasure");
    } else if (source.type === ACTOR_TYPE.PC) {
      migrateAlignment(system.details, "notes");
    }
  }
}
