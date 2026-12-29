/* global foundry, CONST */
import ActorCommonTemplate from "./templates/actor-common-template.mjs";
import actorSpellcasterSchema from "./templates/actor-spellcaster-schema.mjs";
import ActorBaseData, { CHARACTER_LOAD_FACTORS } from "./actor-base-data.mjs";
import SavingThrowsTemplate from "./templates/saving-throws.mjs";
import AttackModifiers from "./templates/attack-modifiers.mjs";
import { creatureTypesField } from "./templates/creature-types.mjs";
import { attributesField } from "./templates/attributes.mjs";
import { alignmentField, migrateAlignment } from "./templates/alignment.mjs";
import { experienceField } from "./templates/experience.mjs";
import { hitDiceField, migrateHitDiceFormula } from "./templates/hit-dice.mjs";
import { sensesField } from "./templates/senses.mjs";
import { migrateBaseHealingRate } from "./templates/base-healing-rate.mjs";
import { migrateEmployerId } from "./templates/employer.mjs";
import { migrateLoyaltyToBase } from "./templates/loyalty.mjs";
import { migrateMoraleToBase, moraleField } from "./templates/morale.mjs";
import { migrateWageText } from "./templates/wage.mjs";
import { isCurrentSchema } from "../../migration/schema-version.mjs";
import { MovementData } from "./fields/movement-field.mjs";
import { ATTACK_TYPE, CREATURE_TYPE, ITEM_TYPE } from "../../constants.mjs";

/**
 * Character Data Model
 *
 * Derived properties (never stored):
 * @property {number} ac.base  Always 0, but Active Effects can change it
 * @property {number} ac.value  Armor Class: `ac.base`, equipped armor and shields, the DEX modifier and `ac.mod`
 * @property {number} ac.naked  Armor Class without armor or shield (the DEX modifier)
 * @property {number} ac.shield  Armor Class from equipped shields
 * @property {number} encumbrance.normalLoad6  Normal Load: never stored, but Active Effects can change it
 * @property {TCreatureType[]} creatureTypes  Always Humanoid; not stored, but Active Effects can change it
 */
export default class CharacterData extends ActorBaseData {
  /**
   * Define the data schema for documents of this type. The schema is populated the first time it is accessed and cached for future reuse.
   * @override
   * @return {{size, bodyWeight6, encumbrance, retainer, hp, ac, damage, attack, saves, save, movement, senses, initiative, surprise, spells, details, adventuring, fight, scores}}
   */
  static defineSchema() {
    const { HTMLField, NumberField, SchemaField, StringField } = foundry.data.fields;

    return {
      ...super.defineSchema(),
      // common actor template
      // Creature Types: always Humanoid, never stored
      ...creatureTypesField({ persisted: false, initial: [{ type: CREATURE_TYPE.HUMANOID }] }),
      ...ActorCommonTemplate.size,
      ...ActorCommonTemplate.bodyWeight6,
      ...ActorCommonTemplate.retainer,
      ...ActorCommonTemplate.hp,
      ...hitDiceField(),
      // Armor Class: no base of its own, it comes from armor; house rules change it with Active Effects
      ...ActorCommonTemplate.ac({ basePersisted: false }),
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

      // spellcaster actor template
      ...actorSpellcasterSchema(),
      // character details
      details: new SchemaField({
        // biography rich text
        biography: new HTMLField({ required: true, blank: true, initial: "" }),
        // Morale: the base and the Active Effects' modifier. Not a Hireling's field: every creature can have it
        morale: moraleField(),
        // notes rich text
        notes: new HTMLField({ required: true, blank: true, initial: "" }),
        // class name
        class: new StringField({ blank: true, initial: "" }),
        // title
        title: new StringField({ blank: true, initial: "" }),
        alignment: alignmentField(),
        // level. should it be required?
        level: new NumberField({ initial: 1 }),
        // TODO: improve spellcasting support in 14.4.0
        casterlevel: new NumberField({ initial: 0 }),
        // Age in years
        age: new NumberField({ initial: 18 }),
        // TODO: Improve support (See JJ 395 Heroic Fate). For now, just store it as a number.
        fatepoints: new NumberField({ initial: 0 }),
        // Experience, always earned
        xp: experienceField(),
      }),
      // Adventuring proficiency throws
      adventuring: new SchemaField({
        dungeonbashing: new NumberField({ initial: 18 }),
        climb: new NumberField({ initial: 8 }),
        listening: new NumberField({ initial: 18 }),
        searching: new NumberField({ initial: 18 }),
        trapbreaking: new NumberField({ initial: 18 }),
      }),
      fight: new SchemaField({
        // number of mortal wounds?
        mortalwounds: new NumberField({ initial: 0 }),
        // number of cleaves
        cleaves: new NumberField({ initial: 0 }),
      }),
      // Strength, Intellect, Will, Dexterity, Constitution, Charisma
      ...attributesField(),
      // Normal Load: always 5 stone, never stored; house rules change it with Active Effects
      ...ActorCommonTemplate.encumbrance({ persisted: false }),
    };
  }

