import MigrationBase from "../runner/migration-base.mjs";
import MigrationUtil from "../migration-util.mjs";
import MonsterDetailsMigration from "../../data/actor/templates/monster-details.mjs";
import { ACTOR_TYPE } from "../../constants.mjs";

/**
 * Moves a monster's XP Value from `details.xp` to `encounter.xpValue` (#354). `details.xp` now holds the Experience the
 * monster has earned itself, like a character's, and starts from the defaults.
 *
 * The same conversion runs in memory in `MonsterData.migrateData()`.
 */
export class Migration19MonsterExperience extends MigrationBase {
  static version = 19;

  /**
   * @override
   * @inheritDoc
   */
  async updateActor(source) {
    if (source.type !== ACTOR_TYPE.MONSTER) return;
    if (MonsterDetailsMigration.migrateXpValue(source.system)) {
      MigrationUtil.markPropertyForDeletion(source.system, "details.xp");
    }
  }
}
