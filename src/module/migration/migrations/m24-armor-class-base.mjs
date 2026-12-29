import MigrationBase from "../runner/migration-base.mjs";
import MigrationUtil from "../migration-util.mjs";
import ActorCommonTemplate from "../../data/actor/templates/actor-common-template.mjs";
import { ACTOR_TYPE } from "../../constants.mjs";

/** The effect change key of the old AC, and the field effects applied before the total change now. */
const OLD_KEY = "system.ac.value";
const NEW_KEY = "system.ac.base";

/**
 * Keeps the Armor Class total out of the stored data (#316). A monster's stored `ac.value`, its stat block AC, becomes
 * `ac.base`. A character's was always ignored, so it is dropped. `ac.value` is now the derived total on both.
 *
 * Effects that changed `ac.value` before the total was derived, on actors and on items, now change the base. Those of
 * the final phase act on the total and stay.
 *
 * The conversion of the number also runs in memory in `MonsterData.migrateData()`.
 */
export class Migration24ArmorClassBase extends MigrationBase {
  static version = 24;

  /**
   * @override
   * @inheritDoc
   */
  async updateActor(source) {
    if (source.type !== ACTOR_TYPE.PC) {
      ActorCommonTemplate.migrateAcValueToBase(source.system, { stored: true });
    }
    MigrationUtil.markPropertyForDeletion(source.system, "ac.value");
    MigrationUtil.retargetEffects(source.effects, OLD_KEY, NEW_KEY, { phase: "initial" });
  }

  /**
   * @override
   * @inheritDoc
   */
  async updateItem(source) {
    MigrationUtil.retargetEffects(source.effects, OLD_KEY, NEW_KEY, { phase: "initial" });
  }
}
