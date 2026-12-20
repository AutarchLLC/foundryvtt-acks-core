import MigrationBase from "../runner/migration-base.mjs";
import MigrationUtil from "../migration-util.mjs";
import { migrateBaseHealingRate } from "../../data/actor/templates/base-healing-rate.mjs";
import { ACTOR_TYPE } from "../../constants.mjs";

/**
 * Turns every actor's Base Healing Rate string `hp.bhr` into the structured Base Healing Rate (#333).
 *
 * A character's stored string was written by the old code, which derived it from max HP, so it is dropped for the
 * default hand-set 1d3, and its copy `fight.healingrate` is deleted. A monster's was typed by hand, so it becomes the
 * hand-set formula. The same conversion runs in memory in each actor data model's `migrateData()`.
 */
export class Migration15BaseHealingRate extends MigrationBase {
  static version = 15;

  /**
   * @override
   * @inheritDoc
   */
  async updateActor(source) {
    const isCharacter = source.type === ACTOR_TYPE.PC;
    migrateBaseHealingRate(source.system, { reset: isCharacter });
    if (isCharacter) MigrationUtil.markPropertyForDeletion(source.system, "fight.healingrate");
  }
}
