/* global foundry, game */
import ACKSActorSheetV2 from "./actor-sheet-v2.mjs";
import { AcksUtility } from "../util/acks-utility.mjs";
import { AcksHtmlUtil } from "../util/html-util.mjs";
import {
  activateAttackRoutine,
  clearAttackRoutine,
  deleteAttackRoutine,
  getAttackRoutine,
  getSlotWeapons,
  hasUsedAttacks,
  makeRoutineAttack,
  prepareAttackRoutines,
  restoreAttacks,
  saveAttackRoutine,
  setAttacksLeft,
} from "../attack-routine/attack-routine.mjs";
import * as ACKSDialog from "../dialog/index.mjs";
import { ENCOUNTER_PLACE, ENCOUNTER_SETTING, MONSTER_SAVING_THROW_LUT } from "../constants.mjs";
import { encounterEntryExists, referenceableEntries } from "../data/actor/templates/encounter.mjs";
import { MONSTER_ENTRY_SECTIONS } from "../data/actor/templates/monster-entry.mjs";
import {
  describeEncounterEntry,
  encounterEntryName,
  encounterEntryProblem,
  encounterSettingProblem,
} from "../roll/encounter-roll.mjs";

const { TextEditor } = foundry.applications.ux;

export default class ACKSMonsterSheetV2 extends ACKSActorSheetV2 {
  /** @override */
  static DEFAULT_OPTIONS = {
    classes: ["monster-v2"],
    actions: {
      rollEncounter: ACKSMonsterSheetV2.#rollEncounter,
      rollEncounterEntry: ACKSMonsterSheetV2.#rollEncounterEntry,
      rollHP: ACKSMonsterSheetV2.#rollHP,
      addAttackRoutine: ACKSMonsterSheetV2.#addAttackRoutine,
      editAttackRoutine: ACKSMonsterSheetV2.#editAttackRoutine,
      useAttackRoutine: ACKSMonsterSheetV2.#useAttackRoutine,
      stopAttackRoutine: ACKSMonsterSheetV2.#stopAttackRoutine,
      restoreRoutineAttacks: ACKSMonsterSheetV2.#restoreRoutineAttacks,
      setRoutineAttacksLeft: ACKSMonsterSheetV2.#setRoutineAttacksLeft,
      makeRoutineAttack: ACKSMonsterSheetV2.#makeRoutineAttack,
      rollReaction: ACKSMonsterSheetV2.#rollReaction,
      generateSaves: ACKSMonsterSheetV2.#generateSaves,
      addTreasureType: ACKSMonsterSheetV2.#addTreasureType,
      addTrainedValue: ACKSMonsterSheetV2.#addTrainedValue,
      deleteTrainedValue: ACKSMonsterSheetV2.#deleteTrainedValue,
      deleteTreasureType: ACKSMonsterSheetV2.#deleteTreasureType,
      unlinkTreasureTable: ACKSMonsterSheetV2.#unlinkTreasureTable,
      addCreatureType: ACKSMonsterSheetV2.#addCreatureType,
      editCreatureType: ACKSMonsterSheetV2.#editCreatureType,
      deleteCreatureType: ACKSMonsterSheetV2.#deleteCreatureType,
    },
  };

  /** @override */
  static TABS = {
    primary: {
      tabs: [
        { id: "attributes", label: "ACKS.category.attributes" },
        { id: "primaryCharacteristics", label: "ACKS.category.primaryCharacteristics" },
        { id: "secondaryCharacteristics", label: "ACKS.category.secondaryCharacteristics" },
        { id: "encounter", label: "ACKS.category.encounter" },
        { id: "entry", label: "ACKS.category.entry" },
        { id: "inventory", label: "ACKS.category.inventory" },
        { id: "spells", label: "ACKS.category.spells" },
        { id: "effects", label: "ACKS.category.effects" },
      ],
      initial: "attributes",
    },
  };

  /** @override */
  tabGroups = {
    primary: "attributes",
  };

  /**
   * Prepare application tab data for a single tab group.
   * @param {string} group The ID of the tab group to prepare
   * @returns {Record<string, ApplicationTab>}
   * @protected
   */
  _prepareTabs(group) {
    const tabs = super._prepareTabs(group);
    // if item can't have Active Effects remove corresponding tab
    if (!this.actor.system.spells.enabled) {
      delete tabs.spells;
    }
    return tabs;
  }

