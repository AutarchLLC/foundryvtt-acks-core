/* global game */
import BaseDataModel from "../common/base-data-model.mjs";
import { ATTRIBUTE_MODIFIERS, CREATURE_TYPE, ITEM_TYPE } from "../../constants.mjs";
import { prepareHitDice, validateHitDice } from "./templates/hit-dice.mjs";

/**
 * Base Data Model for every actor type. Derives the stats all actors share; each actor type adds its own
 * derived stats through {@link ActorBaseData#_prepareTypeData}.
 *
 * Data preparation runs on every client and never writes to the database, so every client derives the same values.
 *
 * Derived properties (not part of the stored schema):
 * @property {number} scores.<key>.mod  Each Attribute's modifier, from {@link ATTRIBUTE_MODIFIERS}
 * @property {string} hitDice.countText  The Hit Dice count as the rules write it: "3", "1/2"
 * @property {number} initiative.value  Initiative bonus rolled as `1d6 + @initiative.value`
 * @property {MovementData} movement  Every speed, derived from the stored Speeds, the DEX and CON modifiers of
 *   a non-Humanoid and the Encumbrance Level
 */
export default class ActorBaseData extends BaseDataModel {
  /**
   * Derive the stats every actor shares, after the actor type has derived its own.
   * Actor types extend {@link ActorBaseData#_prepareTypeData} and {@link ActorBaseData#_initiativeBonus}
   * instead of this method, so the order stays fixed.
   * @override
   */
  prepareDerivedData() {
    super.prepareDerivedData();
    for (const score of Object.values(this.scores)) {
      score.mod = ActorBaseData.getAttributeModifier(score.value);
    }
    prepareHitDice(this.hitDice);
    this._prepareTypeData();
    this.initiative.value = (this.initiative.mod || 0) + this._initiativeBonus;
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
   * Attribute modifiers that adjust this creature's speeds: none for a Humanoid; otherwise DEX for its Speed and the
   * lower of DEX and CON for its Expedition Speed.
   * @type {TMovementModifiers}
   * @protected
   */
  get _movementModifiers() {
    if (this.creatureTypes.some(({ type }) => type === CREATURE_TYPE.HUMANOID)) {
      return { speed: 0, expedition: 0 };
    }
    const { dex, con } = this.scores;
    return { speed: dex.mod, expedition: Math.min(dex.mod, con.mod) };
  }

  /**
   * Derive the stats specific to this actor type. Runs after the Attribute modifiers and before the shared stats,
   * which may depend on it (`encumbrance.level` for movement, the initiative bonus).
   * @protected
   */
  _prepareTypeData() {}

  /**
   * Initiative bonus from this actor type, added to `initiative.mod`.
   * @type {number}
   * @protected
   */
  get _initiativeBonus() {
    return 0;
  }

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
   * Encumbrance of carried coins: every 1,000 coins weigh 1 stone, the rest count as items (1 per 166 coins).
   * @return {{stone: number, item: number}}
   */
  getTotalMoneyEncumbrance() {
    let total = 0;
    for (const item of this.parent.items) {
      if (item.type === ITEM_TYPE.MONEY) {
        total += item.system.quantity;
      }
    }
    const nbStone = Math.floor(total / 1000);
    const nbItems = Math.ceil((total - nbStone * 1000) / 166);
    return { stone: nbStone, item: nbItems };
  }
}
