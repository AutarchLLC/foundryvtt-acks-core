/* global game */
import BaseDataModel from "../common/base-data-model.mjs";
import {
  ATTRIBUTE_MODIFIERS,
  CREATURE_TYPE,
  ENCUMBRANCE_LEVEL,
  ITEM_TYPE,
  PHYSICAL_ITEM_TYPES,
} from "../../constants.mjs";
import { prepareHitDice, validateHitDice } from "./templates/hit-dice.mjs";
import { prepareBaseHealingRate } from "./templates/base-healing-rate.mjs";
import { getEffectModifierBreakdown, getEffectMultiplierBreakdown } from "../../effect/effect-modifiers.mjs";
import ModifiedFormula from "../../roll/modified-formula.mjs";

/**
 * Maximum Load as a multiple of Normal Load, and the fraction of Normal Load (1 / strDivisor) each STR modifier point
 * adds to it. With the usual 5-stone Normal Load a character adds its STR modifier in stone. Only a Humanoid's STR
 * adjustment is rounded to the nearest stone.
 */
const MAX_LOAD = Object.freeze({
  humanoid: Object.freeze({ factor: 4, strDivisor: 5 }),
  other: Object.freeze({ factor: 2, strDivisor: 10 }),
});

/**
 * Multiples of its Normal Load at which a character, or a monster that is only Humanoid, leaves Unencumbered, Low and
 * Medium Encumbrance. Low ends at 1.4 times rather than the book's 1.5 times, to keep the 7-stone character breakpoint
 * (docs/adr/0004, docs/adr/0009).
 */
export const CHARACTER_LOAD_FACTORS = Object.freeze([1, 1.4, 2]);

/** The book's multiples for a Humanoid monster that has other Creature Types as well (docs/adr/0009). */
const HUMANOID_LOAD_FACTORS = Object.freeze([1, 1.5, 2]);

/**
 * Base Data Model for every actor type. Derives the stats all actors share; each actor type adds its own
 * derived stats through {@link ActorBaseData#_prepareTypeData}.
 *
 * Data preparation runs on every client and never writes to the database, so every client derives the same values.
 *
 * Derived properties (not part of the stored schema):
 * @property {number} scores.<key>.mod  Each Attribute's modifier, from {@link ATTRIBUTE_MODIFIERS}
 * @property {string} hp.bhr.proportional  Base Healing Rate from max HP under Proportional Healing (JJ 401)
 * @property {string} hp.bhr.value  Base Healing Rate in effect, modifiers applied, see {@link prepareBaseHealingRate}
 * @property {string} hitDice.countText  The Hit Dice count as the rules write it: "3", "1/2"
 * @property {number|null} details.morale.value  Morale: the base, the Active Effects' modifier and a monster's own CHA
 *   modifier; null when the creature has no Morale, see {@link ActorBaseData#hasMorale}
 * @property {number} initiative.value  Initiative Modifier rolled as `1d6 + @initiative.value`: the DEX modifier plus
 *   `initiative.base` plus `initiative.mod`, see {@link ActorBaseData#getInitiativeModifiers}
 * @property {TEncumbrance} encumbrance  Encumbrance, Maximum Load and Encumbrance Level, see
 *   {@link ActorBaseData#_prepareEncumbrance}
 * @property {MovementData} movement  Every speed, derived from the stored Speeds, the DEX and CON modifiers of
 *   a non-Humanoid and the Encumbrance Level
 */
export default class ActorBaseData extends BaseDataModel {
  /**
   * Derive the stats every actor shares, after the actor type has derived its own.
   * Actor types extend {@link ActorBaseData#_prepareTypeData} instead of this method, so the order stays fixed.
   * @override
   */
  prepareDerivedData() {
    super.prepareDerivedData();
    for (const score of Object.values(this.scores)) {
      score.mod = ActorBaseData.getAttributeModifier(score.value);
    }
    prepareHitDice(this.hitDice);
    this._prepareTypeData();
    this._prepareMorale();
    prepareBaseHealingRate(this.hp);
    this._prepareEncumbrance();
    this.initiative.value = this.scores.dex.mod + this.initiative.base + this.initiative.mod;
    this.movement.prepareDerivedData(this.encumbrance.level, this._movementModifiers);
  }

  /**
   * Reject Hit Dice with a divisor and a count above 1. Foundry runs this on whole data (creation, a full validation);
   * {@link ActorBaseData#_preUpdate} covers updates, which only carry the changed fields.
   * @param {object} data  Source data of the model
   * @override
   */
  static validateJoint(data) {
    super.validateJoint(data);
    validateHitDice(data.hitDice);
  }