  /** @override */
  static PARTS = {
    header: {
      template: "systems/acks/templates/actors/v2/header-monster.hbs",
    },
    tabs: {
      template: "templates/generic/tab-navigation.hbs",
    },
    attributes: {
      template: "systems/acks/templates/actors/v2/attributes-monster.hbs",
    },
    primaryCharacteristics: {
      template: "systems/acks/templates/actors/v2/primary-characteristics.hbs",
    },
    secondaryCharacteristics: {
      template: "systems/acks/templates/actors/v2/secondary-characteristics-monster.hbs",
    },
    encounter: {
      template: "systems/acks/templates/actors/v2/encounter-monster.hbs",
    },
    entry: {
      template: "systems/acks/templates/actors/v2/entry-monster.hbs",
    },
    inventory: {
      template: "systems/acks/templates/actors/v2/inventory.hbs",
    },
    spells: {
      template: "systems/acks/templates/actors/v2/spells.hbs",
    },
    effects: {
      template: "systems/acks/templates/actors/v2/effects.hbs",
      templates: ["systems/acks/templates/items/v2/common/item-active-effects.hbs"],
    },
  };

  /** @override */
  get _canEditCreatureTypes() {
    return this.isEditable;
  }

  /** @override */
  get _canEditNormalLoad() {
    return this.isEditable;
  }

  /** @override */
  get _alwaysShowCoins() {
    return false;
  }

  /**
   * Prepare context that is specific to only a single rendered part.
   *
   * It is recommended to augment or mutate the shared context so that downstream methods like _onRender have
   * visibility into the data that was used for rendering. It is acceptable to return a different context object
   * rather than mutating the shared context at the expense of this transparency.
   *
   * @param {string} partId                         The part being rendered
   * @param {ApplicationRenderContext} context      Shared context provided by _prepareContext
   * @param {HandlebarsRenderOptions} options       Options which configure application rendering behavior
   * @returns {Promise<ApplicationRenderContext>}   Context data for a specific part
   * @protected
   */
  async _preparePartContext(partId, context, options) {
    context = await super._preparePartContext(partId, context, options);

    context.tab = context.tabs[partId];

    switch (partId) {
      case "attributes":
        context.attackRoutines = prepareAttackRoutines(this.actor);
        break;
      case "effects":
        context = await this._prepareEffectsContext(context);
        break;
      case "secondaryCharacteristics":
        context.secondary = this.#prepareSecondaryContext();
        break;
      case "encounter":
        context.encounter = this.#prepareEncounterContext();
        context.treasureTypes = await this.#prepareTreasureTypesContext();
        break;
      case "entry":
        context.monsterEntry = await this.#prepareMonsterEntryContext();
        break;
      default:
        break;
    }

    return context;
  }

  /**
   * Prepare context for Effects Tab
   * @param {ApplicationRenderContext} context
   * @return {Promise<ApplicationRenderContext>}
   * @private
   */
  async _prepareEffectsContext(context) {
    context.effects = await AcksUtility.prepareActiveEffectCategories(this.actor.allApplicableEffects());

    return context;
  }

