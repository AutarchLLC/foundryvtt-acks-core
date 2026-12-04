import MigrationBase from "../runner/migration-base.mjs";
import MigrationUtil from "../migration-util.mjs";
import { migrateHitDiceFormula } from "../../data/actor/templates/hit-dice.mjs";

/**
 * Turns every actor's Hit Dice formula `hp.hd` into structured Hit Dice `hitDice` (#312), read literally: "2d8+2"
 * becomes HD 2+2 and "1d4" HD 1 on a d4. A formula that is not `NdM±K` becomes HD 1 on a d8. Deletes `hp.hd`.
 *
 * Both actor types stored the formula, so the type is not checked: a token delta's source has no type. The same
 * conversion runs in memory in each actor data model's `migrateData()`.
 */
export class Migration13StructuredHitDice extends MigrationBase {
  static version = 13;

  /**
   * @override
   * @inheritDoc
   */
  async updateActor(source) {
    if (migrateHitDiceFormula(source.system)) {
      MigrationUtil.markPropertyForDeletion(source.system, "hp.hd");
    }
  }
}