  /**
   * Reject an update that would leave the Hit Dice with a divisor and a count above 1, checking the changed Hit Dice
   * merged over the stored ones.
   * @param {object} changes  The candidate changes to the Document
   * @param {object} options  Additional options which modify the update request
   * @param {BaseUser} user  The User requesting the document update
   * @return {Promise<boolean|void>}
   * @override
   * @protected
   */
  async _preUpdate(changes, options, user) {
    const allowed = await super._preUpdate(changes, options, user);
    if (allowed === false) return false;
    const hitDiceChanges = changes.system?.hitDice;
    if (hitDiceChanges) {
      validateHitDice({ ...this._source.hitDice, ...hitDiceChanges });
    }
  }

  /**
   * Whether this creature earns Experience: it takes an Experience Share of what is dealt to the party, and its sheet
   * shows its Experience.
   * @type {boolean}
   */
  get earnsExperience() {
    return true;
  }

  /**
   * Whether this is a Mindless creature. Only monsters have an Intelligence.
   * @type {boolean}
   */
  get isMindless() {
    return false;
  }

  /**
   * Whether this creature has a Morale to roll: a Mindless one has none, nor has one with an empty base. The stored base
   * counts too, so an effect can't give Morale to a creature without it.
   * @type {boolean}
   */
  get hasMorale() {
    return !this.isMindless && this._source.details.morale.base !== null && this.details.morale.base !== null;
  }

  /**
   * The creature's own CHA modifier as far as it counts in its Morale: only a monster's does.
   * @type {number}
   * @protected
   */
  get _moraleChaModifier() {
    return 0;
  }

  /**
   * Derive the Morale total, after Active Effects and the Attribute modifiers.
   *
   * The rulebook limits Morale, but its wording is vague, so the system sets no limit and leaves it to the Judge.
   * @protected
   */
  _prepareMorale() {
    const { morale } = this.details;
    morale.value = this.hasMorale ? morale.base + morale.mod + this._moraleChaModifier : null;
  }

  /**
   * Whether Humanoid is among this creature's Creature Types.
   * @type {boolean}
   * @protected
   */
  get _isHumanoid() {
    return this.creatureTypes.some(({ type }) => type === CREATURE_TYPE.HUMANOID);
  }

  /**
   * Multiples of its Normal Load at which this Humanoid leaves Unencumbered, Low and Medium Encumbrance: the character
   * factors when Humanoid is its only Creature Type, the book's otherwise.
   * @type {readonly number[]}
   * @protected
   */
  get _humanoidLoadFactors() {
    const onlyHumanoid = this.creatureTypes.every(({ type }) => type === CREATURE_TYPE.HUMANOID);
    return onlyHumanoid ? CHARACTER_LOAD_FACTORS : HUMANOID_LOAD_FACTORS;
  }

  /**
   * Attribute modifiers that adjust this creature's speeds: none for a Humanoid; otherwise DEX for its Speed and the
   * lower of DEX and CON for its Expedition Speed.
   * @type {TMovementModifiers}
   * @protected
   */
  get _movementModifiers() {
    if (this._isHumanoid) {
      return { speed: 0, expedition: 0 };
    }
    const { dex, con } = this.scores;
    return { speed: dex.mod, expedition: Math.min(dex.mod, con.mod) };
  }

  /**
   * Derive the stats specific to this actor type. Runs after the Attribute modifiers and before the shared stats
   * (encumbrance, movement, initiative).
   * @protected
   */
  _prepareTypeData() {}

  /**
   * Modifier granted by an Attribute score (STR, INT, WIL, DEX, CON, CHA).
   * @param {number} score  Attribute score value
   * @return {number} Modifier from {@link ATTRIBUTE_MODIFIERS}; -3 below the table, +10 above it
   */
  static getAttributeModifier(score) {
    let modifier = ATTRIBUTE_MODIFIERS[3];
    for (const [threshold, value] of Object.entries(ATTRIBUTE_MODIFIERS)) {
      if (score >= Number(threshold)) {
        modifier = value;
      }
    }
    return modifier;
  }

  /**
   * Labelled modifiers to a Saving Throw roll in one category: WIL, the Actor Tweaks all-saves modifier, then each
   * Active Effect with its total change to the all-saves and this category's modifiers.
   * @param {SAVING_THROW} category
   * @return {TNumValueWithLabel[]}
   */
  getSavingThrowModifiers(category) {
    return [
      this._attributeModifierLine("wis"),
      ...getEffectModifierBreakdown(
        this,
        ["save.mod", `saves.${category}.mod`],
        game.i18n.localize("ACKS.saves.all.mod"),
      ),
    ];
  }

