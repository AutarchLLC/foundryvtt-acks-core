import MigrationBase from "../runner/migration-base.mjs";
import MigrationUtil from "../migration-util.mjs";
import ActorCommonTemplate from "../../data/actor/templates/actor-common-template.mjs";

/**
 * Moves every actor's stored Initiative Modifier into the manual modifier typed on the sheet, and deletes the stored
 * initiative total, which is now derived (#335, ADR 0011).
 *
 * The old `initiative.mod` was set by hand in Actor Tweaks or on the monster header, so it becomes
 * `initiative.manual`, and `initiative.mod` is left to Active Effects at 0. Runs on world actors, unlinked token deltas
 * and world compendiums alike. The same move runs in memory in each actor data model's `migrateData()`.
 */
export class Migration16InitiativeManualModifier extends MigrationBase {
  static version = 16;

  /**
   * @override
   * @inheritDoc
   */
  async updateActor(source) {
    ActorCommonTemplate.migrateInitiativeToManual(source.system, { requireTotal: false });
    MigrationUtil.markPropertyForDeletion(source.system, "initiative.value");
  }
}
