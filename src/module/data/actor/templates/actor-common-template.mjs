/* global foundry */
import {
  CREATURE_SIZE,
  CREATURE_SIZE_CHOICES,
  HIRELING_CATEGORY,
  HIRELING_CATEGORY_CHOICES,
} from "../../../constants.mjs";
import MovementField from "../fields/movement-field.mjs";
import { baseHealingRateField } from "./base-healing-rate.mjs";
import { employerField } from "./employer.mjs";
import { loyaltyField } from "./loyalty.mjs";
import { scoreFields } from "./score.mjs";
import { wageField } from "./wage.mjs";

const { BooleanField, NumberField, SchemaField, StringField } = foundry.data.fields;

export default class ActorCommonTemplate {
  /**
   * Retainer Data
   * @return {{retainer: *}}
   */
  static get retainer() {
    return {
      retainer: new SchemaField({
        // is actor a retainer? Configured via Actor Tweaks
        enabled: new BooleanField({ initial: false }),
        // Loyalty: the base and the Active Effects' modifier; the total also adds the Employer's CHA modifier
        loyalty: loyaltyField(),
        // Wage: gp per month for one Hireling
        wage: wageField(),
        // the Employer: the only place the link is stored
        managerid: employerField(),
        // Hireling Category
        category: new StringField({
          choices: HIRELING_CATEGORY_CHOICES,
          required: true,
          initial: HIRELING_CATEGORY.HENCHMAN,
        }),
        // number of hirelings of this type?
        quantity: new NumberField({ initial: 1 }),
      }),
    };
  }

  /**
   * Size of the creature, Man-Sized unless set otherwise. Independent of Body Weight.
   * @return {{size: StringField}}
   */
  static get size() {
    return {
      size: new StringField({
        required: true,
        blank: false,
        choices: CREATURE_SIZE_CHOICES,
        initial: CREATURE_SIZE.MAN_SIZED,
      }),
    };
  }

  /**
   * Body Weight: what the creature itself weighs, in sixths of a stone like item `weight6`; 15 stone by default.
   * Not carried weight: it adds nothing to encumbrance.
   * @return {{bodyWeight6: NumberField}}
   */
  static get bodyWeight6() {
    return {
      bodyWeight6: new NumberField({ required: true, nullable: false, integer: true, min: 0, initial: 90 }),
    };
  }

  /**
   * Encumbrance: the creature's Normal Load, in sixths of a stone like item `weight6`; 5 stone by default.
   * The carried weight and Encumbrance Level are derived from it.
   * @param {object} [options]
   * @param {boolean} [options.persisted=true]  Store the Normal Load; a non-persisted one is rebuilt from its initial
   *   value on every data preparation and can still be changed by Active Effects
   * @return {{encumbrance: SchemaField}}
   */
  static encumbrance({ persisted = true } = {}) {
    return {
      encumbrance: new SchemaField({
        normalLoad6: new NumberField({
          required: true,
          nullable: false,
          integer: true,
          min: 0,
          initial: 30,
          persisted,
        }),
      }),
    };
  }

  /**
   * Hit Points, current and maximum, Temporary Hit Points and the Base Healing Rate. The Hit Dice they are rolled
   * from are `hitDice`.
   * @return {{hp: SchemaField}}
   */
  static get hp() {
    return {
      hp: new SchemaField({
        // Current HP value: falls to 0 or below without a limit
        value: new NumberField({ required: true, initial: 4 }),
        // Max HP value
        max: new NumberField({ required: true, initial: 4 }),
        // Temporary Hit Points: lost first when taking damage, never healed, no maximum
        temp: new NumberField({ required: true, nullable: false, min: 0, initial: 0 }),
        // Base Healing Rate: set by hand, or from max HP under Proportional Healing (JJ 401)
        bhr: baseHealingRateField(),
      }),
    };
  }

  /**
   * Ascending Armor Class:
   * - `base`: a monster's stat block AC, typed on its sheet. A character has none: its base is not persisted, so it is
   *   0 before Active Effects;
   * - `mod`: the Armor Class modifier, set via Actor Tweaks and changed by Active Effects such as Conditions;
   * - `value`: the total, derived by each actor type and never stored.
   * @param {object} [options]
   * @param {boolean} [options.basePersisted=true]  Store the base
   * @return {{ac: SchemaField}}
   */
  static ac({ basePersisted = true } = {}) {
    return {
      ac: new SchemaField(scoreFields({ basePersisted })),
    };
  }

  /**
   * Copy the old `aac` (ascending AC) field to `ac`.
   * @param {object} source  The candidate source data from which the model will be constructed.
   */
  static migrateAacToAc(source) {
    if (source.aac !== undefined && source.ac === undefined) {
      source.ac = source.aac;
    }
  }