  /**
   * Labelled parts of the initiative total, for its tooltip: DEX, the base ("Manual"), then each Active
   * Effect by name, and "Other Effects" for whatever effects changed that cannot be listed. Lines of 0 are left out;
   * the rest add up to `initiative.value`.
   * @return {TNumValueWithLabel[]}
   */
  getInitiativeModifiers() {
    return this.#scoreModifiers("initiative", "ACKS.initiative.base", { before: [this._attributeModifierLine("dex")] });
  }

  /**
   * Labelled parts of the Morale total, for its tooltip: the base, each Active Effect by name, then a monster's CHA
   * modifier. Lines of 0 are left out; the rest add up to `details.morale.value`.
   * @return {TNumValueWithLabel[]}  Empty for a creature with no Morale
   */
  getMoraleModifiers() {
    if (!this.hasMorale) return [];
    return this.#scoreModifiers("details.morale", "ACKS.morale.base", {
      after: [this._attributeModifierLine("cha", this._moraleChaModifier)],
    });
  }

  /**
   * Labelled parts of the Loyalty total, for its tooltip: the base, each Active Effect by name, then the Employer's CHA
   * modifier. Lines of 0 are left out; the rest add up to `retainer.loyalty.value`.
   * @return {TNumValueWithLabel[]}
   */
  getLoyaltyModifiers() {
    const employer = {
      label: game.i18n.localize("ACKS.loyalty.employer"),
      value: this.retainer.loyalty.employerModifier,
    };
    return this.#scoreModifiers("retainer.loyalty", "ACKS.loyalty.base", { after: [employer] });
  }

  /**
   * Labelled parts of the total of a score built by {@link scoreFields}: its base and each Active Effect on the base or
   * the modifier, with what the score adds by itself before or after them. Lines of 0 are left out.
   * @param {string} path  Path of the score under `system`
   * @param {string} baseLabel  Localisation key of the base
   * @param {object} [parts]
   * @param {TNumValueWithLabel[]} [parts.before]
   * @param {TNumValueWithLabel[]} [parts.after]
   * @return {TNumValueWithLabel[]}
   */
  #scoreModifiers(path, baseLabel, { before = [], after = [] } = {}) {
    const breakdown = getEffectModifierBreakdown(this, [`${path}.base`, `${path}.mod`], game.i18n.localize(baseLabel));
    return [...before, ...breakdown, ...after].filter(({ value }) => value);
  }

  /**
   * Labelled modifiers to the Base Healing Rate, for the healing roll's breakdown: each multiplier ("×2"), then each
   * flat bonus ("+1"), by the Active Effect that set it. Already applied in `hp.bhr.value`.
   * @return {TStringValueWithLabel[]}
   */
  getBaseHealingRateModifiers() {
    const multipliers = getEffectMultiplierBreakdown(this, "hp.bhr.mod.multiplier").map(({ label, value }) => ({
      label,
      value: `×${value}`,
    }));
    const bonuses = getEffectModifierBreakdown(this, "hp.bhr.mod.flat", game.i18n.localize("ACKS.bhr.mod.flat"))
      .filter(({ value }) => value)
      .map(({ label, value }) => ({ label, value: ModifiedFormula.toSignedValue(value) }));
    return [...multipliers, ...bonuses];
  }

  /**
   * A labelled Attribute modifier line for an attack throw or damage roll breakdown.
   * @param {"str"|"int"|"wis"|"dex"|"con"|"cha"} key  Attribute key
   * @param {number} [value]  Modifier to show; the Attribute's own modifier by default
   * @return {TNumValueWithLabel}
   * @protected
   */
  _attributeModifierLine(key, value = this.scores[key].mod) {
    return {
      label: game.i18n.format("ACKS.throw.modifier.ability", {
        ability: game.i18n.localize(`ACKS.scores.${key}.short`),
      }),
      value,
    };
  }

  /**
   * Encumbrance in sixths of a stone: the weight of every Physical Item times its Quantity, clothing excluded, plus
   * the stones of Carried Money.
   * @return {number}
   */
  #encumbrance6() {
    let value6 = 0;
    for (const item of this.parent.items) {
      const isClothing = item.type === ITEM_TYPE.ITEM && item.system.subtype === "clothing";
      if (PHYSICAL_ITEM_TYPES.includes(item.type) && !isClothing) {
        value6 += item.system.totalWeight6;
      }
    }
    return value6 + this.getMoneyStones() * 6;
  }

  /**
   * Fill the derived fields of `encumbrance` ({@link TEncumbrance}) from the Encumbrance, the Maximum Load and the
   * creature's scale of Encumbrance Levels. Above the Maximum Load the creature is Overburdened, whatever its scale.
   * @param {number} value6  Encumbrance in sixths of a stone
   * @param {number} max6  Maximum Load in sixths of a stone
   * @param {{level: ENCUMBRANCE_LEVEL, upTo6: number}[]} scale  The levels below Overburdened the creature passes
   *   through, in order, each with the most weight it covers; the last one covers up to the Maximum Load
   */
  #applyEncumbrance(value6, max6, scale) {
    const percentOfMax = (weight6) => (max6 > 0 ? Math.clamp((weight6 / max6) * 100, 0, 100) : 100);
    const level =
      value6 > max6
        ? ENCUMBRANCE_LEVEL.OVERBURDENED
        : (scale.find(({ upTo6 }) => value6 <= upTo6) ?? scale.at(-1)).level;
    // where a level begins: where the level before it on the scale ends; null when the scale skips it, or when a low
    // Maximum Load cuts the level off
    const beginsAt = (target) => {
      const index = scale.findIndex((step) => step.level === target);
      const begins6 = index > 0 ? scale[index - 1].upTo6 : null;
      return begins6 !== null && begins6 < max6 ? percentOfMax(begins6) : null;
    };

    Object.assign(this.encumbrance, {
      level,
      value6,
      max6,
      value: Math.round(value6 / 6),
      max: max6 / 6,
      pct: percentOfMax(value6),
      encumbered: level === ENCUMBRANCE_LEVEL.OVERBURDENED,
      breakpoints: {
        low: beginsAt(ENCUMBRANCE_LEVEL.LOW),
        mid: beginsAt(ENCUMBRANCE_LEVEL.MEDIUM),
        high: beginsAt(ENCUMBRANCE_LEVEL.HIGH),
      },
    });
  }

  /**
   * Encumbrance, Maximum Load and Encumbrance Level. A Humanoid can carry 4 × its Normal Load and passes through every
   * level: Unencumbered up to 1 ×, then Low, Medium and High at {@link ActorBaseData#_humanoidLoadFactors}. Any other
   * creature can carry 2 × its Normal Load and goes from Unencumbered (up to 1 ×) straight to Medium. STR moves the
   * Maximum Load only: by the STR modifier times a fifth of the Normal Load for a Humanoid, rounded to the nearest
   * stone with halves rounded towards zero; by the STR modifier times a tenth of it, unrounded, for anything else.
   * @protected
   */
  _prepareEncumbrance() {
    const normalLoad6 = this.encumbrance.normalLoad6;
    const humanoid = this._isHumanoid;
    const { factor, strDivisor } = humanoid ? MAX_LOAD.humanoid : MAX_LOAD.other;
    // one division, so an exact half stays exact
    const strStones = (this.scores.str.mod * normalLoad6) / (strDivisor * 6);
    const roundedStrStones = humanoid ? Math.sign(strStones) * Math.ceil(Math.abs(strStones) - 0.5) : strStones;
    const strAdjustment6 = roundedStrStones * 6;
    const max6 = Math.max(0, factor * normalLoad6 + strAdjustment6);

    let scale;
    if (humanoid) {
      const [unencumbered, low, medium] = this._humanoidLoadFactors.map((loadFactor) => loadFactor * normalLoad6);
      scale = [
        { level: ENCUMBRANCE_LEVEL.UNENCUMBERED, upTo6: unencumbered },
        { level: ENCUMBRANCE_LEVEL.LOW, upTo6: low },
        { level: ENCUMBRANCE_LEVEL.MEDIUM, upTo6: medium },
        { level: ENCUMBRANCE_LEVEL.HIGH, upTo6: max6 },
      ];
    } else {
      scale = [
        { level: ENCUMBRANCE_LEVEL.UNENCUMBERED, upTo6: normalLoad6 },
        { level: ENCUMBRANCE_LEVEL.MEDIUM, upTo6: max6 },
      ];
    }
    this.#applyEncumbrance(this.#encumbrance6(), max6, scale);
  }

  /**
   * Encumbrance of Carried Money in whole stones: every full 1,000 coins weigh 1 stone, the rest nothing.
   * @return {number}
   */
  getMoneyStones() {
    let total = 0;
    for (const item of this.parent.items) {
      if (item.type === ITEM_TYPE.MONEY) {
        total += item.system.quantity;
      }
    }
    return Math.floor(total / 1000);
  }
}
