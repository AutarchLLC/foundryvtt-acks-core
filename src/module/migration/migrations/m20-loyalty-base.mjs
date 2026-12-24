/* global foundry, game */
import MigrationBase from "../runner/migration-base.mjs";
import MigrationUtil from "../migration-util.mjs";
import { migrateLoyaltyToBase } from "../../data/actor/templates/loyalty.mjs";

/** The effect change key of the old loyalty number, and the field effects change now. */
const OLD_KEY = "system.retainer.loyalty";
const NEW_KEY = "system.retainer.loyalty.mod";

/**
 * Splits loyalty into the base typed on the sheet and the modifier Active Effects change (#345).
 *
 * The total now adds the Employer's CHA modifier, so the base of a Hireling whose Employer is in the world is the stored
 * loyalty minus that modifier, without a limit, and the total stays the same. Everyone else, compendium actors included,
 * keeps the stored loyalty as the base. Effects that changed the old number, on actors and on items, now change the
 * modifier.
 */
export class Migration20LoyaltyBase extends MigrationBase {
  static version = 20;

  /**
   * The old loyalty number of every world actor (by id) and unlinked token (by UUID) that is still to be split.
   * @type {Map<string, number>}
   */
  #loyalty = new Map();

  /**
   * Read the old numbers before an earlier phase writes `system` through the current schema, which turns them into a
   * base that looks migrated already. The Employers are read later, because migration 18 repairs those links.
   * @override
   * @inheritDoc
   */
  async prepare() {
    for (const [id, { system }] of await MigrationUtil.fetchStoredSources("Actor")) {
      const loyalty = Migration20LoyaltyBase.#oldLoyalty(system);
      if (loyalty !== null) this.#loyalty.set(id, loyalty);
    }
    for (const [sceneId, { tokens }] of await MigrationUtil.fetchStoredSources("Scene")) {
      for (const { _id, actorId, delta } of tokens ?? []) {
        const retainer = delta?.system?.retainer;
        // A delta with neither takes both from its base actor. With an Employer of its own, it needs a base of its own
        if (retainer?.loyalty === undefined && retainer?.managerid === undefined) continue;
        const loyalty =
          retainer.loyalty === undefined
            ? this.#loyalty.get(actorId)
            : Migration20LoyaltyBase.#oldLoyalty(delta.system);
        if (typeof loyalty === "number") this.#loyalty.set(`Scene.${sceneId}.Token.${_id}`, loyalty);
      }
    }
  }

  /**
   * The old loyalty number in stored data, 0 when there is none.
   *
   * A base stored with a version from before this migration was written by an earlier phase of a run that then stopped,
   * so it is still the old number. Those phases always stamp a version: a base at version 0 has been split already, and
   * only its version was reset.
   * @param {object} [system]  Stored system data
   * @return {number|null}  null when the loyalty has been split already
   */
  static #oldLoyalty(system) {
    const loyalty = system?.retainer?.loyalty ?? 0;
    if (typeof loyalty === "number") return loyalty;
    const version = system._schemaVersion ?? 0;
    return version > 0 && version < Migration20LoyaltyBase.version ? (loyalty.base ?? 0) : null;
  }

  /**
   * @override
   * @inheritDoc
   */
  async updateActor(source, { isWorldActor = false, token = null } = {}) {
    Migration20LoyaltyBase.#retargetEffects(source.effects);

    const loyalty = this.#loyalty.get(isWorldActor ? source._id : token?.uuid);
    if (loyalty === undefined) {
      migrateLoyaltyToBase(source.system);
      return;
    }
    // a delta may leave the Employer to its base actor, which the token's own actor already merges in
    const employerId = isWorldActor ? source.system.retainer?.managerid : token.actor?.employerId;
    const chaModifier = game.actors.get(employerId)?.system.scores.cha.mod ?? 0;
    foundry.utils.setProperty(source, "system.retainer.loyalty", { base: loyalty - chaModifier });
  }

  /**
   * @override
   * @inheritDoc
   */
  async updateItem(source) {
    Migration20LoyaltyBase.#retargetEffects(source.effects);
  }

  /**
   * @param {object[]} [effects]  Stored effects. Mutated.
   */
  static #retargetEffects(effects = []) {
    for (const effect of effects) {
      // effects stored before Foundry v14 keep their changes outside `system`
      for (const change of effect.system?.changes ?? effect.changes ?? []) {
        if (change.key === OLD_KEY) change.key = NEW_KEY;
      }
    }
  }
}
