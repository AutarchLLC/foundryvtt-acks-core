/* global Combat, game, foundry, CONFIG, ui, Hooks, CONST, ChatMessage */
import { AcksUtility } from "../util/acks-utility.mjs";
import SurpriseMatrix from "../apps/surprise-matrix.mjs";
import AcksCombatHelper from "./combat-helper.mjs";
import * as ACKSDialog from "../dialog/index.mjs";

export default class AcksCombat extends Combat {
  /*******************************************************/
  /**
   * Return the Array of combatants sorted into turn order, unless `lock-turns` keeps the order as it is.
   * @see AcksCombat#sortCombatantsACKS
   * @returns {Combatant[]}
   */
  setupTurns() {
    let locked = this.getFlag("acks", "lock-turns");
    if (locked) {
      return;
    }

    this.turns ||= [];

    // Determine the turn order and the current turn
    const turns = this.combatants.contents.sort(this.sortCombatantsACKS);
    if (this.turn !== null) this.turn = Math.clamp(this.turn, 0, turns.length - 1);

    // Update state tracking
    let c = turns[this.turn];
    this.current = this._getCurrentState(c);
    // One-time initialization of the previous state
    if (!this.previous) this.previous = this.current;

    // Return the array of prepared turns
    return (this.turns = turns);
  }

