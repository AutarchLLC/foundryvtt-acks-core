import MigrationBase from "../runner/migration-base.mjs";
import MigrationUtil from "../migration-util.mjs";
import { ITEM_TYPE } from "../../constants.mjs";

/**
 * Deletes the stored `totalvalue` and `unitweight` of Money (#261). The total value is now derived from the coins, and
 * nothing ever read the unit weight.
 *
 * No in-memory `migrateData()` equivalent: schema cleaning already drops both keys from loaded documents.
 */
export class Migration23MoneyDerivedValue extends MigrationBase {
  static version = 23;

  /**
   * @override
   * @inheritDoc
   */
  async updateItem(source) {
    if (source.type !== ITEM_TYPE.MONEY) return;
    MigrationUtil.markPropertyForDeletion(source.system, "totalvalue");
    MigrationUtil.markPropertyForDeletion(source.system, "unitweight");
  }
}
