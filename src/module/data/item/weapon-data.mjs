/* global foundry, game */
import itemDescriptionSchema from "./templates/item-description-schema.mjs";
import ItemPhysicalTemplate from "./templates/item-physical-template.mjs";
import { isCurrentSchema } from "../../migration/schema-version.mjs";
import {
  ATTACK_TYPE,
  DAMAGE_MODE,
  HB_PARTIAL_NAME,
  SAVING_THROW_CHOICES,
  WEAPON_CATEGORY,
  WEAPON_CATEGORY_CHOICES,
  WEAPON_SIZE,
  WEAPON_SIZE_CHOICES,
} from "../../constants.mjs";
import SavingThrowsTemplate from "../actor/templates/saving-throws.mjs";
import WeaponCustomTagsTemplate from "./templates/weapon-custom-tags-template.mjs";
import DamageField from "./fields/damage-field.mjs";
import PhysicalItemData from "./physical-item-data.mjs";
import { createSaveTag, withoutEmptyTags } from "./templates/item-tags.mjs";
import createSaveChatButton from "./templates/save-chat-button.mjs";

/**
 * Weapon Item Data Model
 * @see https://foundryvtt.com/api/classes/foundry.abstract.TypeDataModel.html
 * @see https://foundryvtt.wiki/en/development/api/DataModel
 * @see https://foundryvtt.com/article/system-data-models/
 */
export default class WeaponData extends PhysicalItemData {
  /** @override */
  static DEFAULT_IMG = "systems/acks/assets/default/weapon.png";

  /**
   * Define the data schema for documents of this type. The schema is populated the first time it is accessed and cached for future reuse.
   * @override
   */
  static defineSchema() {
    const { BooleanField, NumberField, SchemaField, StringField } = foundry.data.fields;

    return {
      ...super.defineSchema(),
      // common item description
      ...itemDescriptionSchema(),
      // cost and weight
      ...ItemPhysicalTemplate.schema,
      // missile weapon ranges
      range: new SchemaField({
        short: new NumberField({ initial: 0, min: 0 }),
        medium: new NumberField({ initial: 0, min: 0 }),
        long: new NumberField({ initial: 0, min: 0 }),
      }),
      // is added to favorites
      favorite: new BooleanField({ initial: false }),
      // attack throw and damage bonuses granted by the weapon
      bonus: new SchemaField({
        attack: new NumberField({ initial: 0, label: "ACKS.items.AtkBonus" }),
        damage: new NumberField({ initial: 0, label: "ACKS.items.DmgBonus" }),
      }),
      // Is weapon equipped
      equipped: new BooleanField({ initial: false }),

      // ACKS II
      size: new StringField({
        required: true,
        nullable: false,
        blank: false,
        choices: WEAPON_SIZE_CHOICES,
        initial: WEAPON_SIZE.NA,
        label: "ACKS.weapon.label.size",
      }),
      category: new StringField({
        required: true,
        nullable: false,
        blank: false,
        choices: WEAPON_CATEGORY_CHOICES,
        initial: WEAPON_CATEGORY.OTHER,
        label: "ACKS.weapon.label.category",
      }),
      // Is weapon melee
      melee: new BooleanField({ initial: true, label: "ACKS.items.Melee" }),
      // Is weapon missile
      missile: new BooleanField({ initial: false, label: "ACKS.items.Missile" }),
      // saving throw
      save: new StringField({ blank: true, choices: SAVING_THROW_CHOICES, initial: "", label: "ACKS.spells.Save" }),
      // special weapon properties (RR 127)
      special: new SchemaField({
        cleave: new BooleanField({ initial: false, label: "ACKS.weapon.label.cleave" }),
        entangling: new BooleanField({ initial: false, label: "ACKS.weapon.label.entangling" }),
        flexible: new BooleanField({ initial: false, label: "ACKS.weapon.label.flexible" }),
        handy: new BooleanField({ initial: false, label: "ACKS.weapon.label.handy" }),
        impact: new BooleanField({ initial: false, label: "ACKS.weapon.label.impact" }),
        incapacitating: new BooleanField({ initial: false, label: "ACKS.weapon.label.incapacitating" }),
        long: new BooleanField({ initial: false, label: "ACKS.weapon.label.long" }),
        mounted: new BooleanField({ initial: false, label: "ACKS.weapon.label.mounted" }),
        silver: new BooleanField({ initial: false, label: "ACKS.weapon.label.silver" }),
        slow: new BooleanField({ initial: false, label: "ACKS.weapon.label.slow" }),
        thrown: new BooleanField({ initial: false, label: "ACKS.weapon.label.thrown" }),
      }),
      // cleave limit
      cleaveLimit: new SchemaField({
        numeric: new NumberField({ initial: 2, integer: true, label: "Cleave Limit" }),
        addStrMod: new BooleanField({ initial: false, label: "Add STR mod to Cleave Limit" }),
      }),
      // weapon damage
      damage: new SchemaField({
        base: new DamageField(),
        // alternate damage, e.g. a medium weapon gripped two-handed
        alternate: new DamageField(), //TODO: initialize formula to empty string
      }),
      // custom tags
      ...WeaponCustomTagsTemplate.schema,
    };
  }

