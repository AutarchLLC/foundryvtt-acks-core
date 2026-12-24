import MigrationBase from "../runner/migration-base.mjs";
import MigrationUtil from "../migration-util.mjs";
import { migrateMoraleToBase } from "../../data/actor/templates/morale.mjs";

/** The effect change key of the old morale number, and the field effects change now. */
const OLD_KEY = "system.details.morale";
const NEW_KEY = "system.details.morale.mod";

/**
 * Splits morale into the base typed on the sheet and the modifier Active Effects change (#314). The stored number
 * becomes the base as it is, and an empty morale becomes an empty base: that creature has no Morale. Effects that
 * changed the old number, on actors and on items, now change the modifier.
 *
 * The conversion of the number also runs in memory in the actor data models' `migrateData()`.
 */
export class Migration21MoraleBase extends MigrationBase {
  static version = 21;

  /**
   * @override
   * @inheritDoc
   */
  async updateActor(source) {
    migrateMoraleToBase(source.system);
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
