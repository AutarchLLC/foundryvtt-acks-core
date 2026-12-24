/* global foundry, game, ui, Item */
import {
  CREATURE_TYPE_CHOICES,
  ITEM_TYPE,
  OTHER_SENSE_CHOICES,
  PHYSICAL_ITEM_TYPES,
  VISUAL_SENSE_CHOICES,
} from "../constants.mjs";
import { creatureTypeLabel } from "../data/actor/templates/creature-types.mjs";
import { formatHitDice, parseHitDiceCount } from "../data/actor/templates/hit-dice.mjs";
import { DEFAULT_BASE_HEALING_RATE, isProportionalHealing } from "../data/actor/templates/base-healing-rate.mjs";
import { senseLabel } from "../data/actor/templates/senses.mjs";
import ModifiedFormula from "../roll/modified-formula.mjs";
import { AcksHtmlUtil } from "../util/html-util.mjs";
import * as ACKSDialog from "../dialog/index.mjs";
import ActorTweaksConfig from "../apps/actor-tweaks-config.mjs";
import AcksEffectUtil from "../effect/acks-effect-util.mjs";

const { HandlebarsApplicationMixin } = foundry.applications.api;
const { ActorSheetV2 } = foundry.applications.sheets;

/**
 * @see https://foundryvtt.wiki/en/development/api/applicationv2
 * @see https://foundryvtt.com/api/classes/foundry.applications.sheets.ActorSheetV2.html
 */
export default class ACKSActorSheetV2 extends HandlebarsApplicationMixin(ActorSheetV2) {
  static DEFAULT_OPTIONS = {
    classes: ["acks", "actor-v2"],
    position: {
      // initial size of the window
      width: 800,
      height: 700,
    },
    form: {
      submitOnChange: true,
      closeOnSubmit: false,
      submitOnClose: true,
    },
    window: {
      resizable: true,
      controls: [
        {
          icon: "fas fa-screwdriver-wrench",
          label: "ACKS.dialog.tweaks",
          action: "showTweaksDialog",
          ownership: "OWNER",
          visible: ACKSActorSheetV2.#canShowTweaksBtn,
        },
      ],
    },
    actions: {
      showTweaksDialog: ACKSActorSheetV2.#showTweaksDialog,
      rollHitDice: ACKSActorSheetV2.#rollHitDice,
      rollBaseHealingRate: ACKSActorSheetV2.#rollBaseHealingRate,
      rollMorale: ACKSActorSheetV2.#rollMorale,
      rollLoyalty: ACKSActorSheetV2.#rollLoyalty,
      rollSave: ACKSActorSheetV2.#rollSave,
      rollAttribute: ACKSActorSheetV2.#rollAttribute,
      rollAttack: ACKSActorSheetV2.#rollAttack,
      toggleSummary: ACKSActorSheetV2.#toggleSummary,
      itemShow: ACKSActorSheetV2.#itemShow,
      itemEdit: ACKSActorSheetV2.#itemEdit,
      itemDelete: ACKSActorSheetV2.#itemDelete,
      itemCreate: ACKSActorSheetV2.#itemCreate,
      itemUse: ACKSActorSheetV2.#itemUse,
      itemToggleFavorite: ACKSActorSheetV2.#itemToggleFavorite,
      itemToggleEquipped: ACKSActorSheetV2.#itemToggleEquipped,
      hirelingShow: ACKSActorSheetV2.#hirelingShow,
      hirelingLoyalty: ACKSActorSheetV2.#hirelingLoyalty,
      hirelingMorale: ACKSActorSheetV2.#hirelingMorale,
      hirelingDelete: ACKSActorSheetV2.#hirelingDelete,
      toggleListSection: AcksHtmlUtil.toggleListSection,
      resetSpellSlots: ACKSActorSheetV2.#resetSpellSlots,
      createEffect: ACKSActorSheetV2.#addEffect,
      toggleEffect: ACKSActorSheetV2.#toggleEffect,
      editEffect: ACKSActorSheetV2.#editEffect,
      deleteEffect: ACKSActorSheetV2.#deleteEffect,
    },
  };