  //region ATTACKS

  //region DERIVED DATA

  /**
   * Derive the character's stats, after Active Effects are applied and the Attribute modifiers are derived.
   * @override
   * @protected
   */
  _prepareTypeData() {
    this.#prepareAC();
  }

  /**
   * How many Henchmen an Employer is expected to have at most. The Judge can allow more, so nothing enforces it.
   * @param {number} chaModifier  The Employer's CHA modifier
   * @return {number}
   */
  static getHenchmenLimit(chaModifier) {
    return 4 + chaModifier;
  }

  /**
   * A character always reaches its levels at the character factors, whatever its Creature Types.
   * @override
   * @protected
   */
  get _humanoidLoadFactors() {
    return CHARACTER_LOAD_FACTORS;
  }

  /**
   * Armor Class from the base, equipped armor and shields, the DEX modifier and `ac.mod`. An armor without
   * an AC value (e.g. a helmet) adds 0.
   */
  #prepareAC() {
    let armorAC = 0;
    let shieldAC = 0;
    this.ac.naked = this.scores.dex.mod;
    for (const item of this.parent.items) {
      if (item.type !== ITEM_TYPE.ARMOR || !item.system.equipped) continue;
      const ac = item.system.ac.value ?? 0;
      if (item.system.type === "shield") shieldAC += ac;
      else armorAC += ac;
    }
    this.ac.value = this.ac.base + armorAC + shieldAC + this.scores.dex.mod + this.ac.mod;
    this.ac.shield = shieldAC;
  }

  //endregion DERIVED DATA

  /**
   * Attack throw modifiers from this character: STR for melee, DEX for missile and thrown, plus Actor Tweaks and Active Effects.
   * @param {ATTACK_TYPE} attackType
   * @return {TNumValueWithLabel[]}
   */
  getAttackThrowModifiers(attackType) {
    const ability = attackType === ATTACK_TYPE.MELEE ? "str" : "dex";
    return [this._attributeModifierLine(ability), ...AttackModifiers.getAttackThrowModifiers(this, attackType)];
  }

  /**
   * Damage modifiers from this character: STR for melee and thrown (not missile), plus Actor Tweaks and Active Effects.
   * @param {ATTACK_TYPE} attackType
   * @return {TNumValueWithLabel[]}
   */
  getDamageModifiers(attackType) {
    const modifiers = [];
    if (attackType === ATTACK_TYPE.MELEE || attackType === ATTACK_TYPE.THROWN) {
      modifiers.push(this._attributeModifierLine("str"));
    }
    modifiers.push(...AttackModifiers.getDamageModifiers(this, attackType));
    return modifiers;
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

    // Migration 1: saves.wand → saves.implements, saves.breath → saves.blast
    SavingThrowsTemplate.migrateWandToImplements(source);
    SavingThrowsTemplate.migrateBreathToBlast(source);

    // Migration 5: thac0 → attack, aac → ac
    ActorCommonTemplate.migrateThac0ToAttack(source);
    ActorCommonTemplate.migrateAacToAc(source);

    // Migration 11: old movement fields → Speeds by Movement Mode
    MovementData.migrateInMemory(source, MovementData.migrateCharacterMovement);

    // Migration 12: free-text Alignment → Lawful / Neutral / Chaotic
    migrateAlignment(source.details, "notes");

    // Migration 13: Hit Dice formula `hp.hd` → `hitDice`
    if (migrateHitDiceFormula(source)) delete source.hp.hd;

    // Migration 15: the Base Healing Rate string the old code derived by itself → the default hand-set 1d3
    if (migrateBaseHealingRate(source, { reset: true })) delete source.fight?.healingrate;

    // Migration 16: stored Initiative Modifier → the manual one; the stored total is dropped by the schema
    ActorCommonTemplate.migrateInitiativeToManual(source);

    // Migration 17: wage text → a number of gp
    migrateWageText(source);

    // Migration 18: an empty or malformed Employer id → null; the stored henchmenList is dropped by the schema
    migrateEmployerId(source);

    // Migration 20: loyalty number → its base
    migrateLoyaltyToBase(source);

    // Migration 21: morale number → its base
    migrateMoraleToBase(source);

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
        actorLink: true,
        disposition: CONST.TOKEN_DISPOSITIONS.FRIENDLY,
        sight: { enabled: true },
        displayBars: CONST.TOKEN_DISPLAY_MODES.OWNER,
        displayName: CONST.TOKEN_DISPLAY_MODES.OWNER,
      },
    });
  }
}
