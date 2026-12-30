/* global foundry, game */
import itemDescriptionSchema from "./templates/item-description-schema.mjs";
import { ACKS } from "../../config.mjs";
import { ROLL_TYPE } from "../../constants.mjs";
import { isCurrentSchema } from "../../migration/schema-version.mjs";
import SavingThrowsTemplate from "../actor/templates/saving-throws.mjs";
import ItemBaseData from "./item-base-data.mjs";
import { withoutEmptyTags } from "./templates/item-tags.mjs";
import createSaveChatButton from "./templates/save-chat-button.mjs";

/**
 * Ability / Proficiency Item Data Model
 */
export default class AbilityData extends ItemBaseData {
  /** @override */
  static DEFAULT_IMG = "systems/acks/assets/default/ability.png";

  /**
   * Define the data schema for documents of this type. The schema is populated the first time it is accessed and cached for future reuse.
   * @override
   * @return {{description: HTMLField, proficiencytype, favorite, requirements, roll, rollType, rollTarget, blindroll, save}}
   */
  static defineSchema() {
    const { BooleanField, NumberField, StringField } = foundry.data.fields;

    return {
      ...super.defineSchema(),
      // common item description
      ...itemDescriptionSchema(),
      // proficiency type (general / class)
      proficiencytype: new StringField({ choices: ACKS.proficiencyType, required: true, initial: "general" }),
      // is added to favorites
      favorite: new BooleanField({ initial: false }),
      // Ability / Proficiency requirements
      requirements: new StringField({ blank: true, initial: "" }),
      // Ability roll. Usually 1d20
      roll: new StringField({ blank: true, initial: "1d20" }),
      // Type of roll (=, ≥, ≤), used to check roll against roll target
      rollType: new StringField({ choices: ACKS.roll_type, required: false, initial: ROLL_TYPE.RESULT }),
      // Target for roll
      rollTarget: new NumberField({ initial: 0 }),
      // is this a blind GM roll?
      blindroll: new BooleanField({ initial: false }),
      // saving throw
      save: new StringField({ blank: true, initial: "" }),
    };
  }

  /**
   * @override
   * @return {TItemTag[]}
   */
  get tags() {
    const target = this.rollTarget ? `${ACKS.roll_type[this.rollType]}${this.rollTarget}` : "";
    return withoutEmptyTags([{ label: this.requirements }, { label: `${this.roll}${target}` }]);
  }

  /**
   * Roll the proficiency's formula, or post its chat card when it has none.
   * @override
   * @param {TItemRollOptions} [options]
   * @return {Promise<boolean>}
   */
  async use(options) {
    if (!this.roll) {
      return super.use(options);
    }
    await this.parent.rollFormula(options);
    return true;
  }

  /**
   * @override
   * @return {Promise<{description: string, buttons: object[], tags: TItemTag[]}>}
   */
  async prepareChatCardContext() {
    const context = await super.prepareChatCardContext();

    const saveButton = createSaveChatButton(this.save);
    if (saveButton) {
      context.buttons.push(saveButton);
    }
    if (this.roll) {
      context.buttons.push({
        action: "formula",
        actionParam: this.roll,
        label: `${game.i18n.localize("ACKS.Roll")} ${this.roll}${this.blindroll ? ` (${game.i18n.localize("ACKS.items.BlindRoll")})` : ""}`,
      });
    }

    return context;
  }

  /**
   * @inheritDoc
   * @override
   */
  static migrateData(source) {
    if (isCurrentSchema(source)) {
      return super.migrateData(source);
    }

    SavingThrowsTemplate.migrateSaveValue(source);

    return super.migrateData(source);
  }
}
