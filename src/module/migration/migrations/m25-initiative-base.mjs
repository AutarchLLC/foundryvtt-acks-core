import MigrationBase from "../runner/migration-base.mjs";
import MigrationUtil from "../migration-util.mjs";
import ActorCommonTemplate from "../../data/actor/templates/actor-common-template.mjs";

/** The effect change key of the old typed modifier, and the field it is now. */
const OLD_KEY = "system.initiative.manual";
const NEW_KEY = "system.initiative.base";

/**
 * Renames the Initiative Modifier typed on the sheet from `initiative.manual` to `initiative.base`, the name the other
 * scores use (#389, ADR 0013). Effects that changed the old field, on actors and on items, now change the new one.
 *
 * The rename also runs in memory in the actor data models' `migrateData()`.
 */
export class Migration25InitiativeBase extends MigrationBase {
  static version = 25;

  /**
   * @override
   * @inheritDoc
   */
  async updateActor(source) {
    ActorCommonTemplate.migrateInitiativeManualToBase(source.system);
    MigrationUtil.markPropertyForDeletion(source.system, "initiative.manual");
    MigrationUtil.retargetEffects(source.effects, OLD_KEY, NEW_KEY);
  }

  /**
   * @override
   * @inheritDoc
   */
  async updateItem(source) {
    MigrationUtil.retargetEffects(source.effects, OLD_KEY, NEW_KEY);
  }
}
