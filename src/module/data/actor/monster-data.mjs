/* global foundry, CONST */
import ActorCommonTemplate from "./templates/actor-common-template.mjs";
import actorSpellcasterSchema from "./templates/actor-spellcaster-schema.mjs";
import ActorBaseData from "./actor-base-data.mjs";
import SavingThrowsTemplate from "./templates/saving-throws.mjs";
import AttackModifiers from "./templates/attack-modifiers.mjs";
import { creatureTypesField } from "./templates/creature-types.mjs";
import { secondaryCharacteristicsFields } from "./templates/secondary-characteristics.mjs";
import { encounterField } from "./templates/encounter.mjs";
import { alignmentField } from "./templates/alignment.mjs";
import MonsterDetailsMigration from "./templates/monster-details.mjs";
import { isCurrentSchema } from "../../migration/schema-version.mjs";
import { MovementData } from "./fields/movement-field.mjs";
import { ENCUMBRANCE_LEVEL } from "../../constants.mjs";

/**
 * Monster Data Model
 *
 * Derived properties (not part of the stored schema):
 * @property {ENCUMBRANCE_LEVEL} encumbrance.level  Always Unencumbered: monsters carry nothing yet (#288)
 */
export default class MonsterData extends ActorBaseData {
  /**
   * Define the data schema for documents of this type. The schema is populated the first time it is accessed and cached for future reuse.
   * @override
   * @return {{size, bodyWeight6, encumbrance, intelligence, carnivore, supplyCost, battleRating, training, lifespan, untrainedValue, trainedValues, encounter, retainer, hp, ac, damage, attack, saves, save, movement, initiative, surprise, spells, details, attacks}}
   */
  static defineSchema() {
    const { ArrayField, DocumentUUIDField, NumberField, SchemaField, StringField } = foundry.data.fields;

    return {
      ...super.defineSchema(),
      // common actor template
      // Creature Types, set on the sheet
      ...creatureTypesField(),
      ...ActorCommonTemplate.size,
      ...ActorCommonTemplate.bodyWeight6,
      ...ActorCommonTemplate.encumbrance(),
      ...ActorCommonTemplate.retainer,
      ...ActorCommonTemplate.hp,
      ...ActorCommonTemplate.ac,
      ...ActorCommonTemplate.damage,
      ...ActorCommonTemplate.attack,
      ...ActorCommonTemplate.movement,
      ...ActorCommonTemplate.initiative,
      ...ActorCommonTemplate.surprise,
      // Saving Throws
      ...SavingThrowsTemplate.saves,
      ...SavingThrowsTemplate.save,

      // Secondary characteristics: Intelligence, Lifespan, Training, values…
      ...secondaryCharacteristicsFields(),

      // Lair Chance, Dungeon and Wilderness Encounters
      ...encounterField(),

      // spellcaster actor template
      ...actorSpellcasterSchema(),
      // monster details
      details: new SchemaField({
        // biography rich text - notes tab for monster
        // TODO: maybe use HTMLField? rename?
        biography: new StringField({ blank: true, initial: "" }),
        alignment: alignmentField(),
        // XP Value of one such creature; null = "—", worth none
        xp: new NumberField({ required: true, nullable: true, integer: true, min: 0, initial: null }),
        // Treasure Types, as the stat block prints them; nothing is rolled from them automatically
        treasureTypes: new ArrayField(
          new SchemaField({
            // free text, usually a letter such as "J"
            name: new StringField({ required: true, blank: true, initial: "" }),
            note: new StringField({ required: true, blank: true, initial: "" }),
            // RollTable to roll it on
            table: new DocumentUUIDField({ type: "RollTable" }),
          }),
          { required: true, initial: [] },
        ),
        // monster morale score, ranges from -6 to +4 (MM 12)
        morale: new NumberField({ integer: true, min: -6, max: 4, initial: 0 }),
      }),
      // TODO: not used, remove?
      attacks: new StringField({ blank: true, initial: "" }),
    };
  }

  /**
   * Monsters carry nothing yet, so they are always Unencumbered.
   * @override
   * @protected
   */
  _prepareTypeData() {
    this.encumbrance.level = ENCUMBRANCE_LEVEL.UNENCUMBERED;
  }

  //region ATTACKS

  /**
   * Attack throw modifiers from this monster. Monsters do not store Attributes yet (#302), so only Actor Tweaks apply.
   * @param {ATTACK_TYPE} attackType
   * @return {TNumValueWithLabel[]}
   */
  getAttackThrowModifiers(attackType) {
    return AttackModifiers.getAttackThrowModifiers(this, attackType);
  }

  /**
   * Damage modifiers from this monster. Monsters do not store Attributes yet (#302), so only Actor Tweaks apply.
   * @param {ATTACK_TYPE} attackType
   * @return {TNumValueWithLabel[]}
   */
  getDamageModifiers(attackType) {
    return AttackModifiers.getDamageModifiers(this, attackType);
  }

  //endregion ATTACKS

  /**
   * @override
   * @inheritDoc
   */
  static migrateData(source) {
    if (source?.details?.morale && foundry.utils.getType(source.details.morale) === "string") {
      source.details.morale = Number(source.details.morale) || 0;
    }

    if (isCurrentSchema(source)) {
      return super.migrateData(source);
    }

    SavingThrowsTemplate.migrateWandToImplements(source);
    SavingThrowsTemplate.migrateBreathToBlast(source);
    ActorCommonTemplate.migrateThac0ToAttack(source);
    ActorCommonTemplate.migrateAacToAc(source);
    // Migration 11: old movement fields → Speeds by Movement Mode
    MovementData.migrateInMemory(source, MovementData.migrateMonsterMovement);
    // Migration 12: Number Appearing, treasure link and free-text Alignment → encounter characteristics
    MonsterDetailsMigration.migrateEncounterCharacteristics(source);
    delete source.details?.appearing;
    delete source.details?.treasure;

    return super.migrateData(source);
  }

  /**
   * Pre-process a creation operation for a single Document instance. Pre-operation events only occur for the client
   * which requested the operation.
   *
   * Modifications to the pending Document instance must be performed using <b>updateSource</b>.
   *
   * @param {object} data The initial data object provided to the document creation request
   * @param {object} options Additional options which modify the creation request
   * @param {BaseUser} user The User requesting the document creation
   * @return {Promise<boolean|void>} Return false to exclude this Document from the creation operation
   * @protected
   * @override
   */
  async _preCreate(data, options, user) {
    const allowed = await super._preCreate(data, options, user);
    if (allowed === false) {
      return false;
    }

    // Default token prototype settings
    this.parent.updateSource({
      prototypeToken: {
        actorLink: false,
        disposition: CONST.TOKEN_DISPOSITIONS.HOSTILE,
        sight: { enabled: true },
        displayBars: CONST.TOKEN_DISPLAY_MODES.OWNER,
        displayName: CONST.TOKEN_DISPLAY_MODES.OWNER,
      },
    });
  }
}
