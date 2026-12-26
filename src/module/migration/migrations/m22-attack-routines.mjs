/* global game */
import MigrationBase from "../runner/migration-base.mjs";
import MigrationUtil from "../migration-util.mjs";
import { ACTOR_TYPE } from "../../constants.mjs";
import { attackRoutinesFromPatterns } from "../../data/actor/templates/attack-routines.mjs";

/**
 * Turns the marker colors and attack counters of a monster's weapons into Attack Routines on the monster, and removes
 * them from every item (#338).
 *
 * An unlinked token's delta gets no routines of its own: it holds only the items that differ from its actor, so its
 * routines would be incomplete and would hide the actor's.
 *
 * There is no equivalent in `migrateData()`, which can't see a monster's items: monsters imported from the system's
 * own first edition pack get no routines.
 */
export class Migration22AttackRoutines extends MigrationBase {
  static version = 22;

  /** Attack Routines of every world actor that gets any, by actor id. */
  #world = new Map();

  /** The same for the actors in world compendiums. */
  #packed = new Map();

  /**
   * Work out the routines from one copy of the stored data: an earlier phase writes the items through the current
   * schema, which drops their colors and counters.
   * @override
   * @inheritDoc
   */
  async prepare() {
    this.#world = Migration22AttackRoutines.#collect(await MigrationUtil.fetchStoredSources("Actor"));
    for (const pack of game.packs) {
      if (pack.metadata.packageType !== "world" || pack.documentName !== "Actor") continue;
      const stored = await MigrationUtil.fetchStoredSources("Actor", pack.collection);
      for (const [id, list] of Migration22AttackRoutines.#collect(stored)) this.#packed.set(id, list);
    }
  }

  /**
   * @override
   * @inheritDoc
   */
  async updateActor(source, { isWorldActor = false, token } = {}) {
    if (token || source.system.attackRoutines?.list?.length) return;
    const list = (isWorldActor ? this.#world : this.#packed).get(source._id);
    if (list) source.system.attackRoutines = { list, active: null, used: [] };
  }

  /**
   * @override
   * @inheritDoc
   */
  async updateItem(source) {
    MigrationUtil.markPropertyForDeletion(source.system, "pattern");
    MigrationUtil.markPropertyForDeletion(source.system, "counter");
  }

  /**
   * @param {Map<string, object>} stored  Stored actors, by id
   * @return {Map<string, TAttackRoutine[]>} routines of the monsters that get any
   */
  static #collect(stored) {
    const lists = new Map();
    for (const [id, { type, items }] of stored) {
      const list = type === ACTOR_TYPE.MONSTER ? attackRoutinesFromPatterns(items) : [];
      if (list.length) lists.set(id, list);
    }
    return lists;
  }
}