  /**
   * Roll initiative for one or multiple combatants. Takes the options of Foundry's method, and differs from it in that:
   * - a player's roll is made by the active GM, as it also updates the combat and the other combatants;
   * - the members of a group share one roll;
   * - the side that outnumbers the other is worked out again, as it settles ties;
   * - `updateTurn` gives the turn to the first combatant who can act, instead of keeping it on the same combatant.
   * @override
   */
  async rollInitiative(ids, options = {}) {
    ids = typeof ids === "string" ? [ids] : ids;
    if (!game.user.isGM) {
      const owned = ids.filter((id) => this.combatants.get(id)?.isOwner);
      if (owned.length) {
        game.socket.emit("system.acks", { type: "rollInitiative", combatId: this.id, ids: owned, options });
      }
      return this;
    }

    const { formula = null, updateTurn = true, messageMode, messageOptions = {} } = options;
    const groups = this.getFlag("acks", "groups") ?? [];
    /** The initiative already rolled for a group */
    const groupInitiative = new Map();
    const updates = [];
    const messages = [];

    for (const id of ids) {
      const combatant = this.combatants.get(id);
      if (!combatant) continue;

      const group = groups.find(({ tokens }) => tokens.includes(combatant.token?.id));
      if (groupInitiative.has(group)) {
        updates.push({ _id: id, initiative: groupInitiative.get(group) });
        continue;
      }

      const roll = combatant.getInitiativeRoll(formula ?? (group ? `1d6 + ${group.initiativeBonus}` : null));
      await roll.evaluate();
      updates.push({ _id: id, initiative: roll.total });
      if (group) groupInitiative.set(group, roll.total);

      const messageData = foundry.utils.mergeObject(
        {
          speaker: ChatMessage.implementation.getSpeaker({
            actor: combatant.actor,
            token: combatant.token,
            alias: combatant.name,
          }),
          flavor: game.i18n.format("ACKS.roll.individualInit", { name: foundry.utils.escapeHTML(combatant.name) }),
          flags: { "core.initiativeRoll": true },
        },
        messageOptions,
      );
      const isHidden = combatant.hidden || combatant.token?.hidden;
      // players must not learn that a hidden combatant rolled at all
      if (isHidden) foundry.utils.setProperty(messageData, "flags.acks.isSecretRoll", true);
      const chatData = await roll.toMessage(messageData, {
        messageMode: messageMode ?? (isHidden ? "gm" : undefined),
        create: false,
      });
      messages.push(chatData);
    }
    if (!updates.length) return this;

    // Updating combatants moves the turn to follow the combatant who has it. Foundry does that in the static
    // `Combatant._preUpdateOperation()` (client/documents/combatant.mjs), by calling `setupTurns()` on a copy of the
    // combat. While `lock-turns` is set, ours leaves the copy without turns, so the turn goes to 0 instead. That is why
    // the turn to keep is read before the outnumbering is updated, and passed on as `combatTurn`.
    const { turn } = this;
    await this.#updateOutnumbering();
    await this.updateEmbeddedDocuments("Combatant", updates, { turnEvents: false, combatTurn: turn });
    if (updateTurn) await this.update({ turn: this.#getFirstTurn() });

    // Only play one sound for the whole set, with a message everyone gets if there is one.
    const audible = messages.find(({ flags }) => !flags.acks?.isSecretRoll) ?? messages[0];
    for (const chatData of messages) {
      if (chatData !== audible) chatData.sound = null;
    }
    await ChatMessage.implementation.create(messages);
    return this;
  }

  /**
   * Work out again which side outnumbers the other, keeping the turn order as it is meanwhile.
   * @returns {Promise<void>}
   */
  async #updateOutnumbering() {
    this.pools = this.#getCombatantPools();
    await this.setFlag("acks", "lock-turns", true);
    try {
      await this.processOutNumbering();
    } finally {
      await this.setFlag("acks", "lock-turns", false);
    }
  }

  /*******************************************************/
  async rollAll(options) {
    if (!this.getFlag("acks", "initDone")) {
      ui.notifications.warn(game.i18n.localize("COMBAT.CombatNotStarted"));
      return;
    }
    return super.rollAll(options);
  }

  /*******************************************************/
  async rollNPC(options) {
    if (!this.getFlag("acks", "initDone")) {
      ui.notifications.warn(game.i18n.localize("COMBAT.CombatNotStarted"));
      return;
    }
    return super.rollNPC(options);
  }

  /**
   * Starts still in progress: Begin Combat can be pressed again while the action declaration dialog is open.
   * @type {number}
   */
  #pendingStarts = 0;

  /**
   * Ask for the action declaration, then roll initiative and open round 1. When the declaration is declined, undo the
   * start: `initDone` is cleared and nobody stays Surprised, including those a GM set by hand.
   */
  async internalStartCombat() {
    this.#pendingStarts++;
    try {
      await this.setFlag("acks", "initDone", true);
      this._playCombatSound("startEncounter");
      const isReady = await ACKSDialog.confirmCombatActionDeclaration();

      if (isReady) {
        await this.rollAll();
        const updateData = { round: 1, turn: this.#getFirstTurn(), initDone: true };
        Hooks.callAll("combatStart", this, updateData);
        return await this.update(updateData);
      }
    } finally {
      this.#pendingStarts--;
    }

    // Another start has gone through, or still can.
    if (this.started || this.#pendingStarts) return;
    await this.unsetFlag("acks", "initDone");
    await this.cleanupStatus("surprised");
  }

  /**
   * The turn a round opens with once initiative is rolled: the first combatant who can act. Defeated combatants are
   * passed over when the combat skips them. Surprised ones cannot act in round 1, which opens with nobody's turn when
   * there is no one else.
   * @returns {number|null} an index into `turns`
   */
  #getFirstTurn() {
    // Round 0 is the combat being started: its initiative is rolled just before round 1 is set.
    const isFirstRound = this.round <= 1;
    const turn = this.turns.findIndex(
      (t) => !(this.settings.skipDefeated && t.isDefeated) && !(isFirstRound && t.actor?.hasEffect("surprised")),
    );
    if (turn !== -1) return turn;
    return isFirstRound ? null : 0;
  }

  async cleanupStatus(status) {
    for (const cbt of this.combatants) {
      await this.#cleanStatusForCombatant(status, cbt);
    }
  }

  async #cleanStatusForCombatant(status, combatant) {
    if (status === "outnumbering" || status === "prepareSpell") {
      await combatant?.setFlag("acks", status, false); // Flags management
    } else {
      if (combatant?.actor?.hasEffect(status)) {
        await AcksUtility.removeEffect(combatant.actor, status);
      }
    }
  }

  /**
   * @override
   * @return {Promise<void>}
   */
  async startCombat() {
    await this.cleanupStatus("outnumbering");
    const pools = this.#getCombatantPools();
    this.pools = pools;

    const surpriseMatrixOptions = {
      pools,
      combat: this,
    };

    // TODO: maybe somehow limit matrix app instance per combat? so we can't open 2 apps for same combat.
    new SurpriseMatrix(surpriseMatrixOptions).render(true);
  }

  #getCombatantPools() {
    const pools = { secret: [], hostile: [], neutral: [], friendly: [] };

    for (const cbt of this.combatants) {
      if (cbt.isDefeated) {
        continue;
      }
      switch (cbt.token?.disposition) {
        case CONST.TOKEN_DISPOSITIONS.FRIENDLY:
          pools.friendly.push(cbt);
          break;
        case CONST.TOKEN_DISPOSITIONS.NEUTRAL:
          pools.neutral.push(cbt);
          break;
        case CONST.TOKEN_DISPOSITIONS.HOSTILE:
          pools.hostile.push(cbt);
          break;
        case CONST.TOKEN_DISPOSITIONS.SECRET:
        default:
          pools.secret.push(cbt);
      }
    }
    return pools;
  }

