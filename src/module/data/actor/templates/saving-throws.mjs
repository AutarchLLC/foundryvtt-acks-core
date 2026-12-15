/* global foundry */
import { SAVING_THROW } from "../../../constants.mjs";

const { NumberField, SchemaField } = foundry.data.fields;

export default class SavingThrowsTemplate {
  /**
   * Saving Throws: per category, the target value and a Saving Throw Modifier set by Active Effects (ADR 0010)
   * @return {{saves: *}}
   */
  static get saves() {
    const category = (key, initial) =>
      new SchemaField({
        value: new NumberField({ required: true, initial }),
        mod: new NumberField({ required: true, nullable: false, initial: 0, label: `ACKS.saves.${key}.mod` }),
      });
    return {
      saves: new SchemaField({
        paralysis: category(SAVING_THROW.PARALYSIS, 13),
        death: category(SAVING_THROW.DEATH, 14),
        blast: category(SAVING_THROW.BLAST, 15),
        implements: category(SAVING_THROW.IMPLEMENTS, 16),
        spell: category(SAVING_THROW.SPELL, 17),
      }),
    };
  }

  /**
   * Saving Throw Modifier to all categories, configured via Actor Tweaks
   * @return {{save: *}}
   */
  static get save() {
    return {
      save: new SchemaField({
        mod: new NumberField({ initial: 0, label: "ACKS.saves.all.mod" }),
      }),
    };
  }

  /**
   * @param {object} source  The candidate source data from which the model will be constructed.
   */
  static migrateWandToImplements(source) {
    if (source.saves?.wand !== undefined && source.saves?.implements === undefined) {
      source.saves.implements = source.saves.wand;
    }
  }

  /**
   * @param {object} source  The candidate source data from which the model will be constructed.
   */
  static migrateBreathToBlast(source) {
    if (source.saves?.breath !== undefined && source.saves?.blast === undefined) {
      source.saves.blast = source.saves.breath;
    }
  }

  /**
   * @param {object} source  The candidate source data from which the model will be constructed.
   */
  static migrateSaveValue(source) {
    if (source?.save === "wand") {
      source.save = SAVING_THROW.IMPLEMENTS;
    } else if (source?.save === "breath") {
      source.save = SAVING_THROW.BLAST;
    }
  }
}
