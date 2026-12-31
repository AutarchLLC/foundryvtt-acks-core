/* global Actor, Item, game, ChatMessage, foundry, ui, Roll */
import CharacterData from "../data/actor/character-data.mjs";
import { describeRoll, makeRoll } from "../roll/make-roll.mjs";
import { hitDiceFormula } from "../roll/hit-dice-roll.mjs";
import { AcksUtility } from "../util/acks-utility.mjs";
import { ACTOR_TYPE, HIRELING_CATEGORY, ITEM_TYPE, PHYSICAL_ITEM_TYPES, ROLL_TYPE } from "../constants.mjs";
import * as ACKSDialog from "../dialog/index.mjs";
import { planPayment } from "../money/coin-payment.mjs";
import { buildAttackThrow } from "../throw/attack-throw-builder.mjs";
import { resolveAttackThrow } from "../throw/attack-throw-resolution.mjs";
import { prepareAttackThrowMessage } from "../throw/attack-throw-message.mjs";
import { EncounterRollError, rollEncounter, rollEncounterEntry } from "../roll/encounter-roll.mjs";

export default class AcksActor extends Actor {
  static async create(data, options) {
    // Case of compendium global import
    if (data instanceof Array) {
      return super.create(data, options);
    }
    AcksActor.#moveDeprecatedIsNew(data);
    // If the created actor has items (only applicable to foundry.utils.duplicated actors) bypass the new actor creation logic
    if (data.items) {
      return super.create(data, options);
    }

    // Flag the actor as new, unless the caller says otherwise
    AcksActor.#defaultIsNewFlag(data, true);
    if (data.type === ACTOR_TYPE.PC) {
      const skills = await AcksUtility.loadCompendium("acks.acks-all-equipment");
      data.items = skills.map((i) => i.toObject()).filter((i) => i.type === ITEM_TYPE.MONEY);
    }

    return super.create(data, options);
  }

