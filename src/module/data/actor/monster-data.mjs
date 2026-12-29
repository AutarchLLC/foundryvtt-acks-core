/* global foundry, CONST */
import ActorCommonTemplate from "./templates/actor-common-template.mjs";
import actorSpellcasterSchema from "./templates/actor-spellcaster-schema.mjs";
import ActorBaseData from "./actor-base-data.mjs";
import SavingThrowsTemplate from "./templates/saving-throws.mjs";
import AttackModifiers from "./templates/attack-modifiers.mjs";
import { creatureTypesField } from "./templates/creature-types.mjs";
import { attributesField } from "./templates/attributes.mjs";
import { secondaryCharacteristicsFields } from "./templates/secondary-characteristics.mjs";
import { attackRoutinesField } from "./templates/attack-routines.mjs";
import { encounterField } from "./templates/encounter.mjs";
import { alignmentField } from "./templates/alignment.mjs";
import MonsterDetailsMigration from "./templates/monster-details.mjs";
import { experienceField } from "./templates/experience.mjs";
import { hitDiceField, migrateHitDiceFormula } from "./templates/hit-dice.mjs";
import { sensesField } from "./templates/senses.mjs";
import { migrateBaseHealingRate } from "./templates/base-healing-rate.mjs";
import { migrateEmployerId } from "./templates/employer.mjs";
import { migrateLoyaltyToBase } from "./templates/loyalty.mjs";
import { migrateMoraleToBase, moraleField } from "./templates/morale.mjs";
import { migrateWageText } from "./templates/wage.mjs";
import { migrateBiographyToEntryNotes, monsterEntryField } from "./templates/monster-entry.mjs";
import { isCurrentSchema } from "../../migration/schema-version.mjs";
import { MovementData } from "./fields/movement-field.mjs";
import AcksDamageRoll from "../../roll/damage-roll.mjs";
import {
  ATTACK_TYPE,
  INTELLIGENCE,
  MONSTER_STRENGTH_DAMAGE_COLUMNS,
  MONSTER_STRENGTH_MODIFIERS,
} from "../../constants.mjs";

/**
 * Monster Data Model
 *
 * Derived properties (never stored):
 * @property {number} ac.value  Armor Class: the stat block AC `ac.base`, the DEX modifier and `ac.mod`
 */
export default class MonsterData extends ActorBaseData {
  /**
   * Define the data schema for documents of this type. The schema is populated the first time it is accessed and cached for future reuse.
   * @override
   * @return {{scores, showAttributes, canEarnXp, size, bodyWeight6, encumbrance, intelligence, carnivore, supplyCost, battleRating, training, lifespan, untrainedValue, trainedValues, encounter, attackRoutines, retainer, hp, ac, damage, attack, saves, save, movement, initiative, surprise, spells, details}}
   */
  static defineSchema() {
    const { ArrayField, BooleanField, DocumentUUIDField, SchemaField, StringField } = foundry.data.fields;

    return {
      ...super.defineSchema(),
      // common actor template
      // Creature Types, set on the sheet
      ...creatureTypesField(),
      // Strength, Intellect, Will, Dexterity, Constitution, Charisma: 10 assumes the stat block's average (docs/adr/0007)
      ...attributesField(),
      // Show the Attributes on the sheet, set in Actor Tweaks. Display only: the modifiers apply either way
      showAttributes: new BooleanField({ initial: false }),
      // Whether it earns Experience, set in Actor Tweaks. Off, it takes no Experience Share and its sheet hides the
      // Experience fields, whose numbers are kept
      canEarnXp: new BooleanField({ initial: false }),
      ...ActorCommonTemplate.size,
      ...ActorCommonTemplate.bodyWeight6,
      ...ActorCommonTemplate.encumbrance(),
      ...ActorCommonTemplate.retainer,
      ...ActorCommonTemplate.hp,
      ...hitDiceField(),
      ...ActorCommonTemplate.ac(),
      ...ActorCommonTemplate.damage,
      ...ActorCommonTemplate.attack,
      ...ActorCommonTemplate.movement,
      // Visual Senses (Standard only by default) and Other Senses (none by default)
      ...sensesField(),
      ...ActorCommonTemplate.initiative,
      ...ActorCommonTemplate.surprise,
      // Saving Throws
      ...SavingThrowsTemplate.saves,
      ...SavingThrowsTemplate.save,

      // Secondary characteristics: Intelligence, Lifespan, Training, values…
      ...secondaryCharacteristicsFields(),

      // Lair Chance, XP Value, Dungeon and Wilderness Encounters
      ...encounterField(),

      // Attack Routines, with the active one and its used attacks
      attackRoutines: attackRoutinesField(),

      // spellcaster actor template
      ...actorSpellcasterSchema(),
      // monster details
      details: new SchemaField({
        // Monster Entry: the prose after the stat block, one rich-text field per section
        monsterEntry: monsterEntryField(),
        alignment: alignmentField(),
        // Experience it has earned itself, see `canEarnXp`; the defaults suit a Henchman
        xp: experienceField({ next: 3000, share: 50 }),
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
        // Morale: the stat block value and the Active Effects' modifier; the total also adds the CHA modifier
        morale: moraleField(),
      }),
    };
  }