  /*******************************************************/
  async nextTurn() {
    let turn = this.turn ?? -1;
    let skipDefeated = this.settings.skipDefeated;

    // Determine the next turn number
    let next = null;
    for (let [i, t] of this.turns.entries()) {
      if (i <= turn) continue;
      if (skipDefeated && t.isDefeated) continue;
      if (t.actor?.hasEffect("surprised")) {
        if (this.round == 1) {
          ui.notifications.info(`${t.actor.name} is surprised, so skipped in initiative countdown.`);
          continue;
        } else {
          await AcksUtility.removeEffect(t.actor, "surprised");
        }
      }
      next = i;
      break;
    }

    // Maybe advance to the next round
    let round = this.round;
    if (this.round === 0 || next === null || next >= this.turns.length) {
      return this.nextRound();
    }

    // Update the document, passing data through a hook first
    const updateData = { round, turn: next };
    const updateOptions = { advanceTime: CONFIG.time.turnTime, direction: 1 };
    Hooks.callAll("combatTurn", this, updateData, updateOptions);
    return this.update(updateData, updateOptions);
  }

  /*******************************************************/
  async nextRound() {
    this.turnsDone = false;

    let turn = this.turn === null ? null : 0; // Preserve the fact that it's no-one's turn currently.
    // Remove surprised effects
    if (this.round == 1) {
      this.turns.forEach((t) =>
        t.actor.hasEffect("surprised") ? AcksUtility.removeEffect(t.actor, "surprised") : null,
      );
    }
    this.turns.forEach((t) => (t.actor.hasEffect("delayed") ? AcksUtility.removeEffect(t.actor, "delayed") : null));
    this.turns.forEach((t) => (t.actor.hasEffect("done") ? AcksUtility.removeEffect(t.actor, "done") : null));

    AcksCombatHelper.resetInitiative(this);

    if (this.settings.skipDefeated && turn !== null) {
      // Surprise only lasts for round 1, so whoever was surprised in it can open the next round.
      turn = this.turns.findIndex((t) => !t.isDefeated);
      if (turn === -1) {
        ui.notifications.warn("COMBAT.NoneRemaining", { localize: true });
        turn = 0;
      }
    }
    let advanceTime = Math.max(this.turns.length - this.turn, 0) * CONFIG.time.turnTime;
    advanceTime += CONFIG.time.roundTime;
    let nextRound = this.round + 1;
    // Display a chat message to remind declaring actions
    let chatData = {
      content: `Round ${nextRound} has started, you can declare your actions before rolling initiative.`,
    };
    ChatMessage.create(chatData);

    // Update the document, passing data through a hook first
    const updateData = { round: nextRound, turn };
    const updateOptions = { advanceTime, direction: 1 };
    Hooks.callAll("combatRound", this, updateData, updateOptions);
    return this.update(updateData, updateOptions);
  }

  /*******************************************************/
  async processOutNumbering() {
    let pools = this.pools;
    let hostileMore = pools.hostile.length > pools.friendly.length;
    let friendlyMore = pools.friendly.length > pools.hostile.length;
    for (let cbt of this.combatants) {
      await cbt.setFlag("acks", "outnumbering", false);
      if (cbt.token?.disposition == -1 && hostileMore) {
        await cbt.setFlag("acks", "outnumbering", true);
      }
      if (cbt.token?.disposition == 1 && friendlyMore) {
        await cbt.setFlag("acks", "outnumbering", true);
      }
    }
  }