  /**
   * Copy a monster's stored `ac.value`, its stat block AC, to `ac.base`, in place (#316). An empty AC becomes 0, which
   * gives the same total. A base that is already there is kept.
   * @param {object} source  Monster system source data. Mutated.
   * @param {object} [options]
   * @param {boolean} [options.stored]  Whether the source is stored data. By default it is if it has a schema version or
   *   the older `aac`. Update data has neither: its `ac.value` is the derived total, and must not become the base.
   */
  static migrateAcValueToBase(
    source,
    { stored = source._schemaVersion !== undefined || source.aac !== undefined } = {},
  ) {
    const ac = source.ac;
    if (!stored || !ac || ac.base !== undefined || ac.value === undefined) return;
    ac.base = Number(ac.value) || 0;
  }

  /**
   * Actor's Damage Bonus, currently only set via Actor Tweaks
   * @return {{damage: *}}
   */
  static get damage() {
    return {
      damage: new SchemaField({
        mod: new SchemaField({
          missile: new NumberField({ initial: 0 }),
          melee: new NumberField({ initial: 0 }),
        }),
      }),
    };
  }

  /**
   * Attack values
   */
  static get attack() {
    return {
      attack: new SchemaField({
        // attack throw
        throw: new NumberField({ required: true, initial: 10 }),
        // attack modifiers, configured via Actor Tweaks
        mod: new SchemaField({
          missile: new NumberField({ initial: 0 }),
          melee: new NumberField({ initial: 0 }),
        }),
      }),
    };
  }

  /**
   * Copy the old `thac0` field to `attack`, leaving out its unused `value` and `bba`.
   * @param {object} source  The candidate source data from which the model will be constructed.
   */
  static migrateThac0ToAttack(source) {
    if (source.thac0 !== undefined && source.attack === undefined) {
      const { value: _value, bba: _bba, ...attack } = source.thac0;
      source.attack = attack;
    }
  }

  /**
   * Movement: a Speed in every Movement Mode, see {@link MovementData}
   * @return {{movement: MovementField}}
   */
  static get movement() {
    return { movement: new MovementField({ required: true, nullable: false }) };
  }

  /**
   * Initiative Modifiers (ADR 0011):
   * - `base`: the standing modifier the Judge types on the sheet;
   * - `mod`: changed only by Active Effects;
   * - `value`: the total rolled as `1d6 + @initiative.value`, derived in {@link ActorBaseData#prepareDerivedData} and
   *   never stored.
   * @return {{initiative: SchemaField}}
   */
  static get initiative() {
    return {
      initiative: new SchemaField(scoreFields({ modLabel: "ACKS.initiative.mod" })),
    };
  }

  /**
   * Move a stored Initiative Modifier into the manual one, in place: the old `initiative.mod` was set by hand (Actor
   * Tweaks, the monster header), and `mod` is now left to Active Effects. Acts only on data the old schema stored, which
   * always carried the total `initiative.value`, so update data that only sets `mod` passes through. So does data that
   * already has the typed modifier, under this name or as the later `base`.
   * @param {object} source  Actor system source data
   * @param {object} [options]
   * @param {boolean} [options.requireTotal=true]  Act only when the stored total is there too. Off for the migration
   *   runner, which reads stored data only and may find a token delta that overrides `mod` alone.
   * @return {boolean} whether anything changed
   */
  static migrateInitiativeToManual(source, { requireTotal = true } = {}) {
    const initiative = source?.initiative;
    if (!initiative || initiative.mod === undefined) return false;
    if (initiative.manual !== undefined || initiative.base !== undefined) return false;
    if (requireTotal && initiative.value === undefined) return false;
    initiative.manual = Number(initiative.mod) || 0;
    initiative.mod = 0;
    return true;
  }

  /**
   * Copy the typed Initiative Modifier `initiative.manual` to `initiative.base`, in place (#389). A base that is already
   * there is kept.
   * @param {object} source  Actor system source data. Mutated.
   */
  static migrateInitiativeManualToBase(source) {
    const initiative = source?.initiative;
    if (initiative?.manual === undefined || initiative.base !== undefined) return;
    initiative.base = initiative.manual;
  }

  /**
   * Modifiers to surprise rolls: 1d6, surprised on 2 or less. Their signs work in opposite directions:
   * - `surpriseothers` changes the opponents' rolls, so negative helps this creature (a stealthy barbarian has -2).
   *   Only the smallest penalty on a side applies, so one creature with 0 cancels its allies' penalties;
   * - `avoidsurprise` changes this creature's own roll, so positive helps it (Alertness gives +1).
   * @return {{surprise: SchemaField}}
   */
  static get surprise() {
    return {
      surprise: new SchemaField({
        surpriseothers: new NumberField({ initial: 0 }),
        avoidsurprise: new NumberField({ initial: 0 }),
      }),
    };
  }
}