  /**
   * Move a `system.isNew` passed in creation data to the `flags.acks.isNew` flag, which replaced it.
   * A flag passed alongside it wins.
   * TODO: remove in 15.0.0, together with the compatibility warning.
   * @param {object} data  Actor creation data. Mutated in place.
   */
  static #moveDeprecatedIsNew(data) {
    if (data.system?.isNew === undefined) {
      return;
    }
    foundry.utils.logCompatibilityWarning(
      "ACKS | Actor creation data system.isNew is deprecated. Pass flags.acks.isNew instead.",
      { since: "14.3.0", until: "15.0.0" },
    );
    const { isNew, ...system } = data.system;
    data.system = system;
    AcksActor.#defaultIsNewFlag(data, isNew);
  }

  /**
   * Set the `flags.acks.isNew` flag in creation data, unless the data already gives it.
   * @param {object} data  Actor creation data. Mutated in place.
   * @param {boolean} isNew
   */
  static #defaultIsNewFlag(data, isNew) {
    data.flags = foundry.utils.mergeObject({ acks: { isNew } }, data.flags ?? {}, { inplace: false });
  }

  async _preUpdate(changes, options, user) {
    const allowed = await super._preUpdate(changes, options, user);
    if (allowed === false) return false;

    // Rolling or editing scores (characters) or saves (monsters) ends the "new actor" state.
    // Sheets submit every field, so compare against the source to catch real changes only.
    const key = { character: "scores", monster: "saves" }[this.type];
    const incoming = key && changes.system?.[key];
    if (
      this.isNew() &&
      incoming &&
      !foundry.utils.isEmpty(foundry.utils.diffObject(this._source.system[key], incoming))
    ) {
      foundry.utils.setProperty(changes, "flags.acks.isNew", false);
    }

    const retainer = changes.system?.retainer;
    // An actor that stops being a Hireling leaves its Employer
    if (retainer?.enabled === false) retainer.managerid = null;
    // Every client has to re-render the old Employer's sheet, and by then only the new Employer is known. The options
    // are shared by all the actors of one update operation, so the id is kept per actor.
    if (retainer?.managerid !== undefined && this.employerId) {
      foundry.utils.setProperty(options, `acks.previousEmployers.${this.id}`, this.employerId);
    }
    return allowed;
  }

  /** @override */
  _onCreate(data, options, userId) {
    super._onCreate(data, options, userId);
    if (!this.#isWorldActor) return;
    AcksActor.#renderSheets([this.employerId]);
    this.#renderHirelingSheets();
  }

  /** @override */
  _onUpdate(changed, options, userId) {
    super._onUpdate(changed, options, userId);
    if (!this.#isWorldActor) return;
    const related = [this.employerId, options.acks?.previousEmployers?.[this.id]];
    // Not short-circuited, because it also remembers the modifier
    const chaChanged = this.#updateRendered("chaModifier", this.system.scores.cha.mod);
    if (chaChanged || changed.name !== undefined) this.#renderHirelingSheets();
    this.#updateRendered("listed", this.#listedScores);
    AcksActor.#renderSheets(related);
  }

  /**
   * An Active Effect, on this actor or on one of its items, can change its own loyalty and morale, shown in its
   * Employer's list, or its CHA modifier, which counts in its Hirelings' loyalty.
   * @override
   */
  _onEmbeddedDocumentChange() {
    super._onEmbeddedDocumentChange();
    if (!this.#isWorldActor) return;
    if (this.#updateRendered("listed", this.#listedScores)) AcksActor.#renderSheets([this.employerId]);
    if (this.#updateRendered("chaModifier", this.system.scores.cha.mod)) this.#renderHirelingSheets();
  }

  /**
   * The scores this actor brings to its Employer's list, as one comparable value: its morale and its own part of its
   * loyalty. The rest of the loyalty comes from the Employer, whose sheet re-renders by itself when that changes.
   * @type {string}
   */
  get #listedScores() {
    const { base, mod } = this.system.retainer.loyalty;
    return `${base + mod}/${this.system.details.morale.value}`;
  }

  /**
   * The values of this actor that other actors' sheets were last rendered for.
   * @type {{chaModifier?: number, listed?: string}}
   */
  #rendered = {};

  /**
   * Remember a value other actors' sheets show, and tell whether they have to re-render for it: when it changed, and the
   * first time. Re-rendering a sheet drops what is being typed into it, so it should not happen without a reason.
   * @param {"chaModifier"|"listed"} key
   * @param {number|string} value
   * @return {boolean}
   */
  #updateRendered(key, value) {
    const changed = this.#rendered[key] !== value;
    this.#rendered[key] = value;
    return changed;
  }

  /** @override */
  _onDelete(options, userId) {
    super._onDelete(options, userId);
    if (!this.#isWorldActor) return;
    AcksActor.#renderSheets([this.employerId]);
    this.#renderHirelingSheets();
  }

  /**
   * Is this an actor of the world, not one in a compendium or the synthetic actor of an unlinked token? Only world
   * actors are Employers and Hirelings.
   * @return {boolean}
   */
  get #isWorldActor() {
    return !this.pack && !this.isToken;
  }

  /**
   * The stored id of this actor's Employer, also when that actor is not in the world.
   * `system.retainer.managerid` reads as the Employer itself.
   * @return {string|null}
   */
  get employerId() {
    return this._source.system.retainer?.managerid ?? null;
  }

  /**
   * Re-render the open sheets of the actors that name this one as their Employer, whether or not it is still in the
   * world. Unlinked tokens have actors and sheets of their own.
   */
  #renderHirelingSheets() {
    for (const app of foundry.applications.instances.values()) {
      if (app.document instanceof AcksActor && app.document.employerId === this.id) void app.render();
    }
  }

  /**
   * Re-render the open sheets of these actors. A sheet shows data of the actor's Employer or Hirelings, which changes
   * without any change to the actor itself.
   * @param {(string|null|undefined)[]} ids  Actor ids; unknown and empty ones are skipped
   */
  static #renderSheets(ids) {
    for (const id of new Set(ids)) {
      game.actors.get(id)?.render(false);
    }
  }

  /**
   * Add dealt Experience, plus the Bonus Experience, and announce it in chat. Does nothing for a creature that earns
   * none.
   * @param {number} value  Experience dealt to this actor, before its bonus
   * @return {Promise<void>}
   */
  async getExperience(value) {
    if (!this.system.earnsExperience) {
      return;
    }

    const modified = Math.floor(value + (this.system.details.xp.bonus * value) / 100);

    await this.update({
      "system.details.xp.value": modified + this.system.details.xp.value,
    });

    const speaker = ChatMessage.getSpeaker({ actor: this });
    await ChatMessage.create({
      content: game.i18n.format("ACKS.messages.GetExperience", {
        name: this.name,
        value: modified,
      }),
      speaker,
    });
  }

  /**
   * The first Money entry holding one kind of coin. Two entries are the same kind when their names match, ignoring
   * case, and their values are equal.
   * @param {string} name
   * @param {number} coppervalue  What one coin is worth, in copper pieces
   * @return {AcksItem|undefined}
   */
  findMoney(name, coppervalue) {
    return this.items.find(
      (i) =>
        i.type === ITEM_TYPE.MONEY &&
        i.name.toLowerCase() === name.toLowerCase() &&
        i.system.coppervalue === coppervalue,
    );
  }

  /**
   * Add coins to this actor's Carried Money: to its first entry of the same kind of coin, or to a new entry. The given
   * item keeps its coins.
   * @param {AcksItem} money     A Money item from anywhere: the world, a compendium or an actor
   * @param {number} [quantity]  Coins to add. By default the item's Carried coins, or 1 if it has none; an item this
   *   actor already owns then adds nothing.
   * @return {Promise<AcksItem|null>}  The entry that holds the coins, or null when nothing was added
   */
  async addMoney(money, quantity) {
    if (quantity === undefined) {
      if (money.parent?.uuid === this.uuid) return null;
      quantity = money.system.quantity || 1;
    }

    const entry = this.findMoney(money.name, money.system.coppervalue);
    if (entry) {
      await entry.update({ "system.quantity": entry.system.quantity + quantity });
      return entry;
    }
    return this.#createItemCopy(money, { quantity, quantitybank: 0 });
  }

  /**
   * Add the contents of a Bundle to this actor's inventory. A Money entry adds its Quantity to this actor's coins, see
   * {@link addMoney}. Every other entry becomes one new item, never merged into one the actor already has. Entries whose
   * item no longer exists are skipped, with one warning that names them.
   * @param {AcksItem} bundle
   * @return {Promise<AcksItem[]>}  The items created or given coins
   */
  async addBundle(bundle) {
    const added = [];
    const missing = [];
    // One at a time: two entries can add to the same coins
    for (const { uuid, quantity: storedQuantity, name } of bundle.system.itemList) {
      const quantity = storedQuantity ?? 1;
      const item = await foundry.utils.fromUuid(uuid);
      if (!item) {
        missing.push(name);
      } else if (item.type === ITEM_TYPE.MONEY) {
        added.push(await this.addMoney(item, quantity));
      } else {
        // Items that are not Physical Items (e.g. spells) have no Quantity
        added.push(await this.#createItemCopy(item, PHYSICAL_ITEM_TYPES.includes(item.type) ? { quantity } : {}));
      }
    }
    if (missing.length) {
      ui.notifications.warn("ACKS.bundle.missingItems", {
        format: { bundle: bundle.name, items: missing.join(", ") },
      });
    }
    return added.filter(Boolean);
  }

  /**
   * Create one owned copy of an item, under the same id if this actor has no item with it yet.
   * @param {AcksItem} item
   * @param {object} system  Changes to the copy's system data
   * @return {Promise<AcksItem|null>}
   */
  async #createItemCopy(item, system) {
    const keepId = !this.items.has(item.id);
    const data = item.inCompendium ? game.items.fromCompendium(item, { clearFolder: true, keepId }) : item.toObject();
    Object.assign(data.system, system);
    return (await Item.implementation.create(data, { parent: this, keepId })) ?? null;
  }

  /**
   * Return true if the character has a "heavy helmet" equipped, false otherwise
   * @return {boolean}
   */
  hasHeavyHelm() {
    if (this.type !== ACTOR_TYPE.PC) {
      return false;
    }
    let hasHeavyHelm = false;
    this.items.forEach((item) => {
      if (
        item.type === ITEM_TYPE.ARMOR &&
        item.system.equipped &&
        item.name.toLowerCase().includes("heavy") &&
        item.name.toLowerCase().includes("helmet")
      ) {
        hasHeavyHelm = true;
      }
    });
    return hasHeavyHelm;
  }

  /**
   * @return {string} The Hit Die, such as "d8", for Mortal Wounds
   */
  getHitDie() {
    return `d${this.system.hitDice.die}`;
  }

  getMaxHitPoints() {
    return this.system.hp.max;
  }

  getCurrentHitPoints() {
    return this.system.hp.value;
  }

  /**
   * @return {number} CON modifier, for Mortal Wounds
   */
  getConModifier() {
    return this.system.scores.con.mod;
  }

  /**
   * @return {number} WIL modifier, for Tampering with Mortality
   */
  getWillModifier() {
    return this.system.scores.wis.mod;
  }

  /**
   * This Employer's Hirelings: the world actors with the Hireling tweak on that name it, sorted by name. Goes through
   * every world actor, so never call it during data preparation.
   * @return {AcksActor[]}
   */
  #findHirelings() {
    if (this.type !== ACTOR_TYPE.PC || this.pack) {
      return [];
    }
    return game.actors
      .filter((actor) => actor.system.retainer?.enabled && actor.employerId === this.id)
      .sort((a, b) => a.name.localeCompare(b.name, game.i18n.lang));
  }

  /**
   * The stored data of this Employer's Hirelings, sorted by name, with what the Hirelings lists need besides: whether
   * the user owns each, whether it earns Experience, and the loyalty and morale totals its
   * rolls add (a null morale for one that has none).
   * @return {object[]}
   */
  getHenchmen() {
    return this.#findHirelings().map((hireling) => ({
      ...hireling.toObject(),
      isOwner: hireling.isOwner,
      earnsExperience: hireling.system.earnsExperience,
      loyaltyTotal: hireling.system.retainer.loyalty.value,
      moraleTotal: hireling.system.details.morale.value,
    }));
  }

  /**
   * This Employer's Hirelings by category, as {@link getHenchmen} gives them.
   * @return {{henchman: object[], follower: object[], mercenary: object[], specialist: object[]}}
   */
  getHirelings() {
    const hirelings = this.getHenchmen();

    const henchman = [];
    const follower = [];
    const mercenary = [];
    const specialist = [];

    for (const hireling of hirelings) {
      switch (hireling.system.retainer.category) {
        case HIRELING_CATEGORY.FOLLOWER:
          follower.push(hireling);
          break;
        case HIRELING_CATEGORY.MERCENARY:
          mercenary.push(hireling);
          break;
        case HIRELING_CATEGORY.SPECIALIST:
          specialist.push(hireling);
          break;
        default:
          henchman.push(hireling);
          break;
      }
    }

    return { henchman, follower, mercenary, specialist };
  }

  /**
   * How many Henchmen this Employer has, against its limit. Only the Henchman category counts, adding up quantities.
   * Counts the stored data the Hirelings lists show. Characters only.
   * @return {{count: number, limit: number, isOver: boolean}}
   */
  getHenchmenLimitStatus() {
    const count = this.getHirelings().henchman.reduce(
      // An emptied quantity still stands for the creature itself
      (total, hireling) => total + (hireling.system.retainer.quantity ?? 1),
      0,
    );
    const limit = CharacterData.getHenchmenLimit(this.system.scores.cha.mod);
    return { count, limit, isOver: count > limit };
  }

  /**
   * Hire a character or a monster for this Employer. The link is stored on the Hireling, in one update. If the actor's
   * Hireling tweak or token link is off, the user is asked first, and the same update turns them on. When the hire is
   * not possible the user is told why, and nothing changes. A hire over the henchmen limit goes through with a warning.
   * @param {string} subActorId  Id of the world actor to hire
   * @return {Promise<void>}
   */
  async addHenchman(subActorId) {
    const hireling = game.actors.get(subActorId);
    if (!this.#checkHire(hireling)) return;

    const update = { "system.retainer.managerid": this.id };
    if (!hireling.system.retainer.enabled || !hireling.prototypeToken.actorLink) {
      const title = game.i18n.format("ACKS.hireling.hireTitle", { hireling: hireling.name, employer: this.name });
      const message = game.i18n.localize("ACKS.hireling.hireMessage");
      // Either actor can change while the dialog is open
      if (!(await ACKSDialog.confirm(title, message)) || !this.#checkHire(game.actors.get(subActorId))) return;
      Object.assign(update, { "system.retainer.enabled": true, "prototypeToken.actorLink": true });
    }
    await hireling.update(update);
    this.#warnOverHenchmenLimit(hireling);
  }

  /**
   * Warn the user when an actor just hired as a Henchman leaves this Employer with more Henchmen than its limit.
   * @param {AcksActor} hireling
   */
  #warnOverHenchmenLimit(hireling) {
    // A module can veto the update
    if (hireling.employerId !== this.id || hireling.system.retainer.category !== HIRELING_CATEGORY.HENCHMAN) return;
    const { count, limit, isOver } = this.getHenchmenLimitStatus();
    if (!isOver) return;
    ui.notifications.warn(game.i18n.format("ACKS.hireling.overHenchmenLimit", { employer: this.name, count, limit }));
  }

  /**
   * Can this actor hire the given one? Shows an error if not.
   * @param {AcksActor|undefined} hireling
   * @return {boolean}
   */
  #checkHire(hireling) {
    const names = { hireling: hireling?.name, employer: this.name };
    let error = null;
    if (this.type !== ACTOR_TYPE.PC) {
      error = "ACKS.error.HenchmanCharacter";
    } else if (this.pack) {
      error = "ACKS.error.EmployerNotInWorld";
    } else if (!hireling) {
      error = "ACKS.error.HirelingNotInWorld";
    } else if (!this.isOwner || !hireling.isOwner) {
      error = "ACKS.error.HirePermission";
    } else if (this.#serves(hireling)) {
      error = "ACKS.error.HirelingLoop";
    } else if (hireling.system.retainer.enabled && hireling.system.retainer.managerid) {
      error = "ACKS.error.HenchmanAlready";
    } else if (!this.prototypeToken.actorLink) {
      error = "ACKS.error.ActorLinked";
    }
    if (error) ui.notifications.error(game.i18n.format(error, names));
    return !error;
  }

  /**
   * Is the given actor this one, or its direct or indirect Employer?
   * @param {AcksActor} other
   * @return {boolean}
   */
  #serves(other) {
    // Importing an actor under its old id can close a loop, so do not count on the links to end
    const seen = new Set();
    for (let actor = this; actor && !seen.has(actor.id); actor = game.actors.get(actor.employerId)) {
      if (actor.id === other.id) return true;
      seen.add(actor.id);
    }
    return false;
  }

  /**
   * Release one of this Employer's Hirelings. Needs ownership of the Hireling only; without it the user is told, and
   * nothing changes.
   * @param {string} subActorId  Id of the Hireling
   * @return {Promise<void>}
   */
  async delHenchman(subActorId) {
    const hireling = game.actors.get(subActorId);
    if (!hireling || hireling.employerId !== this.id) return;
    if (!hireling.isOwner) {
      ui.notifications.error(game.i18n.format("ACKS.error.ReleasePermission", { hireling: hireling.name }));
      return;
    }
    await hireling.update({ "system.retainer.managerid": null });
  }

  showHenchman(henchmanId) {
    const henchman = game.actors.get(henchmanId);
    if (henchman) {
      henchman.sheet.render(true);
    }
  }

  /**
   * The name of this actor's Employer, or an empty string when it has none in the world.
   * @return {string}
   */
  getManagerName() {
    return this.system.retainer?.managerid?.name ?? "";
  }

  /**
   * What this Employer pays all its Hirelings per month: wage × quantity of each.
   * @return {number} gold pieces, rounded to whole copper pieces
   */
  getTotalWages() {
    let total = 0;
    if (this.type !== ACTOR_TYPE.PC) {
      return 0;
    }
    for (const hireling of this.#findHirelings()) {
      total += hireling.system.retainer.wage * (hireling.system.retainer.quantity || 1);
    }
    return Math.round(total * 100) / 100;
  }

  /**
   * Pay all Hirelings their monthly wages out of Carried Money: exactly the total, or nothing.
   * @return {Promise<void>}
   */
  async payWages() {
    if (this.type !== ACTOR_TYPE.PC) {
      return;
    }

    const wages = this.getTotalWages();
    // In whole copper pieces: in gp, fractions leave floating-point leftovers
    const owed = Math.round(wages * 100);
    if (owed > Math.round(this.getCarriedMoneyValue() * 100)) {
      ui.notifications.error(game.i18n.localize("ACKS.error.NotEnoughMoney"));
      return;
    }

    const coins = this.#getCarriedCoins();
    const payment = planPayment(coins, owed);
    if (!payment) {
      ui.notifications.error("ACKS.error.NoCoinsForChange", { format: { wages: String(wages), name: this.name } });
      return;
    }

    if (payment.broken) {
      const isAccepted = await ACKSDialog.confirmBreakingCoin({
        name: this.name,
        wages,
        broken: this.items.get(payment.broken).name,
        change: payment.change.map(({ id, quantity }) => ({ name: this.items.get(id).name, quantity })),
      });
      if (!isAccepted) return;
      // The coins may have changed while the dialog was open: then the offer no longer holds
      if (!foundry.utils.equals(coins, this.#getCarriedCoins())) {
        return this.payWages();
      }
    }

    const updates = coins
      .filter(({ id, quantity }) => payment.remaining.get(id) !== quantity)
      .map(({ id }) => ({ _id: id, "system.quantity": payment.remaining.get(id) }));
    await this.updateEmbeddedDocuments("Item", updates);

    await ChatMessage.create({
      content: game.i18n.format("ACKS.messages.PayWages", { name: this.name, value: wages }),
      speaker: ChatMessage.getSpeaker({ actor: this }),
    });
  }

  /**
   * The Carried coins of every Money entry, in the order the sheet lists entries of equal value.
   * @return {TCoins[]}
   */
  #getCarriedCoins() {
    return this.items
      .filter((i) => i.type === ITEM_TYPE.MONEY)
      .map((i) => ({ id: i.id, value: i.system.coppervalue, quantity: i.system.quantity }));
  }

  /**
   * What this actor's Carried coins are worth. Only these pay wages.
   * @return {number}  In gold pieces
   */
  getCarriedMoneyValue() {
    return this.#sumMoneyValue(({ quantity }) => quantity);
  }

  /**
   * What all of this actor's coins are worth, Carried plus Banked.
   * @return {number}  In gold pieces
   */
  getTotalMoneyValue() {
    return this.#sumMoneyValue(({ quantity, quantitybank }) => quantity + quantitybank);
  }

  /**
   * @param {function(MoneyData): number} countCoins  How many coins of an entry count
   * @return {number}  In gold pieces
   */
  #sumMoneyValue(countCoins) {
    let copper = 0;
    for (const { type, system } of this.items) {
      if (type === ITEM_TYPE.MONEY) copper += countCoins(system) * system.coppervalue;
    }
    return copper / 100;
  }

  /**
   * Whether the actor is new: freshly created, with scores (character) or saves (monster) not yet set.
   * The sheet prompts to roll them while this is true.
   * @returns {boolean}
   */
  isNew() {
    return this.getFlag("acks", "isNew") ?? false;
  }

  async updateSavingThrows(savingThrows) {
    await this.update({
      "system.saves": {
        paralysis: { value: savingThrows.p },
        death: { value: savingThrows.d },
        blast: { value: savingThrows.b },
        implements: { value: savingThrows.i },
        spell: { value: savingThrows.s },
      },
    });
  }

  /**
   * The dice formula that rolls this creature's Hit Points from its Hit Dice and CON modifier.
   * @return {string}
   */
  getHitDiceFormula() {
    return hitDiceFormula(this.system.hitDice, this.system.scores.con.mod);
  }

  /**
   * Roll this creature's Hit Points from its Hit Dice, without a chat card.
   * @param {boolean} [autoUpdate=true]  Set max and current HP to the result
   * @return {Promise<Roll>}
   */
  async rollHP(autoUpdate = true) {
    const roll = new Roll(this.getHitDiceFormula());
    await roll.evaluate();

    if (autoUpdate) {
      await this.update({
        system: {
          hp: {
            max: roll.total,
            value: roll.total,
          },
        },
      });
    }
    return roll;
  }

  /**
   * Make an adventuring throw: 1d20 against the target value of one of the character's adventuring proficiencies.
   * @param {string} advKey - key under `system.adventuring`, such as "climb"
   * @param {TRollOptions} [options]
   * @return {Promise<?TRollOutcome>} null if the dialog was dismissed
   */
  makeAdventuringThrow(advKey, options = {}) {
    const adventuring = game.i18n.localize(`ACKS.adventuring.${advKey}`);
    return this.#makeSimpleRoll(
      {
        title: game.i18n.format("ACKS.roll.adventuring", { adventuring }),
        hint: game.i18n.format("ACKS.roll.details.adventuring", { adventuring }),
        formula: "1d20",
        type: ROLL_TYPE.ABOVE,
        targetValue: this.system.adventuring[advKey],
      },
      options,
    );
  }

  /**
   * Make a Saving Throw: 1d20 plus the WIL modifier, the all-saves and this category's Saving Throw Modifiers, against
   * the category's target value. The chat card lists each modifier.
   * @param {SAVING_THROW} save - Saving Throw category
   * @param {TRollOptions} [options]
   * @return {Promise<?TRollOutcome>} null if the dialog was dismissed
   */
  makeSavingThrow(save, options = {}) {
    const label = game.i18n.localize(`ACKS.saves.${save}.long`);
    return this.#makeSimpleRoll(
      {
        title: game.i18n.format("ACKS.roll.save", { save: label }),
        hint: game.i18n.format("ACKS.roll.details.save", { save: label }),
        formula: "1d20",
        modifiers: this.system.getSavingThrowModifiers(save),
        type: ROLL_TYPE.ABOVE,
        targetValue: this.system.saves[save].value,
      },
      options,
    );
  }

  /**
   * Roll 2d6 plus the Morale total, listing each of its parts. For a creature with no Morale, warn instead.
   * @param {TRollOptions} [options]
   * @return {Promise<?TRollOutcome>} null when nothing was rolled
   */
  async rollMorale(options = {}) {
    if (!this.system.hasMorale) {
      ui.notifications.warn(game.i18n.format("ACKS.morale.noneWarning", { name: this.name }));
      return null;
    }
    return this.#makeSimpleRoll(
      {
        title: game.i18n.localize("ACKS.roll.morale"),
        formula: "2d6",
        modifiers: this.system.getMoraleModifiers(),
      },
      options,
    );
  }

  /**
   * Roll 2d6 plus the Loyalty total, listing each of its parts, and look the result up in the Loyalty table.
   * @param {TRollOptions} [options]
   * @return {Promise<?TRollOutcome>} null if the dialog was dismissed
   */
  rollLoyalty(options = {}) {
    return this.#makeSimpleRoll(
      {
        title: game.i18n.localize("ACKS.roll.loyalty"),
        formula: "2d6",
        modifiers: this.system.getLoyaltyModifiers(),
        table: {
          2: game.i18n.localize("ACKS.loyalty.hostility"),
          3: game.i18n.localize("ACKS.loyalty.resignation"),
          6: game.i18n.localize("ACKS.loyalty.grudging"),
          9: game.i18n.localize("ACKS.loyalty.loyal"),
          12: game.i18n.localize("ACKS.loyalty.fanatic"),
        },
      },
      options,
    );
  }

  /**
   * Roll 2d6 and look the result up in the reaction table.
   * @param {TRollOptions} [options]
   * @return {Promise<?TRollOutcome>} null if the dialog was dismissed
   */
  rollReaction(options = {}) {
    const { name } = this;
    return this.#makeSimpleRoll(
      {
        title: game.i18n.localize("ACKS.roll.reaction"),
        formula: "2d6",
        table: {
          2: game.i18n.format("ACKS.reaction.Hostile", { name }),
          3: game.i18n.format("ACKS.reaction.Unfriendly", { name }),
          6: game.i18n.format("ACKS.reaction.Neutral", { name }),
          9: game.i18n.format("ACKS.reaction.Indifferent", { name }),
          12: game.i18n.format("ACKS.reaction.Friendly", { name }),
        },
      },
      options,
    );
  }

  hasEffect(effectId) {
    return this.effects.find((e) => e.statuses.has(effectId));
  }

  /**
   * Roll 1d20 at or under an Attribute's score.
   * @param {"str"|"int"|"wis"|"dex"|"con"|"cha"} score - Attribute key
   * @param {TRollOptions} [options]
   * @return {Promise<?TRollOutcome>} null if the dialog was dismissed
   */
  rollCheck(score, options = {}) {
    const label = game.i18n.localize(`ACKS.scores.${score}.long`);
    return this.#makeSimpleRoll(
      {
        title: game.i18n.format("ACKS.roll.attribute", { attribute: label }),
        hint: game.i18n.format("ACKS.roll.details.attribute", { score: label }),
        formula: "1d20",
        type: ROLL_TYPE.CHECK,
        targetValue: this.system.scores[score].value,
      },
      options,
    );
  }

  /**
   * Roll this creature's Hit Points from its Hit Dice and post the result, which is at least 1. Changes nothing on the
   * creature.
   * @param {TRollOptions} [options]
   * @return {Promise<?TRollOutcome>} null if the dialog was dismissed
   */
  rollHitDice(options = {}) {
    return this.#makeSimpleRoll(
      { title: game.i18n.localize("ACKS.roll.hd"), formula: this.getHitDiceFormula(), minimum: 1 },
      options,
    );
  }

  /**
   * Roll the Base Healing Rate in effect (`hp.bhr.value`): the hand-set formula, or the Proportional Healing one, with
   * the Active Effect modifiers applied. The chat card lists each modifier by its source. Never shows a dialog.
   * @param {TRollOptions} [options]
   * @return {Promise<TRollOutcome>}
   */
  rollBHR(options = {}) {
    return this.#makeSimpleRoll(
      {
        title: game.i18n.localize("ACKS.roll.bhr"),
        formula: this.system.hp.bhr.value,
        includedModifiers: this.system.getBaseHealingRateModifiers(),
      },
      { ...options, skipDialog: true },
    );
  }

  /**
   * Make a simple roll as this actor.
   * @param {object} roll - what {@link describeRoll} takes
   * @param {TRollOptions} options
   * @return {Promise<?TRollOutcome>}
   */
  #makeSimpleRoll(roll, options) {
    const actor = { img: this.img, data: { actor: this }, speaker: { actor: this, token: this.token } };
    return makeRoll(describeRoll({ ...actor, ...roll }, options), options);
  }

  /**
   * Roll this monster's whole Dungeon or Wilderness Encounter and post it to chat. Shows an error instead when the
   * Encounter cannot be rolled. Never shows a dialog.
   * @param {ENCOUNTER_SETTING} setting
   * @param {TRollOptions} [options]  Only `messageMode` and `createMessage` apply; a public roll goes to the GM only
   * @return {Promise<?TEncounterOutcome>}  null when nothing was rolled
   */
  rollEncounter(setting, options = {}) {
    return this.#rollEncounterSafely(() => rollEncounter(this, setting, options));
  }

  /**
   * Roll one of this monster's Encounter Entries, following its references, and post it to chat. Shows an error
   * instead when the entry cannot be rolled. Never shows a dialog.
   * @param {string} key  Entry key, such as "wilderness.lair"
   * @param {TRollOptions} [options]  Only `messageMode` and `createMessage` apply; a public roll goes to the GM only
   * @return {Promise<?TEncounterOutcome>}  null when nothing was rolled
   */
  rollEncounterEntry(key, options = {}) {
    return this.#rollEncounterSafely(() => rollEncounterEntry(this, key, options));
  }

  /**
   * @param {() => Promise<TEncounterOutcome>} rollFn
   * @return {Promise<?TEncounterOutcome>}
   */
  async #rollEncounterSafely(rollFn) {
    try {
      return await rollFn();
    } catch (error) {
      if (!(error instanceof EncounterRollError)) throw error;
      ui.notifications.error(
        game.i18n.format("ACKS.encounter.error.prefix", { actor: this.name, error: error.message }),
      );
      return null;
    }
  }

  /**
   * Make an attack throw against the user's first targeted token. Shows the Attack Throw dialog unless
   * `skipDialog` is set, in which case the default choices are used. Rolls the attack throw, resolves hit, miss or
   * critical hit, rolls damage on a hit, and posts the result to chat.
   * Without an item this is a generic attack throw: any attack type can be chosen and no damage is rolled.
   * @param {TAttackThrowData} [data={}]
   * @return {Promise<?TAttackThrowOutcome>} the attack throw details, rolls and resolution, or null if the dialog was
   * dismissed
   */
  async makeAttackThrow({ item = null, attackType = null, ...options } = {}) {
    const targets = Array.from(game.user.targets);
    if (targets.length > 1) {
      ui.notifications.warn(game.i18n.localize("ACKS.Error.NotImplemented.Cleave"));
    }
    const target = targets[0]?.document ?? null;
    const choices = { attackType, messageMode: options.messageMode };
    // read once, so that the dialog, the dice and the success rule use the same house rules
    const houseRules = {
      exploding20s: game.settings.get("acks", "exploding20s"),
      criticalHits: game.settings.get("acks", "criticalHits"),
    };
    const buildOptions = { ...options, houseRules };

    return makeRoll(buildAttackThrow(this, item, choices, target, buildOptions), options, {
      askDetails: () => ACKSDialog.getAttackThrowDetails(this, item, target, choices, buildOptions),
      resolve: resolveAttackThrow,
      prepareMessage: (_description, outcome) => prepareAttackThrowMessage(this, item, outcome),
    });
  }

  /**
   * Apply damage, or healing when negative. Damage drains Temporary Hit Points first and takes the rest from Hit
   * Points, which have no lower limit. Healing raises Hit Points up to their maximum and never restores Temporary Hit
   * Points.
   * @param {number} [amount=0]  Damage; negative heals
   * @param {number} [multiplier=1]
   * @return {Promise<void>}
   */
  async applyDamage(amount = 0, multiplier = 1) {
    amount = Math.ceil(parseInt(amount) * multiplier);
    if (!amount) return;
    const { value, max, temp } = this.system.hp;

    if (amount < 0) {
      await this.update({ "system.hp.value": Math.max(value, Math.min(value - amount, max)) });
      return;
    }
    const fromTemp = Math.min(temp, amount);
    await this.update({ "system.hp.temp": temp - fromTemp, "system.hp.value": value - (amount - fromTemp) });
  }

  getFavorites() {
    return this.items.filter((i) => i.system.favorite);
  }
}