  /**
   * Context for the Secondary Characteristics tab: the Lifespan and Untrained Value columns and the Trained Value rows.
   * Baby always starts at 0, so its Lifespan column is not an input: it shows 0, or E for an Oviparous creature.
   * @return {{untrainable: boolean, lifespan: object[], untrainedValue: object[], trainedValues: object[]}}
   */
  #prepareSecondaryContext() {
    const { schema, training, lifespan, untrainedValue, trainedValues } = this.actor.system;
    const ageLabel = (age) => game.i18n.localize(`ACKS.ageCategory.${age}`);
    // the ages, without the Indefinite and Oviparous flags
    const ages = Object.entries(schema.fields.lifespan.fields)
      .filter(([, field]) => field instanceof foundry.data.fields.NumberField)
      .map(([age]) => age);
    return {
      untrainable: training.period === null,
      lifespan: [
        {
          key: "baby",
          label: ageLabel("baby"),
          value: lifespan.oviparous ? game.i18n.localize("ACKS.lifespan.egg") : "0",
        },
        ...ages.map((age) => ({
          key: age,
          label: ageLabel(age),
          name: `system.lifespan.${age}`,
          value: lifespan[age],
        })),
      ],
      untrainedValue: Object.keys(schema.fields.untrainedValue.fields).map((age) => ({
        label: ageLabel(age),
        name: `system.untrainedValue.${age}`,
        value: untrainedValue[age],
      })),
      trainedValues: trainedValues.map((row, index) => ({
        ...row,
        index,
        name: `system.trainedValues.${index}`,
      })),
    };
  }

  /**
   * Context for the Encounter tab: one section per setting, each with its two Encounter Entries.
   * @return {object}
   */
  #prepareEncounterContext() {
    const encounter = this.actor.system.encounter;
    const settings = Object.values(ENCOUNTER_SETTING).map((setting) => ({
      setting,
      label: game.i18n.localize(`ACKS.encounter.${setting}`),
      // a roll button is disabled when its roll would fail; the reason is its tooltip
      problem: encounterSettingProblem(encounter, setting),
      entries: Object.values(ENCOUNTER_PLACE).map((place) => {
        const key = `${setting}.${place}`;
        const entry = foundry.utils.getProperty(encounter, key);
        const exists = encounterEntryExists(entry);
        const allowed = referenceableEntries(encounter, key);
        const options = [
          { value: "", label: game.i18n.localize("ACKS.encounter.creatures") },
          ...allowed.map((other) => ({ value: other, label: encounterEntryName(encounter, other) })),
        ];
        // keep a stored reference the picker would hide, so a submit does not drop it silently
        if (entry.entryRef && !allowed.includes(entry.entryRef)) {
          options.push({
            value: entry.entryRef,
            label: game.i18n.format("ACKS.encounter.invalidRef", {
              name: encounterEntryName(encounter, entry.entryRef),
            }),
          });
        }
        return {
          key,
          label: game.i18n.localize(`ACKS.encounter.${place}`),
          name: `system.encounter.${key}`,
          entry,
          summary: exists ? describeEncounterEntry(encounter, key) : game.i18n.localize("ACKS.encounter.none"),
          problem: encounterEntryProblem(encounter, key),
          options,
        };
      }),
    }));
    return { lairChance: encounter.lairChance, settings };
  }

  /**
   * Context for the Entry tab: the Monster Entry sections in book order, each with its enriched text. A user who can
   * edit the monster gets all of them; anyone else only those that show something.
   * @return {Promise<{key: string, label: string, name: string, value: string, enriched: string}[]>}
   */
  async #prepareMonsterEntryContext() {
    const monsterEntry = this.actor.system.details.monsterEntry;
    const sections = await Promise.all(
      MONSTER_ENTRY_SECTIONS.map(async (key) => ({
        key,
        label: game.i18n.localize(`ACKS.monsterEntry.${key}`),
        name: `system.details.monsterEntry.${key}`,
        value: monsterEntry[key],
        enriched: await TextEditor.implementation.enrichHTML(monsterEntry[key], {
          relativeTo: this.actor,
          secrets: this.actor.isOwner,
        }),
      })),
    );
    return this.isEditable ? sections : sections.filter((section) => AcksHtmlUtil.showsContent(section.enriched));
  }

  /**
   * Context for the Treasure Types rows, with each linked table as an enriched link.
   * @return {Promise<object[]>}
   */
  async #prepareTreasureTypesContext() {
    return Promise.all(
      this.actor.system.details.treasureTypes.map(async (treasureType, index) => ({
        ...treasureType,
        index,
        link: treasureType.table ? await TextEditor.implementation.enrichHTML(`@UUID[${treasureType.table}]`) : "",
      })),
    );
  }

  /**
   * Roll the whole Dungeon or Wilderness Encounter named by the button's `data-setting`.
   * @param {PointerEvent} _event
   * @param {HTMLElement} target
   */
  static #rollEncounter(_event, target) {
    void this.actor.rollEncounter(target.dataset.setting);
  }

  /**
   * Roll the Encounter Entry of the clicked row.
   * @param {PointerEvent} _event
   * @param {HTMLElement} target
   */
  static #rollEncounterEntry(_event, target) {
    void this.actor.rollEncounterEntry(target.closest("[data-entry]").dataset.entry);
  }

  /**
   *
   * @param {PointerEvent} _event
   * @param {HTMLElement} _target
   */
  static #rollHP(_event, _target) {
    this.actor.rollHP();
  }

  /**
   * Ask for a new Attack Routine and add it.
   */
  static async #addAttackRoutine() {
    const result = await ACKSDialog.editAttackRoutine(this.actor);
    if (result) await saveAttackRoutine(this.actor, result);
  }

  /**
   * Edit or delete the clicked Attack Routine.
   * @param {PointerEvent} _event
   * @param {HTMLElement} target
   */
  static async #editAttackRoutine(_event, target) {
    const id = ACKSMonsterSheetV2.#getRoutineId(target);
    const result = await ACKSDialog.editAttackRoutine(this.actor, getAttackRoutine(this.actor, id));
    if (result === "delete") {
      if (game.settings.get("acks", "confirmDeletion") && !(await ACKSDialog.confirmDeletion())) return;
      await deleteAttackRoutine(this.actor, id);
    } else if (result) {
      await saveAttackRoutine(this.actor, { id, ...result });
    }
  }

  /**
   * Use the clicked Attack Routine this round. Switching after attacking with another one needs confirming.
   * @param {PointerEvent} _event
   * @param {HTMLElement} target
   */
  static async #useAttackRoutine(_event, target) {
    const id = ACKSMonsterSheetV2.#getRoutineId(target);
    if (hasUsedAttacks(this.actor)) {
      const confirmed = await ACKSDialog.confirm(
        game.i18n.localize("ACKS.attackRoutine.switch.title"),
        game.i18n.localize("ACKS.attackRoutine.switch.message"),
      );
      if (!confirmed) return;
    }
    await activateAttackRoutine(this.actor, id);
  }

  static #stopAttackRoutine() {
    void clearAttackRoutine(this.actor);
  }

  static #restoreRoutineAttacks() {
    void restoreAttacks(this.actor);
  }

  /**
   * Correct the attacks left by clicking a dot.
   * @param {PointerEvent} _event
   * @param {HTMLElement} target
   */
  static #setRoutineAttacksLeft(_event, target) {
    void setAttacksLeft(this.actor, ACKSMonsterSheetV2.#getEntryIndex(target), Number(target.dataset.left));
  }

  /**
   * @param {PointerEvent} event
   * @param {HTMLElement} target
   */
  static #makeRoutineAttack(event, target) {
    this.#attackWithRoutine(event, target);
  }

  /**
   * Make the attack of the clicked entry of the active Attack Routine.
   * @param {PointerEvent} event
   * @param {HTMLElement} target
   * @param {string} [weaponId]  Weapon chosen for the weapon slot
   */
  #attackWithRoutine(event, target, weaponId) {
    const skipDialog = Boolean(event[game.settings.get("acks", "skip-dialog-key")]);
    void makeRoutineAttack(this.actor, ACKSMonsterSheetV2.#getEntryIndex(target), { weaponId, skipDialog });
  }

  /** @return {string} id of the Attack Routine around an element */
  static #getRoutineId(target) {
    return target.closest("[data-routine-id]").dataset.routineId;
  }

  /** @return {number} index of the Attack Routine entry around an element */
  static #getEntryIndex(target) {
    return Number(target.closest("[data-entry]").dataset.entry);
  }

  /** @override */
  async _onRender(context, options) {
    await super._onRender(context, options);

    // The weapon slot of an Attack Routine asks which weapon to use. The listener goes with the re-rendered block.
    const routines = this.element.querySelector(".attack-routines");
    if (routines && this.isEditable) {
      const weapons = getSlotWeapons(this.actor).map((weapon) => ({
        label: weapon.name,
        onClick: (event, target) => this.#attackWithRoutine(event, target, weapon.id),
      }));
      new foundry.applications.ux.ContextMenu.implementation(routines, "[data-weapon-menu]", weapons, {
        eventName: "click",
        fixed: true,
        relative: "target",
        jQuery: false,
      });
    }
  }

  /**
   *
   * @param {PointerEvent} event
   * @param {HTMLElement} _target
   */
  static #rollReaction(event, _target) {
    void this.actor.rollReaction({ event });
  }

  /**
   *
   * @param {PointerEvent} _event
   * @param {HTMLElement} _target
   */
  static async #generateSaves(_event, _target) {
    const result = await ACKSDialog.chooseMonsterHitDice();
    if (result) {
      const monsterHD = result.monsterHD;
      const savingThrows = MONSTER_SAVING_THROW_LUT[monsterHD];
      await this.actor.updateSavingThrows(savingThrows);
    }
  }

  /**
   * Current Treasure Types as plain objects, safe to change and write back.
   * @return {object[]}
   */
  #treasureTypesSource() {
    return this.actor.system.toObject().details.treasureTypes;
  }

  /**
   * Index of the Treasure Type row that was clicked.
   * @param {HTMLElement} target
   * @return {number}
   */
  static #treasureTypeIndex(target) {
    return Number(target.closest(".treasure-type[data-index]").dataset.index);
  }

  /**
   * Add an empty Treasure Type row.
   * @param {PointerEvent} _event
   * @param {HTMLElement} _target
   */
  static async #addTreasureType(_event, _target) {
    const treasureTypes = this.#treasureTypesSource();
    treasureTypes.push({ name: "", note: "", table: null });
    await this.actor.update({ "system.details.treasureTypes": treasureTypes });
  }

  /**
   * Remove the clicked Treasure Type.
   * @param {PointerEvent} _event
   * @param {HTMLElement} target
   */
  static async #deleteTreasureType(_event, target) {
    const treasureTypes = this.#treasureTypesSource();
    treasureTypes.splice(ACKSMonsterSheetV2.#treasureTypeIndex(target), 1);
    await this.actor.update({ "system.details.treasureTypes": treasureTypes });
  }

  /**
   * Remove the table link of the clicked Treasure Type, keeping its name and note.
   * @param {PointerEvent} _event
   * @param {HTMLElement} target
   */
  static async #unlinkTreasureTable(_event, target) {
    const treasureTypes = this.#treasureTypesSource();
    const treasureType = treasureTypes[ACKSMonsterSheetV2.#treasureTypeIndex(target)];
    if (!treasureType) return;
    treasureType.table = null;
    await this.actor.update({ "system.details.treasureTypes": treasureTypes });
  }

  /**
   * Current Trained Values as plain objects, safe to change and write back.
   * @return {object[]}
   */
  #trainedValuesSource() {
    return this.actor.system.toObject().trainedValues;
  }

  /**
   * Index of the Trained Value row that was clicked.
   * @param {HTMLElement} target
   * @return {number}
   */
  static #trainedValueIndex(target) {
    return Number(target.closest(".trained-value[data-index]").dataset.index);
  }

  /**
   * Add an empty Trained Value row.
   * @param {PointerEvent} _event
   * @param {HTMLElement} _target
   */
  static async #addTrainedValue(_event, _target) {
    const trainedValues = this.#trainedValuesSource();
    trainedValues.push({ value: null, role: "" });
    await this.actor.update({ "system.trainedValues": trainedValues });
  }

  /**
   * Remove the clicked Trained Value.
   * @param {PointerEvent} _event
   * @param {HTMLElement} target
   */
  static async #deleteTrainedValue(_event, target) {
    const trainedValues = this.#trainedValuesSource();
    trainedValues.splice(ACKSMonsterSheetV2.#trainedValueIndex(target), 1);
    await this.actor.update({ "system.trainedValues": trainedValues });
  }

  /**
   * Current Creature Types as plain objects, safe to change and write back.
   * @return {TCreatureType[]}
   */
  #creatureTypesSource() {
    return this.actor.system.toObject().creatureTypes;
  }

  /**
   * Index of the Creature Type chip that was clicked.
   * @param {HTMLElement} target
   * @return {number}
   */
  static #creatureTypeIndex(target) {
    return Number(target.closest("[data-index]").dataset.index);
  }

  /**
   * Add a Creature Type.
   * @param {PointerEvent} _event
   * @param {HTMLElement} _target
   */
  static async #addCreatureType(_event, _target) {
    const creatureTypes = this.#creatureTypesSource();
    const entry = await ACKSDialog.inputCreatureType({ takenTypes: creatureTypes.map((t) => t.type) });
    if (!entry) return;
    creatureTypes.push(entry);
    await this.actor.update({ "system.creatureTypes": creatureTypes });
  }

  /**
   * Edit the clicked Creature Type.
   * @param {PointerEvent} _event
   * @param {HTMLElement} target
   */
  static async #editCreatureType(_event, target) {
    const index = ACKSMonsterSheetV2.#creatureTypeIndex(target);
    const creatureTypes = this.#creatureTypesSource();
    const current = creatureTypes[index];
    if (!current) return;
    const entry = await ACKSDialog.inputCreatureType({ current, takenTypes: creatureTypes.map((t) => t.type) });
    if (!entry) return;
    creatureTypes[index] = entry;
    await this.actor.update({ "system.creatureTypes": creatureTypes });
  }

  /**
   * Remove the clicked Creature Type.
   * @param {PointerEvent} _event
   * @param {HTMLElement} target
   */
  static async #deleteCreatureType(_event, target) {
    const index = ACKSMonsterSheetV2.#creatureTypeIndex(target);
    const creatureTypes = this.#creatureTypesSource();
    creatureTypes.splice(index, 1);
    await this.actor.update({ "system.creatureTypes": creatureTypes });
  }

  /**
   * A dropped RollTable adds a Treasure Type named after it and linked to it. Nothing is rolled.
   * @param {DragEvent} _event The initiating drop event
   * @param {RollTable} rollTable The dropped RollTable document
   * @return {Promise<RollTable|null>} the dropped RollTable, or null if nothing was added
   * @protected
   * @override
   */
  async _onDropRollTable(_event, rollTable) {
    if (!this.actor.isOwner) {
      return null;
    }

    const treasureTypes = this.#treasureTypesSource();
    treasureTypes.push({ name: rollTable.name, note: "", table: rollTable.uuid });
    await this.actor.update({ "system.details.treasureTypes": treasureTypes });
    return rollTable;
  }
}