  /**
   * Armor Class from the stat block AC, the DEX modifier and `ac.mod`.
   * @override
   * @protected
   */
  _prepareTypeData() {
    this.ac.value = this.ac.base + this.scores.dex.mod + this.ac.mod;
  }

  /** @override */
  get isMindless() {
    return this.intelligence === INTELLIGENCE.MINDLESS;
  }

  /**
   * @override
   * @protected
   */
  get _moraleChaModifier() {
    return this.scores.cha.mod;
  }

  /**
   * A monster earns Experience only if the Judge allows it in Actor Tweaks.
   * @override
   */
  get earnsExperience() {
    return this.canEarnXp;
  }

  //region ATTACKS

  /**
   * Attack throw modifiers from this monster: STR for melee, from the monster Strength table; DEX for missile and
   * thrown, as for characters; plus Actor Tweaks and Active Effects.
   * @param {ATTACK_TYPE} attackType
   * @param {object} [options]
   * @param {string} [options.damageFormula]  Damage formula of the attack; without one, melee gets no STR modifier
   * @return {TNumValueWithLabel[]}
   */
  getAttackThrowModifiers(attackType, { damageFormula } = {}) {
    const modifiers = [];
    if (attackType === ATTACK_TYPE.MELEE) {
      modifiers.push(...this.#strengthModifier(damageFormula));
    } else {
      modifiers.push(this._attributeModifierLine("dex"));
    }
    modifiers.push(...AttackModifiers.getAttackThrowModifiers(this, attackType));
    return modifiers;
  }

  /**
   * Damage modifiers from this monster: STR for melee and thrown (not missile), from the monster Strength table, plus
   * Actor Tweaks and Active Effects.
   * @param {ATTACK_TYPE} attackType
   * @param {object} [options]
   * @param {string} [options.damageFormula]  Damage formula of the attack
   * @return {TNumValueWithLabel[]}
   */
  getDamageModifiers(attackType, { damageFormula } = {}) {
    const modifiers = [];
    if (attackType === ATTACK_TYPE.MELEE || attackType === ATTACK_TYPE.THROWN) {
      modifiers.push(...this.#strengthModifier(damageFormula));
    }
    modifiers.push(...AttackModifiers.getDamageModifiers(this, attackType));
    return modifiers;
  }

  /**
   * STR modifier for an attack, from the monster Strength table: the row of the STR score (clamped to 3–18) and the
   * column of the attack's average damage.
   * @param {string} [damageFormula]
   * @return {TNumValueWithLabel[]} one line, or none when the formula is empty or cannot be evaluated
   */
  #strengthModifier(damageFormula) {
    const average = AcksDamageRoll.averageDamage(damageFormula, this.parent.getRollData());
    if (average === null) return [];
    const row = MONSTER_STRENGTH_MODIFIERS[Math.clamp(Math.floor(this.scores.str.value), 3, 18)];
    const column = MONSTER_STRENGTH_DAMAGE_COLUMNS.findIndex((maxAverage) => average <= maxAverage);
    return [this._attributeModifierLine("str", row.at(column))];
  }

  //endregion ATTACKS

  /**
   * @override
   * @inheritDoc
   */
  static migrateData(source) {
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
    // Migration 13: Hit Dice formula `hp.hd` → `hitDice`
    if (migrateHitDiceFormula(source)) delete source.hp.hd;
    // Migration 14: biography → Monster Entry Notes; after the fixes above, which append to the biography
    if (migrateBiographyToEntryNotes(source)) delete source.details.biography;
    // Migration 15: Base Healing Rate string → its hand-set formula
    migrateBaseHealingRate(source);
    // Migration 16: stored Initiative Modifier → the manual one; the stored total is dropped by the schema
    ActorCommonTemplate.migrateInitiativeToManual(source);
    // Migration 17: wage text → a number of gp
    migrateWageText(source);
    // Migration 18: an empty or malformed Employer id → null; the stored henchmenList is dropped by the schema
    migrateEmployerId(source);
    // Migration 19: XP Value `details.xp` → `encounter.xpValue`; `details.xp` is now the Experience earned
    if (MonsterDetailsMigration.migrateXpValue(source)) delete source.details.xp;
    // Migration 20: loyalty number → its base
    migrateLoyaltyToBase(source);
    // Migration 21: morale value → its base
    migrateMoraleToBase(source);
    // Migration 24: stat block AC `ac.value` → `ac.base`; the total is dropped by the schema
    ActorCommonTemplate.migrateAcValueToBase(source);
    // Migration 25: typed Initiative Modifier `initiative.manual` → `initiative.base`
    ActorCommonTemplate.migrateInitiativeManualToBase(source);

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
        // Hiring links the token, and a duplicated Hireling keeps its Employer, so it keeps the link too
        actorLink: this.retainer.enabled && this.parent.employerId !== null,
        disposition: CONST.TOKEN_DISPOSITIONS.HOSTILE,
        sight: { enabled: true },
        displayBars: CONST.TOKEN_DISPLAY_MODES.OWNER,
        displayName: CONST.TOKEN_DISPLAY_MODES.OWNER,
      },
    });
  }
}
