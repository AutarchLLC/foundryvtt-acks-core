import MigrationBase from "../runner/migration-base.mjs";
import MigrationUtil from "../migration-util.mjs";
import { migrateBiographyToEntryNotes } from "../../data/actor/templates/monster-entry.mjs";
import { ACTOR_TYPE } from "../../constants.mjs";

/**
 * Moves a monster's old Notes tab text `details.biography` into the Notes section of its Monster Entry (#322),
 * after any Notes already there, and deletes `details.biography`. Runs after Migrations 11 and 12, which keep old
 * Speeds and Alignments in the biography, so that text moves too. Characters keep their Biography.
 *
 * The same move runs in memory in `MonsterData.migrateData()`.
 */
export class Migration14MonsterEntry extends MigrationBase {
  static version = 14;

  /**
   * @override
   * @inheritDoc
   */
  async updateActor(source) {
    if (source.type !== ACTOR_TYPE.MONSTER) return;
    if (migrateBiographyToEntryNotes(source.system)) {
      MigrationUtil.markPropertyForDeletion(source.system, "details.biography");
    }
  }
}