  //region DERIVED PROPERTIES

  /**
   * Whether this weapon is a ranged weapon, determined by the `missile` property or the `thrown` special property.
   * @return {boolean}
   */
  get isRanged() {
    return this.missile || this.special?.thrown;
  }

  /**
   * Whether this is a Natural Weapon: a part of the creature's own body, not a weapon it wields.
   * @return {boolean}
   */
  get isNatural() {
    return this.category === WEAPON_CATEGORY.NATURAL;
  }

  /**
   * Whether this weapon is a thrown weapon.
   * @return {boolean}
   */
  get isThrown() {
    return this.special?.thrown ?? false;
  }

  /**
   * Whether this weapon can have an alternate damage formula (e.g. a medium melee weapon gripped two-handed).
   * @return {boolean}
   */
  get hasAlternateDamage() {
    return this.size === WEAPON_SIZE.MEDIUM && this.melee;
  }

  /**
   * Returns the partial name for the weapon description template.
   * @return {string}
   */
  get descriptionPartialName() {
    return HB_PARTIAL_NAME.ITEM_WEAPON_DESC;
  }

  /**
   * Get the list of attack types for this weapon.
   * @return {ATTACK_TYPE[]}
   */
  getAttackTypes() {
    /** @type {ATTACK_TYPE[]} */
    const attackTypes = [];
    if (this.melee) {
      attackTypes.push(ATTACK_TYPE.MELEE);
    }
    if (this.missile) {
      attackTypes.push(ATTACK_TYPE.MISSILE);
    }
    if (this.isThrown) {
      attackTypes.push(ATTACK_TYPE.THROWN);
    }
    return attackTypes;
  }

  /**
   * Damage modes available for the given attack type. The alternate formula is only available for melee
   * attacks, and only for weapons that can have one and have that formula set.
   * @param {ATTACK_TYPE} attackType
   * @return {DAMAGE_MODE[]}
   */
  getDamageModes(attackType) {
    const isMeleeAttack = attackType === ATTACK_TYPE.MELEE;
    const hasAlternate = this.hasAlternateDamage && this.damage.alternate.formula.trim() !== "";
    return isMeleeAttack && hasAlternate ? [DAMAGE_MODE.BASE, DAMAGE_MODE.ALTERNATE] : [DAMAGE_MODE.BASE];
  }

  /**
   * @param {DAMAGE_MODE} damageMode
   * @return {string} damage formula for the given mode
   */
  getDamageFormula(damageMode) {
    return damageMode === DAMAGE_MODE.ALTERNATE ? this.damage.alternate.formula : this.damage.base.formula;
  }

  /**
   * Attack throw modifiers granted by this weapon.
   * @return {TNumValueWithLabel[]}
   */
  getAttackThrowModifiers() {
    return [{ label: game.i18n.localize("ACKS.throw.modifier.weapon"), value: this.bonus.attack }];
  }

  /**
   * Damage modifiers granted by this weapon.
   * @return {TNumValueWithLabel[]}
   */
  getDamageModifiers() {
    return [{ label: game.i18n.localize("ACKS.throw.modifier.weapon"), value: this.bonus.damage }];
  }

