/* global game, foundry */
import * as ACKSDialog from "../dialog/index.mjs";

export class AcksUtility {
  /**
   * Checks for minimum Foundry version
   * @param {number} minVersion - major Foundry Version, i.e. 13
   * @return {boolean} true if version is minVersion or more
   */
  static isMinVersion(minVersion) {
    return game.release.generation >= minVersion;
  }

  static roundToEven(num) {
    // Get the fractional part
    const fraction = Math.abs(num) - Math.floor(Math.abs(num));

    // If exactly 0.5
    if (fraction === 0.5) {
      // Round to the nearest even integer
      const floorValue = Math.floor(num);
      return floorValue % 2 === 0 ? floorValue : floorValue + 1;
    }

    // Otherwise use normal rounding
    return Math.round(num);
  }

  static setupSocket() {
    game.socket.on("system.acks", async (data) => {
      if (data.type === "rollInitiative" && game.user.isActiveGM) {
        await game.combats.get(data.combatId)?.rollInitiative(data.ids, data.options);
      }
    });
  }

  /**
   * Show the welcome dialog the first time the current user loads a world on a newer system version.
   */
  static displayWelcomeMessage() {
    /** @type {string} */
    const lastWelcomeVersion = game.settings.get("acks", "welcomeMessageVersion") ?? "";

    if (!lastWelcomeVersion || foundry.utils.isNewerVersion(game.system.version, lastWelcomeVersion)) {
      game.settings.set("acks", "welcomeMessageVersion", game.system.version).catch((error) => {
        console.error("ACKS | Could not store the welcome message version:", error);
      });
      void ACKSDialog.showWelcomeMessage();
    }
  }

  static async getCompendiumDocuments(compendium) {
    const pack = game.packs.get(compendium);
    return (await pack?.getDocuments()) ?? [];
  }

  static async loadCompendium(compendium, filter = (_item) => true) {
    const compendiumData = await AcksUtility.getCompendiumDocuments(compendium);
    return compendiumData.filter(filter);
  }

  /**
   * Apply a status effect registered in CONFIG.statusEffects, unless the actor already has it.
   * @param {Actor} actor
   * @param {string} statusId
   * @returns {Promise<unknown>}
   */
  static addUniqueStatus(actor, statusId) {
    return actor.toggleStatusEffect(statusId, { active: true });
  }

  /**
   * The removal in progress of each effect that `removeEffect()` is deleting.
   * @type {WeakMap<ActiveEffect, Promise<unknown>>}
   */
  static #removals = new WeakMap();

  /**
   * Remove every effect carrying the given status from the actor. Combatants sharing a linked actor can ask for the
   * same removal at once, and deleting an effect twice throws, so a removal already in progress is only waited for.
   * @param {Actor} actor
   * @param {string} statusId
   * @returns {Promise<void>}
   */
  static async removeEffect(actor, statusId) {
    const removals = AcksUtility.#removals;
    const effects = actor.effects.filter((it) => it.statuses.has(statusId));
    const remaining = effects.filter((it) => !removals.has(it));
    if (remaining.length) {
      const ids = remaining.map((it) => it.id);
      const removal = actor.deleteEmbeddedDocuments("ActiveEffect", ids).finally(() => {
        for (const effect of remaining) removals.delete(effect);
      });
      for (const effect of remaining) removals.set(effect, removal);
    }
    await Promise.all(effects.map((it) => removals.get(it)));
  }

  static async prepareActiveEffectCategories(effects) {
    // Define effect header categories
    const categories = {
      temporary: {
        type: "temporary",
        label: game.i18n.localize("ACKS.Effect.Temporary"),
        effects: [],
      },
      passive: {
        type: "passive",
        label: game.i18n.localize("ACKS.Effect.Passive"),
        effects: [],
      },
      inactive: {
        type: "inactive",
        label: game.i18n.localize("ACKS.Effect.Inactive"),
        effects: [],
      },
    };

    // Iterate over active effects, classifying them into categories
    for (const effect of effects) {
      effect.updateDuration();
      if (effect.disabled) {
        categories.inactive.effects.push(effect);
      } else if (effect.isTemporary) {
        categories.temporary.effects.push(effect);
      } else {
        categories.passive.effects.push(effect);
      }
    }
    return categories;
  }
}