  /**
   * Compare two combatants by their place in the turn order. Every client sorts the turns itself, and the current turn is
   * an index into them, so the result must depend on the combatants' data only: not on the order of the arguments, nor
   * on the user's language. It is 0 only for the same combatant.
   * @param {Combatant} a
   * @param {Combatant} b
   * @returns {number}
   */
  sortCombatantsACKS(a, b) {
    const initiativeA = a.initiative ?? -Infinity;
    const initiativeB = b.initiative ?? -Infinity;
    // Subtracting would give NaN for two combatants without initiative.
    if (initiativeA !== initiativeB) return initiativeA > initiativeB ? -1 : 1;

    // The outnumbered side goes first.
    const isOutnumbering = (combatant) => !!combatant.getFlag("acks", "outnumbering");
    const isHostile = (combatant) => combatant.token?.disposition === CONST.TOKEN_DISPOSITIONS.HOSTILE;
    return (
      isOutnumbering(a) - isOutnumbering(b) ||
      isHostile(b) - isHostile(a) ||
      a.name.localeCompare(b.name, "en") ||
      a.id.compare(b.id)
    );
  }

  /**
   * This workflow occurs after a Combatant is removed from the Combat.
   * This can be overridden to implement system-specific combat tracking behaviors.
   * The default implementation of this function does nothing.
   * This method only executes for one designated GM user. If no GM users are present this method will not be called.
   * @param {Combatant} combatant    The Combatant that exited the Combat
   * @returns {Promise<void>}
   * @protected
   * @override
   */
  async _onExit(combatant) {
    this.#cleanStatusForCombatant("surprised", combatant);
    this.#cleanStatusForCombatant("overnumbering", combatant);
    this.#cleanStatusForCombatant("done", combatant);
    this.#cleanStatusForCombatant("readied", combatant);
    this.#cleanStatusForCombatant("delayed", combatant);
  }

  /**
   * A new round gives every combatant a new choice of Attack Routine. Runs for the active GM only.
   * @param {CombatRoundEventContext} context
   * @return {Promise<void>}
   * @protected
   * @override
   */
  async _onStartRound(context) {
    await super._onStartRound(context);
    await this.#clearAttackRoutines();
  }

  /**
   * @protected
   * @override
   */
  _onDelete(options, userId) {
    super._onDelete(options, userId);
    if (game.user.isActiveGM) void this.#clearAttackRoutines();
  }

  /**
   * Stop the Attack Routine of every creature in this combat. Combatants can share a linked actor.
   * @return {Promise<void>}
   */
  async #clearAttackRoutines() {
    const actors = new Set(this.combatants.map((combatant) => combatant.actor).filter(Boolean));
    await Promise.all([...actors].map((actor) => actor.system.attackRoutines?.stop()));
  }

  /**
   * Make the given tokens one group, taking them out of the groups they were in. Wait for it before making another
   * group: the stored groups are read, changed and written back as a whole.
   * @param {(Token|TokenDocument)[]} groupTokens  Tokens that are all in this combat
   * @returns {Promise<void>} resolves once the group is stored, or after a warning when a token is not in this combat
   */
  async manageGroup(groupTokens) {
    // Check if the tokens are in the current combatant list
    let combatants = this.combatants;
    let combatantTokens = combatants.map((c) => c.token?.id);
    let missingTokens = groupTokens.filter((t) => !combatantTokens.includes(t.id));
    if (missingTokens.length > 0) {
      ui.notifications.warn("Tokens are not in the combatant list");
      return;
    }

    let groups = foundry.utils.duplicate(this.getFlag("acks", "groups") || []);
    // Group index is the group size
    let groupId = groups.length;
    groups[groupId] = { initiative: -1, initiativeBonus: 0, tokens: groupTokens.map((t) => t.id) };

    // Remove tokens already present in another group
    groups.forEach(function (groupData, id) {
      if (id != groupId) {
        groupTokens.forEach((t) => {
          if (groupData.tokens.includes(t.id)) {
            groupData.tokens.splice(groupData.tokens.indexOf(t.id), 1);
          }
        });
      }
    });
    // Then parse the group array and remove empty or single groups
    groups = groups.filter((groupData) => {
      return groupData.tokens.length > 1;
    });

    // Then get the worst initiative value among each group's own members. With no member to read, an existing group
    // keeps its modifier and a new one stays at 0.
    for (const groupData of groups) {
      const initiatives = combatants
        .filter((combatant) => combatant.actor && groupData.tokens.includes(combatant.token?.id))
        .map((combatant) => combatant.actor.system.initiative.value);
      if (initiatives.length) groupData.initiativeBonus = Math.min(...initiatives);
    }

    // Save the groups
    await this.setFlag("acks", "groups", groups);
    ui.notifications.info("Groups created/updated");
  }
}