  /** @override */
  prepareDerivedData() {
    // we don't call prepareDerivedData on `damage.alternate` cause we only care about damage formula from it.
    this.damage.base.prepareDerivedData();
  }

  /**
   * @override
   * @return {TItemTag[]}
   */
  get tags() {
    const damage = this.getDamageModes(ATTACK_TYPE.MELEE)
      .map((mode) => this.getDamageFormula(mode).trim())
      .filter(Boolean)
      .join(" / ");
    return withoutEmptyTags([{ label: damage, icon: "fa-solid fa-tint" }, ...this.sheetTags]);
  }

  /**
   * Everything but the damage, which the sheet shows on its own.
   * @override
   * @return {TItemTag[]}
   */
  get sheetTags() {
    return withoutEmptyTags([
      ...this.#propertyTags,
      ...this.specialTags,
      createSaveTag(this.save),
      ...Array.from(this.customTags, (label) => ({ label })),
    ]);
  }

  /**
   * Item Tags for the size, the ways to attack and the range.
   * @return {TItemTag[]}
   */
  get #propertyTags() {
    /** @type {TItemTag[]} */
    const tags = [];
    if (this.melee) {
      if (this.size !== WEAPON_SIZE.NA) {
        tags.push({ label: game.i18n.localize(WEAPON_SIZE_CHOICES[this.size]) });
      }
      tags.push({ label: game.i18n.localize("ACKS.items.Melee") });
    }
    if (this.missile) {
      tags.push({ label: game.i18n.localize("ACKS.items.Missile") });
    }
    if (this.isRanged) {
      const { short, medium, long } = this.range;
      tags.push({ label: `${short}/${medium}/${long}`, icon: "fa-solid fa-bullseye" });
    }
    return tags;
  }

  /**
   * The Item Tags for the special properties, shown in the weapon's inventory row.
   * @return {TItemTag[]}
   */
  get specialTags() {
    return Object.keys(this.special)
      .filter((key) => this.special[key])
      .map((key) => {
        const label = game.i18n.localize(`ACKS.weapon.label.${key}`);
        if (key !== "cleave") {
          return { label };
        }
        const strMod = this.cleaveLimit.addStrMod ? game.i18n.localize("ACKS.weapon.label.cleaveAddStrMod") : "";
        return { label: `${label} ${this.cleaveLimit.numeric}${strMod}` };
      });
  }

  //endregion DERIVED PROPERTIES

  /**
   * Make an attack throw with the weapon.
   * @override
   * @param {TItemRollOptions} [options]
   * @return {Promise<boolean>} whether the attack was made; false when the dialog was dismissed
   */
  async use({ skipDialog } = {}) {
    const item = this.parent;
    return !!(await item.actor.makeAttackThrow({ item, skipDialog }));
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

    return context;
  }

  //region DATA MIGRATION

  /**
   * @inheritDoc
   * @override
   */
  static migrateData(source) {
    if (isCurrentSchema(source)) {
      return super.migrateData(source);
    }

    SavingThrowsTemplate.migrateSaveValue(source);
    ItemPhysicalTemplate.migrateWeightToWeight6(source);
    ItemPhysicalTemplate.migrateQuantityToNumber(source);
    this.migrateDamageStringToObject(source);
    this.migrateBonusNumberToObject(source);
    WeaponCustomTagsTemplate.migrateTags(source);

    return super.migrateData(source);
  }

  /**
   * @param {object} source  The candidate source data from which the model will be constructed.
   */
  static migrateDamageStringToObject(source) {
    if (foundry.utils.getType(source.damage) === "string") {
      const damageFormula = source.damage;

      source.damage = {
        base: {
          formula: damageFormula,
          types: [],
          extraordinary: false,
        },
        alternate: {
          formula: "",
          types: [],
          extraordinary: false,
        },
      };
    }
  }

  /**
   * Converts the legacy numeric attack bonus into the `{ attack, damage }` object.
   * @param {object} source  The candidate source data from which the model will be constructed.
   */
  static migrateBonusNumberToObject(source) {
    if (Object.hasOwn(source, "bonus") && foundry.utils.getType(source.bonus) !== "Object") {
      source.bonus = {
        attack: Number(source.bonus) || 0,
        damage: 0,
      };
    }
  }

  //endregion DATA MIGRATION
}
