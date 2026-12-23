/* global foundry */
import MigrationBase from "../runner/migration-base.mjs";
import MigrationUtil from "../migration-util.mjs";
import { migrateEmployerId } from "../../data/actor/templates/employer.mjs";

/**
 * Keeps the link between a Hireling and its Employer on the Hireling only (#342, docs/adr/0012).
 *
 * The old code stored it on both: the Employer's id in `retainer.managerid`, and the Hireling's id in the Employer's
 * `henchmenList`. For a world actor whose sides disagree, its own stored Employer wins if that actor is in the world,
 * then the first actor that lists it. Links that form a loop are cleared. `henchmenList` is removed.
 *
 * Any other actor (in a compendium, or a token's delta) keeps a valid stored id, since its Employer may be elsewhere.
 */
export class Migration18EmployerLink extends MigrationBase {
  static version = 18;

  /** Later migrations read the repaired links of other actors from the database. */
  requiresFlush = true;

  /**
   * Employer id of every world actor, by actor id.
   * @type {Map<string, string|null>}
   */
  #employers = new Map();

  /**
   * Work out every link from one copy of the stored data: writing an actor, even in an earlier phase, drops its
   * `henchmenList`.
   * @override
   * @inheritDoc
   */
  async prepare() {
    this.#employers = Migration18EmployerLink.#resolveEmployers(await MigrationUtil.fetchStoredSources("Actor"));
  }

  /**
   * @override
   * @inheritDoc
   */
  async updateActor(source, { isWorldActor = false } = {}) {
    if (isWorldActor) {
      foundry.utils.setProperty(source, "system.retainer.managerid", this.#employers.get(source._id) ?? null);
    } else {
      migrateEmployerId(source.system);
    }
    MigrationUtil.markPropertyForDeletion(source.system, "henchmenList");
  }

  /**
   * @param {Map<string, object>} stored  Stored data of every world actor, by id
   * @return {Map<string, string|null>} the Employer id of each
   */
  static #resolveEmployers(stored) {
    const listedBy = new Map();
    for (const [id, { system }] of stored) {
      for (const hirelingId of Array.isArray(system?.henchmenList) ? system.henchmenList : []) {
        if (!listedBy.has(hirelingId)) listedBy.set(hirelingId, id);
      }
    }

    const employers = new Map();
    for (const [id, { system }] of stored) {
      const storedId = system?.retainer?.managerid;
      employers.set(id, stored.has(storedId) ? storedId : (listedBy.get(id) ?? null));
    }

    // Find every loop before clearing any link, so that the order of the actors does not matter
    const looped = [...employers.keys()].filter((id) => this.#isInLoop(id, employers));
    for (const id of looped) employers.set(id, null);
    return employers;
  }

  /**
   * Does following the links from this actor lead back to it? An actor whose Employer is in a loop is not in it itself.
   * @param {string} id
   * @param {Map<string, string|null>} employers
   * @return {boolean}
   */
  static #isInLoop(id, employers) {
    const seen = new Set();
    let current = employers.get(id);
    while (current && current !== id && !seen.has(current)) {
      seen.add(current);
      current = employers.get(current);
    }
    return current === id;
  }
}