  /**
   * Can current user see Tweaks button?
   * TODO: seems redundant - it is not visible to player if he is not owner even when this returns true. why?
   * @return {boolean}
   */
  static #canShowTweaksBtn() {
    return this.isEditable && (game.user.isGM || this.actor.isOwner);
  }

  static #showTweaksDialog() {
    const config = { document: this.actor };

    return new ActorTweaksConfig(config).render(true);
  }

  /**
   *
   * @param {PointerEvent} event
   * @param {HTMLElement} target
   */
  static #resetSpellSlots(event, target) {
    const spells = target.closest(".item-list-section.spells").querySelectorAll(".item");
    for (const spell of spells) {
      const item = AcksHtmlUtil.getActorItemFromDOM(spell, this.actor);
      void item.update({
        "system.cast": 0,
        "system.memorized": 0,
      });
    }
  }

  /**
   *
   * @param {PointerEvent} event
   * @param {HTMLElement} _target
   */
  static #rollHitDice(event, _target) {
    this.actor.rollHitDice({ event });
  }

  /**
   * @param {PointerEvent} event
   * @param {HTMLElement} _target
   */
  static #rollBaseHealingRate(event, _target) {
    this.actor.rollBHR({ event });
  }

  /**
   *
   * @param {PointerEvent} event
   * @param {HTMLElement} _target
   */
  static #rollMorale(event, _target) {
    this.actor.rollMorale({ event });
  }

  /**
   *
   * @param {PointerEvent} event
   * @param {HTMLElement} _target
   */
  static #rollLoyalty(event, _target) {
    this.actor.rollLoyalty({ event });
  }

  /**
   *
   * @param {PointerEvent} event
   * @param {HTMLElement} target
   */
  static #rollSave(event, target) {
    const save = target.dataset.save;
    this.actor.rollSave(save, { event });
  }

  /**
   * Roll an Attribute check against the clicked Attribute's score.
   * @param {PointerEvent} event
   * @param {HTMLElement} target
   */
  static #rollAttribute(event, target) {
    this.actor.rollCheck(target.dataset.attribute, { event });
  }

  /**
   * Handler for a generic attack throw without an item: any attack type can be chosen and no damage is rolled.
   * The clicked button's `data-attack` preselects the attack type.
   * @param {PointerEvent} event
   * @param {HTMLElement} target
   */
  static #rollAttack(event, target) {
    const skipKey = game.settings.get("acks", "skip-dialog-key");
    void this.actor.makeAttackThrow({
      attackType: target.dataset.attack ?? null,
      skipDialog: Boolean(event[skipKey]),
    });
  }

  /**
   *
   * @param {PointerEvent} event
   * @param {HTMLElement} target
   */
  static async #toggleSummary(event, target) {
    const item = AcksHtmlUtil.getActorItemFromDOM(target, this.actor);
    const itemEl = target.closest(".item");

    const summaryEl = itemEl.querySelector(".item-summary");
    if (summaryEl.classList.contains("expanded")) {
      // Collapse
      summaryEl.classList.remove("expanded");
      summaryEl.addEventListener(
        "transitionend",
        () => {
          if (!summaryEl.classList.contains("expanded")) {
            summaryEl.innerHTML = "";
          }
        },
        { once: true },
      );
    } else {
      // Expand
      const enrichmentOptions = {
        secrets: game.user.isGM,
        relativeTo: item,
      };
      const enriched = await foundry.applications.ux.TextEditor.implementation.enrichHTML(
        item.system.description,
        enrichmentOptions,
      );
      const tagsHtmlString = item.getTags();
      const tags = tagsHtmlString.length > 0 ? `<ol class="tag-list unlist">${tagsHtmlString}</ol>` : "";
      summaryEl.innerHTML = `<div>${tags}${enriched}</div>`;
      summaryEl.classList.add("expanded");
    }
  }

  /**
   *
   * @param {PointerEvent} event
   * @param {HTMLElement} target
   */
  static #itemShow(event, target) {
    const item = AcksHtmlUtil.getActorItemFromDOM(target, this.actor);
    void item.showChatCard();
  }

  /**
   *
   * @param {PointerEvent} event
   * @param {HTMLElement} target
   */
  static #itemEdit(event, target) {
    const item = AcksHtmlUtil.getActorItemFromDOM(target, this.actor);
    void item.sheet.render(true);
  }

  /**
   *
   * @param {PointerEvent} event
   * @param {HTMLElement} target
   */
  static async #itemDelete(event, target) {
    if (game.settings.get("acks", "confirmDeletion") && !(await ACKSDialog.confirmDeletion())) {
      return;
    }
    const itemId = AcksHtmlUtil.getItemIdFromDOM(target);
    await this.actor.deleteEmbeddedDocuments("Item", [itemId]);
  }

  /**
   *
   * @param {PointerEvent} event
   * @param {HTMLElement} target
   */
  static async #itemCreate(event, target) {
    const itemType = target.dataset.type;

    const itemSource = {
      name: `New ${itemType}`,
      type: itemType,
    };

    if (itemType === "choice") {
      const result = await ACKSDialog.chooseItemNameAndType();
      if (result === null) {
        return;
      } else {
        if (result.itemName === null || result.itemName === "") {
          ui.notifications.error("Item creation cancelled: no name provided."); //TODO: localization
          return;
        }

        itemSource.name = result.itemName;
        itemSource.type = result.itemType;
      }
    }

    await this.actor.createEmbeddedDocuments("Item", [itemSource]);
  }

  /**
   *
   * @param {PointerEvent} event
   * @param {HTMLElement} target
   */
  static async #itemUse(event, target) {
    const item = AcksHtmlUtil.getActorItemFromDOM(target, this.actor);
    const skipKey = game.settings.get("acks", "skip-dialog-key");
    const skipDialog = event[skipKey] ?? false;

    void item.use({ skipDialog });
  }

  /**
   * Add the clicked item to the favorites, or remove it.
   * @param {PointerEvent} event
   * @param {HTMLElement} target
   */
  static #itemToggleFavorite(event, target) {
    const item = AcksHtmlUtil.getActorItemFromDOM(target, this.actor);

    item.update({ "system.favorite": !item.system.favorite });
  }

  /**
   * Equip or unequip the clicked item.
   * @param {PointerEvent} event
   * @param {HTMLElement} target
   */
  static #itemToggleEquipped(event, target) {
    const item = AcksHtmlUtil.getActorItemFromDOM(target, this.actor);

    item.update({ "system.equipped": !item.system.equipped });
  }

  /**
   *
   * @param {PointerEvent} event
   * @param {HTMLElement} target
   */
  static #hirelingShow(event, target) {
    const hirelingId = AcksHtmlUtil.getItemIdFromDOM(target);
    this.actor.showHenchman(hirelingId);
  }

  /**
   *
   * @param {PointerEvent} event
   * @param {HTMLElement} target
   */
  static #hirelingLoyalty(event, target) {
    const hireling = this._getActorFromDOM(target);
    void hireling.rollLoyalty({ event });
  }

  /**
   *
   * @param {PointerEvent} event
   * @param {HTMLElement} target
   */
  static #hirelingMorale(event, target) {
    const hireling = this._getActorFromDOM(target);
    void hireling.rollMorale({ event });
  }

  /**
   *
   * @param {PointerEvent} event
   * @param {HTMLElement} target
   */
  static async #hirelingDelete(event, target) {
    if (game.settings.get("acks", "confirmDeletion") && !(await ACKSDialog.confirmDeletion())) {
      return;
    }
    const hirelingId = AcksHtmlUtil.getItemIdFromDOM(target);
    void this.actor.delHenchman(hirelingId);
  }

  /**
   * Handle adding new active effect.
   * @this {ACKSActorSheetV2}
   * @param {Event} event
   * @param {HTMLElement} target - add effect button
   */
  static async #addEffect(event, target) {
    const effectType = target.dataset.effectType;
    await AcksEffectUtil.addEffect(effectType, this.actor);
  }

  /**
   * Handle toggling of an active event.
   * @this {ACKSActorSheetV2}
   * @param {Event} event
   * @param {HTMLElement} target
   * @return {Promise<void>}
   */
  static async #toggleEffect(event, target) {
    const effectUuid = target.dataset.effectUuid;
    await AcksEffectUtil.toggleEffect(effectUuid);
  }

  /**
   * Handle editing of an active event.
   * @this {ACKSActorSheetV2}
   * @param {Event} event
   * @param {HTMLElement} target
   * @return {Promise<void>}
   */
  static async #editEffect(event, target) {
    const effectUuid = target.dataset.effectUuid;
    await AcksEffectUtil.editEffect(effectUuid);
  }

  /**
   * Handle deleting of an active event.
   * @this {ACKSActorSheetV2}
   * @param {Event} event
   * @param {HTMLElement} target
   * @return {Promise<void>}
   */
  static async #deleteEffect(event, target) {
    if (game.settings.get("acks", "confirmDeletion") && !(await ACKSDialog.confirmDeletion())) {
      return;
    }
    const effectUuid = target.dataset.effectUuid;
    await AcksEffectUtil.deleteEffect(effectUuid);
  }

  /**
   * Actions performed after a first render of the Application.
   * @param {ApplicationRenderContext} context      Prepared context data
   * @param {RenderOptions} options                 Provided render options
   * @returns {Promise<void>}
   * @protected
   */
  async _onRender(context, options) {
    await super._onRender(context, options);

    const itemInputs = this.element.querySelectorAll("input.item-input");
    for (const input of itemInputs) {
      input.addEventListener("change", this._onInputChange.bind(this));
    }

    const stoneWeightControls = this.element.querySelectorAll(".stone-weight__stones, .stone-weight__sixths");
    for (const control of stoneWeightControls) {
      control.addEventListener("change", this._onStoneWeightChange.bind(this));
    }
  }

  _onInputChange(event) {
    event.stopImmediatePropagation();

    const kind = event.target.dataset.kind ?? "item";
    const doc = this._getDocumentFromDOM(event.target, kind);
    const value = event.target.valueAsNumber;
    const field = event.target.dataset.name;
    if (!doc || !field || Number.isNaN(value)) {
      return;
    }

    const upd = { [field]: value };

    void doc.update(upd);
  }

  // Prepare application rendering context data for a given render request.
  // @see https://foundryvtt.wiki/en/development/api/applicationv2#_preparecontext
  async _prepareContext(options) {
    const context = {
      ...(await super._prepareContext(options)),
      actor: this.actor,
      actorFields: this.actor.system.schema.fields,
      system: this.actor.system,
      isGM: game.user.isGM,
      managerName: this.actor.getManagerName(),
      owner: this.document.isOwner,
      hirelings: this.actor.getHirelings(),
    };

    await this._prepareItems(context);

    context.totalMoneyGC = this.actor.getTotalMoneyGC();
    context.moneyEncumbrance = this.actor.system.getTotalMoneyEncumbrance();
    context.showCoins = this._alwaysShowCoins || context.owned.money.length > 0;

    context.isNew = this.actor.isNew();
    context.creatureTypes = this._prepareCreatureTypes();
    context.bodyWeight = { ...this._prepareStoneWeight(this.actor.system.bodyWeight6), editable: true };
    context.normalLoad = {
      ...this._prepareStoneWeight(this.actor.system.encumbrance.normalLoad6),
      editable: this._canEditNormalLoad,
    };
    context.movement = this._prepareMovement();
    context.senses = [
      this._prepareSenseFamily("vision", VISUAL_SENSE_CHOICES),
      this._prepareSenseFamily("other", OTHER_SENSE_CHOICES),
    ];
    context.hitDice = this._prepareHitDice();
    context.baseHealingRate = this._prepareBaseHealingRate();
    context.initiative = this._prepareInitiative();
    context.morale = this._prepareMorale();
    context.loyalty = this._prepareLoyalty();

    return context;
  }

  /**
   * Can the Creature Types be edited on this sheet? Characters are always Humanoid.
   * @return {boolean}
   * @protected
   */
  get _canEditCreatureTypes() {
    return false;
  }

  /**
   * Does the Inventory tab show the Coins section even when the actor has no Money? Otherwise it shows only once a
   * Money item is added (e.g. dropped on the sheet).
   * @return {boolean}
   * @protected
   */
  get _alwaysShowCoins() {
    return true;
  }

  /**
   * Can the Normal Load be edited on this sheet? A character's is never stored: house rules change it with Active
   * Effects.
   * @return {boolean}
   * @protected
   */
  get _canEditNormalLoad() {
    return false;
  }

  /**
   * Prepare the Movement table of the Primary Characteristics tab: a row per Movement Mode with the stored Speed
   * (what the input edits) and the speeds derived after Active Effects, the DEX adjustment and encumbrance.
   * @return {{modes: object[], spelunking: number, sneaking: number}}
   * @protected
   */
  _prepareMovement() {
    const movement = this.actor.system.movement;
    const stored = this.actor._source.system.movement ?? {};
    return {
      modes: movement.modes.map((row) => {
        const storedSpeed = stored[row.mode]?.speed ?? row.speed;
        return {
          ...row,
          name: `system.movement.${row.mode}.speed`,
          storedSpeed,
          changed: row.exploration !== storedSpeed || row.dexAdjustment !== 0,
          effectiveHint: row.dexAdjustment
            ? game.i18n.format("ACKS.movement.effectiveDex", { adjustment: row.dexAdjustment.signedString() })
            : game.i18n.localize("ACKS.movement.effective"),
          unused: row.speed === 0,
        };
      }),
      spelunking: movement.spelunking,
      sneaking: movement.sneaking,
    };
  }

  /**
   * Prepare the table of one family of Senses on the Primary Characteristics tab: a row per Sense with the stored switch
   * and range (what the inputs edit) and, when Active Effects change them, the Sense as the effects leave it.
   * @param {"vision"|"other"} family  Key of the family under `system.senses`
   * @param {Record<string, string>} choices  Localisation key of each Sense of the family, by key, in sheet order
   * @return {{family: string, label: string, rows: object[]}}
   * @protected
   */
  _prepareSenseFamily(family, choices) {
    const senses = this.actor.system.senses[family];
    const stored = this.actor._source.system.senses?.[family] ?? {};
    return {
      family,
      label: `ACKS.senses.${family}.label`,
      rows: Object.entries(choices).map(([sense, labelKey]) => {
        const effective = senses[sense];
        const source = { enabled: effective.enabled, range: effective.range, ...stored[sense] };
        return {
          sense,
          label: senseLabel(labelKey, source.range),
          enabled: source.enabled,
          range: source.range,
          enabledName: `system.senses.${family}.${sense}.enabled`,
          rangeName: `system.senses.${family}.${sense}.range`,
          changed: effective.enabled !== source.enabled || effective.range !== source.range,
          effective: effective.enabled ? senseLabel(labelKey, effective.range) : game.i18n.localize("ACKS.senses.off"),
          off: !effective.enabled,
        };
      }),
    };
  }

  /**
   * Split the header's Hit Dice count box ("3", "1/2") into the stored count and divisor.
   * @param {SubmitEvent|null} event
   * @param {HTMLFormElement} form
   * @param {FormDataExtended} formData
   * @return {object}
   * @throws {Error} when the count box holds neither a whole number of at least 1 nor 1/N
   * @override
   * @protected
   */
  _processFormData(event, form, formData) {
    const submitData = super._processFormData(event, form, formData);
    const hitDice = submitData.system?.hitDice;
    if (hitDice?.count !== undefined) {
      const parsed = parseHitDiceCount(hitDice.count);
      if (!parsed) throw new Error(game.i18n.localize("ACKS.hitDice.invalidCount"));
      Object.assign(hitDice, parsed);
    }
    return submitData;
  }

  /**
   * Prepare the Base Healing Rate box of the header: the hand-set formula to edit, or, under Proportional Healing, the
   * formula in effect to show read-only.
   * @return {{proportional: boolean, manual: string, value: string, placeholder: string}}
   * @protected
   */
  _prepareBaseHealingRate() {
    const { manual, value } = this.actor.system.hp.bhr;
    return { proportional: isProportionalHealing(), manual, value, placeholder: DEFAULT_BASE_HEALING_RATE };
  }

  /**
   * Prepare the INIT control: the manual modifier to edit, and the signed total with its breakdown for the tooltip.
   * @return {{manual: number, total: string, tooltip: string}}
   * @protected
   */
  _prepareInitiative() {
    const { manual, value } = this.actor.system.initiative;
    const tooltip = ACKSActorSheetV2.#modifiersTooltip(this.actor.system.getInitiativeModifiers());
    return { manual, total: ModifiedFormula.toSignedValue(value), tooltip };
  }

  /**
   * Prepare the Morale control. A creature with no Morale has no total and does not roll; a Mindless monster keeps its
   * stored base, which can't be edited while it does nothing.
   * @return {TBaseTotalControl}
   * @protected
   */
  _prepareMorale() {
    const { system } = this.actor;
    const { hasMorale, isMindless } = system;
    return {
      key: "morale",
      label: "ACKS.details.morale",
      action: "rollMorale",
      rollable: hasMorale,
      name: "system.details.morale.base",
      base: system._source.details.morale.base,
      placeholder: "",
      baseHint: isMindless ? "ACKS.morale.mindless" : "ACKS.morale.baseHint",
      disabled: isMindless,
      total: ModifiedFormula.toSignedValue(system.details.morale.total),
      totalLabel: "ACKS.morale.total",
      tooltip: hasMorale
        ? ACKSActorSheetV2.#modifiersTooltip(system.getMoraleModifiers())
        : game.i18n.localize("ACKS.morale.none"),
    };
  }

  /**
   * Prepare the Loyalty control.
   * @return {TBaseTotalControl}
   * @protected
   */
  _prepareLoyalty() {
    const { system } = this.actor;
    return {
      key: "loyalty",
      label: "ACKS.Loyalty",
      action: "rollLoyalty",
      rollable: true,
      name: "system.retainer.loyalty.base",
      base: system._source.retainer.loyalty.base,
      placeholder: "0",
      baseHint: "ACKS.loyalty.baseHint",
      disabled: false,
      total: ModifiedFormula.toSignedValue(system.retainer.loyalty.total),
      totalLabel: "ACKS.loyalty.total",
      tooltip: ACKSActorSheetV2.#modifiersTooltip(system.getLoyaltyModifiers()),
    };
  }

  /**
   * One line that lists what makes up a total: "DEX Modifier +2, Manual -1".
   * @param {TNumValueWithLabel[]} modifiers
   * @return {string}
   */
  static #modifiersTooltip(modifiers) {
    return modifiers.map(({ label, value }) => `${label} ${ModifiedFormula.toSignedValue(value)}`).join(", ");
  }

  /**
   * Prepare the Hit Dice inputs of the header: the count as the rules write it ("1/2"), and the whole Hit Dice in
   * rules notation for the label.
   * @return {{count: string, die: number, modifier: number, notation: string}}
   * @protected
   */
  _prepareHitDice() {
    const hitDice = this.actor.system.hitDice;
    return {
      count: hitDice.countText,
      die: hitDice.die,
      modifier: hitDice.modifier,
      notation: formatHitDice(hitDice, game.i18n.localize("ACKS.HitDiceShort")),
    };
  }

  /**
   * Prepare a weight control of the Primary Characteristics tab (Body Weight, Normal Load): whole stones plus a
   * sixths dropdown.
   * @param {number} weight6  Weight in sixths of a stone
   * @return {{stones: number, sixths: string, weight6: number, sixthsChoices: Record<string, string>}}
   * @protected
   */
  _prepareStoneWeight(weight6) {
    return {
      stones: Math.floor(weight6 / 6),
      sixths: String(weight6 % 6),
      weight6,
      sixthsChoices: Object.fromEntries(
        Array.from({ length: 6 }, (_, sixths) => [sixths, sixths ? `${sixths}/6` : "0"]),
      ),
    };
  }

  /**
   * Write a weight control's stones and sixths into its hidden input (e.g. `system.bodyWeight6`). Runs before the
   * form's own change handler, which then saves it like any other field. A read-only control has no hidden input.
   * @param {Event} event
   * @protected
   */
  _onStoneWeightChange(event) {
    const group = event.currentTarget.closest(".stone-weight");
    const hidden = group.querySelector("input[type=hidden]");
    if (!hidden) return;
    const stones = Math.max(0, Math.floor(group.querySelector(".stone-weight__stones").valueAsNumber || 0));
    const sixths = Number(group.querySelector(".stone-weight__sixths").value);
    hidden.value = stones * 6 + sixths;
  }

  /**
   * Prepare the Creature Type chips shown on the Primary Characteristics tab.
   * @return {{entries: {index: number, label: string}[], editable: boolean, canAdd: boolean}}
   * @protected
   */
  _prepareCreatureTypes() {
    const creatureTypes = this.actor.system.creatureTypes;
    const editable = this._canEditCreatureTypes;
    return {
      entries: creatureTypes.map((entry, index) => ({ index, label: creatureTypeLabel(entry) })),
      editable,
      canAdd: editable && creatureTypes.length < Object.keys(CREATURE_TYPE_CHOICES).length,
    };
  }

  /**
   * Prepare items display across the sheet.
   * @param {ApplicationRenderContext} context  Context being prepared.
   * @protected
   */
  async _prepareItems(context) {
    const items = [];
    const clothes = [];
    const weapons = [];
    const armors = [];
    const proficiencies = [];
    const spells = [];
    const languages = [];
    const money = [];

    for (const item of this.actor.items) {
      switch (item.type) {
        case ITEM_TYPE.ITEM:
          if (item.system.subtype === "clothing") {
            clothes.push(item);
          } else {
            items.push(item);
          }
          break;
        case ITEM_TYPE.WEAPON:
          weapons.push(item);
          break;
        case ITEM_TYPE.ARMOR:
          armors.push(item);
          break;
        case ITEM_TYPE.PROFICIENCY:
          proficiencies.push(item);
          break;
        case ITEM_TYPE.SPELL:
          spells.push(item);
          break;
        case ITEM_TYPE.LANGUAGE:
          languages.push(item);
          break;
        case ITEM_TYPE.MONEY:
          money.push(item);
          break;
      }
    }

    // Sort spells by level
    const sortedSpells = {};
    const slots = {};
    for (const spell of spells) {
      const lvl = spell.system.lvl;

      sortedSpells[lvl] ??= [];

      slots[lvl] ??= 0;

      slots[lvl] += spell.system.cast;
      sortedSpells[lvl].push(spell);
    }

    // Sort money according to the 'coppervalue' field
    money.sort((a, b) => b.system.coppervalue - a.system.coppervalue);
    // Compute total money value
    for (const m of money) {
      m.system.totalvalue = (m.system.coppervalue * (m.system.quantity + m.system.quantitybank)) / 100;
    }

    context.slots = {
      used: slots,
    };
    context.owned = {
      items,
      clothes,
      weapons,
      armors,
      money,
    };
    context.abilities = proficiencies;
    context.spells = sortedSpells;
    context.languages = languages;

    context.favorites = this.actor.getFavorites();
  }

  /**
   * Will return the actor corresponding to the clicked element, or null if not found.
   * @param {HTMLElement} target
   * @return {AcksActor|null}
   * @private
   */
  _getActorFromDOM(target) {
    const actorId = AcksHtmlUtil.getItemIdFromDOM(target);
    const actor = game.actors.get(actorId);
    if (!actor) {
      ui.notifications.error("Can't find actor.");
      return null;
    }
    return actor;
  }

  /**
   * Will return document corresponding to the clicked element, or null if not found.
   * @param {HTMLElement} target
   * @param {"item"|"actor"} kind
   * @return {AcksItem|AcksActor|null}
   * @private
   */
  _getDocumentFromDOM(target, kind = "item") {
    switch (kind) {
      case "item":
        return AcksHtmlUtil.getActorItemFromDOM(target, this.actor);
      case "actor":
        return this._getActorFromDOM(target);
      default:
        return null;
    }
  }

  /**
   * Handle a dropped document on the ActorSheet
   * @template {Document} TDocument
   * @param {DragEvent} event The initiating drop event
   * @param {TDocument} document The resolved Document class
   * @returns {Promise<TDocument|null>} A Document of the same type as the dropped one in case of a successful result,
   * or null in case of failure or no action being taken
   * @protected
   * @override
   */
  async _onDropDocument(event, document) {
    if (document.documentName === "RollTable") {
      return (await this._onDropRollTable(event, document)) ?? null;
    } else {
      return super._onDropDocument(event, document);
    }
  }

  /**
   * Handle a dropped RollTable on the Actor Sheet. By default, dropping a RollTable does nothing,
   * but this can be overridden in subclasses.
   * @param {DragEvent} _event The initiating drop event
   * @param {RollTable} _rollTable The dropped RollTable document
   * @return {Promise<RollTable|null|undefined>} A Promise resolving to an RollTable identical or related to the dropped RollTable
   * to indicate success, or a nullish value to indicate failure or no action being taken
   * @protected
   */
  async _onDropRollTable(_event, _rollTable) {
    return null;
  }

  /**
   * Handle a dropped Item on the Actor Sheet.
   * @param {DragEvent} event The initiating drop event
   * @param {Item} item The dropped Item document
   * @returns A Promise resolving to the dropped Item (if sorting), a newly created Item,
   * or a nullish value in case of failure or no action being taken
   * @protected
   * @override
   */
  async _onDropItem(event, item) {
    if (!this.actor.isOwner) {
      return null;
    }
    switch (item.type) {
      case ITEM_TYPE.BUNDLE:
        return await this._onDropItemBundle(event, item);
      case ITEM_TYPE.MONEY:
        return await this._onDropItemMoney(event, item, 1);
      default:
        return super._onDropItem(event, item);
    }
  }

  /**
   * Handle a dropped Item Bundle on the Actor Sheet.
   * Each money entry adds its quantity to the actor's coins. Every other entry becomes one new item holding
   * the entry's quantity; it is never merged into an item the actor already has.
   * @param {DragEvent} event The initiating drop event
   * @param {Item} item The dropped Item document
   * @protected
   */
  async _onDropItemBundle(event, item) {
    const result = [];
    for (const bundleItemData of item.system.itemList) {
      /** @type Item */
      const bundleItem = await foundry.utils.fromUuid(bundleItemData.uuid);
      const quantity = bundleItemData.quantity ?? 1;
      if (bundleItem.type === ITEM_TYPE.MONEY) {
        await this._onDropItemMoney(event, bundleItem, quantity);
      } else {
        result.push(await this._createBundleEntryItem(bundleItem, quantity));
      }
    }
    return result;
  }

  /**
   * Create one owned copy of a Bundle entry's item, holding the entry's quantity.
   * @param {Item} item The entry's item
   * @param {number} quantity The entry's quantity
   * @returns {Promise<Item|null>}
   * @protected
   */
  async _createBundleEntryItem(item, quantity) {
    const keepId = !this.actor.items.has(item.id);
    const data = item.inCompendium ? game.items.fromCompendium(item, { clearFolder: true, keepId }) : item.toObject();
    // items that are not Physical Items (e.g. spells) have no quantity
    if (PHYSICAL_ITEM_TYPES.includes(item.type)) {
      data.system.quantity = quantity;
    }
    const result = await Item.implementation.create(data, { parent: this.actor, keepId });
    return result ?? null;
  }

  /**
   * Handle a dropped Money Item on the Actor Sheet. It can be from Item bundle - in that case quantity might be more than 1.
   * @param {DragEvent} event The initiating drop event
   * @param {Item} item The dropped Item document
   * @param {number} quantity Quantity of money items to add (default: 1)
   * @protected
   */
  async _onDropItemMoney(event, item, quantity = 1) {
    // let's check if actor already has this money item.
    const existingMoneyItem = this.actor.items.get(item.id);
    if (existingMoneyItem) {
      // update the amount of existing money item
      await existingMoneyItem.update({ "system.quantity": existingMoneyItem.system.quantity + quantity });
      return existingMoneyItem;
    } else {
      const itemObject = item.toObject();
      itemObject.system.quantity += quantity;
      const result = await Item.implementation.create(itemObject, { parent: this.actor, keepId: true });
      return result ?? null;
    }
  }
}
