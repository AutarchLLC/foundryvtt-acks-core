/* global foundry, CONST */
import ActorCommonTemplate from "./templates/actor-common-template.mjs";
import actorSpellcasterSchema from "./templates/actor-spellcaster-schema.mjs";
import ActorBaseData from "./actor-base-data.mjs";
import SavingThrowsTemplate from "./templates/saving-throws.mjs";
import AttackModifiers from "./templates/attack-modifiers.mjs";
import { creatureTypesField } from "./templates/creature-types.mjs";
import { attributesField } from "./templates/attributes.mjs";
import { secondaryCharacteristicsFields } from "./templates/secondary-characteristics.mjs";
import { encounterField } from "./templates/encounter.mjs";
import { alignmentField } from "./templates/alignment.mjs";
import MonsterDetailsMigration from "./templates/monster-details.mjs";
import { hitDiceField, migrateHitDiceFormula } from "./templates/hit-dice.mjs";
import { isCurrentSchema } from "../../migration/schema-version.mjs";
import { MovementData } from "./fields/movement-field.mjs";
import AcksDamageRoll from "../../roll/damage-roll.mjs";
import {
  ATTACK_TYPE,
  ENCUMBRANCE_LEVEL,
  INTELLIGENCE,
  MONSTER_STRENGTH_DAMAGE_COLUMNS,
  MONSTER_STRENGTH_MODIFIERS,
} from "../../constants.mjs";

/**
 * Maximum Load as a multiple of Normal Load, and the fraction of Normal Load (1 / strDivisor) each STR modifier point
 * adds to it.
 */
const MONSTER_MAX_LOAD = Object.freeze({
  humanoid: Object.freeze({ factor: 4, strDivisor: 5 }),
  other: Object.freeze({ factor: 2, strDivisor: 10 }),
});

/** Multiples of its Normal Load at which a Humanoid monster leaves Unencumbered, Low and Medium Encumbrance. */
const HUMANOID_LOAD_FACTORS = Object.freeze([1, 1.5, 2]);

/**
 * Monster Data Model
 *
 * Derived properties (not part of the stored schema, or overwritten in memory):
 * @property {number} ac.value  Armor Class: the stat block AC as stored, plus the DEX modifier
 * @property {number} details.morale  Morale total: the stored morale plus the CHA modifier (none for Mindless
 *   monsters), clamped to −6…+4
 * @property {TEncumbrance} encumbrance  Encumbrance, Maximum Load and Encumbrance Level, on the monster scales
 */
export default class MonsterData extends ActorBaseData {
  /**
   * Define the data schema for documents of this type. The schema is populated the first time it is accessed and cached for future reuse.
   * @override
   * @return {{scores, showAttributes, size, bodyWeight6, encumbrance, intelligence, carnivore, supplyCost, battleRating, training, lifespan, untrainedValue, trainedValues, encounter, retainer, hp, ac, damage, attack, saves, save, movement, initiative, surprise, spells, details, attacks}}
   */
  static defineSchema() {
    const { ArrayField, BooleanField, DocumentUUIDField, NumberField, SchemaField, StringField } = foundry.data.fields;

    return {
      ...super.defineSchema(),
      // common actor template
      // Creature Types, set on the sheet
      ...creatureTypesField(),
      // Strength, Intellect, Will, Dexterity, Constitution, Charisma: 10 assumes the stat block's average (docs/adr/0007)
      ...attributesField(),
      // Show the Attributes on the sheet, set in Actor Tweaks. Display only: the modifiers apply either way
      showAttributes: new BooleanField({ initial: false }),
      ...ActorCommonTemplate.size,
      ...ActorCommonTemplate.bodyWeight6,
      ...ActorCommonTemplate.encumbrance(),
      ...ActorCommonTemplate.retainer,
      ...ActorCommonTemplate.hp,
      ...hitDiceField(),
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
   * The DEX modifier adds to the stat block AC and the CHA modifier to the morale (not for Mindless monsters).
   * Encumbrance follows the monster scales.
   * @override
   * @protected
   */
  _prepareTypeData() {
    this.ac.value += this.scores.dex.mod;
    const chaMod = this.intelligence === INTELLIGENCE.MINDLESS ? 0 : this.scores.cha.mod;
    const { min, max } = this.schema.getField("details.morale");
    this.details.morale = Math.clamp(this.details.morale + chaMod, min, max);
    this.#prepareEncumbrance();
  }

  /**
   * Encumbrance on the monster scales. A Humanoid can carry 4 × its Normal Load and passes through every level:
   * Unencumbered up to 1 ×, Low up to 1.5 ×, Medium up to 2 ×, then High. Any other monster can carry 2 × its Normal
   * Load and goes from Unencumbered (up to 1 ×) straight to Medium. STR moves the Maximum Load only, by the STR
   * modifier times a fifth (Humanoid) or a tenth of the Normal Load, rounded to the nearest stone with halves rounded
   * towards zero.
   */
  #prepareEncumbrance() {
    const normalLoad6 = this.encumbrance.normalLoad6;
    const humanoid = this._isHumanoid;
    const { factor, strDivisor } = humanoid ? MONSTER_MAX_LOAD.humanoid : MONSTER_MAX_LOAD.other;
    // one division, so an exact half stays exact
    const unroundedStrStones = (this.scores.str.mod * normalLoad6) / (strDivisor * 6);
    const strAdjustment6 = Math.sign(unroundedStrStones) * Math.ceil(Math.abs(unroundedStrStones) - 0.5) * 6;
    const max6 = Math.max(0, factor * normalLoad6 + strAdjustment6);

    const scale = humanoid
      ? ActorBaseData._everyLevelScale(normalLoad6, HUMANOID_LOAD_FACTORS, max6)
      : [
          { level: ENCUMBRANCE_LEVEL.UNENCUMBERED, upTo6: normalLoad6 },
          { level: ENCUMBRANCE_LEVEL.MEDIUM, upTo6: max6 },
        ];
    this._applyEncumbrance(this._encumbrance6(), max6, scale);
  }

  /**
   * The DEX modifier adds to initiative.
   * @override
   * @protected
   */
  get _initiativeBonus() {
    return this.scores.dex.mod;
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
    // Migration 13: Hit Dice formula `hp.hd` → `hitDice`
    if (migrateHitDiceFormula(source)) delete source.hp.hd;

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
