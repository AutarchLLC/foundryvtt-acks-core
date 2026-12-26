/* global foundry, game */
import { ATTACK_ROUTINE_ITEM_TYPES, ITEM_TYPE } from "../../../constants.mjs";

const { ArrayField, DocumentIdField, EmbeddedDataField, NumberField, SchemaField, StringField } = foundry.data.fields;

/** The marker colors new weapons and abilities had: they don't group anything. */
const DEFAULT_PATTERNS = ["white", "transparent", "", undefined, null];

/**
 * Attack Routines of a creature (`system.attackRoutines`, #338), see GLOSSARY.md → Attacks:
 * - `list`: the routines, in order. An entry's `itemId` is one of the actor's own items, or null for the weapon slot:
 *   any weapon the creature has that is not a Natural Weapon;
 * - `active`: id of the routine in use this round, or null;
 * - `used`: attacks already made with the active routine, one number per entry.
 *
 * Routines are a visual clue for the Judge. Items used outside of them are never counted.
 *
 * Foundry replaces this object when the actor's data is prepared again, and a caller may still hold the old one. So the
 * methods and getters here always work with the actor's current data (`#current`), while the fields `list`, `active` and
 * `used` are a snapshot, as in any data model. Anything that has to outlive the object is static.
 */
export class AttackRoutinesData extends foundry.abstract.DataModel {
  /** Attacks being made right now, by attack: a second click can't make an attack that is no longer left. */
  static #pending = new Map();

  /** Counts are written one at a time, so two attacks that end together are both counted. */
  static #writes = new foundry.utils.Semaphore(1);

  /** @override */
  static defineSchema() {
    return {
      list: new ArrayField(
        new SchemaField({
          id: new DocumentIdField({ nullable: false, readonly: false, initial: () => foundry.utils.randomID() }),
          // optional; the sheet always shows a summary of the entries
          name: new StringField({ required: true, blank: true, initial: "" }),
          entries: new ArrayField(
            new SchemaField({
              itemId: new DocumentIdField({ readonly: false, initial: null }),
              count: new NumberField({ required: true, nullable: false, integer: true, min: 1, initial: 1 }),
            }),
          ),
        }),
      ),
      active: new DocumentIdField({ readonly: false, initial: null }),
      used: new ArrayField(new NumberField({ required: true, nullable: false, integer: true, min: 0, initial: 0 })),
    };
  }

  /** @type {AcksActor} */
  get actor() {
    // the parent is the actor's system data
    return this.parent.parent;
  }

  /**
   * The actor's items that can be an attack in a routine, by type, then by name.
   * @type {AcksItem[]}
   */
  get usableItems() {
    const byName = (a, b) => a.name.localeCompare(b.name, game.i18n.lang);
    return ATTACK_ROUTINE_ITEM_TYPES.flatMap((type) =>
      this.actor.items.filter((item) => item.type === type).sort(byName),
    );
  }

  /**
   * The weapons that can fill the weapon slot of a routine: all but the Natural Weapons.
   * @type {AcksItem[]}
   */
  get slotWeapons() {
    return this.usableItems.filter((item) => item.type === ITEM_TYPE.WEAPON && !item.system.isNatural);
  }

  /**
   * The routine in use this round, and the attacks already made with each of its entries.
   * @type {{routine: TAttackRoutine, used: number[]}|null}
   */
  get activeRoutine() {
    const current = this.#current;
    const routine = current.active && current.list.find(({ id }) => id === current.active);
    return routine ? { routine, used: routine.entries.map((_, index) => current.used[index] ?? 0) } : null;
  }

  /**
   * Whether the creature has already attacked with its active routine.
   * @type {boolean}
   */
  get hasUsedAttacks() {
    return !!this.activeRoutine?.used.some((used) => used > 0);
  }

  /**
   * @param {string} id
   * @return {TAttackRoutine|undefined}
   */
  get(id) {
    return this.#current.list.find((routine) => routine.id === id);
  }

  /**
   * A routine as a stat block prints it, without its name: "3 attacks (2 × Claw, 1 × Bite)".
   * @param {TAttackRoutine} routine  Need not be one of the stored routines
   * @return {string}
   */
  describe({ entries }) {
    const total = entries.reduce((sum, { count }) => sum + count, 0);
    const attacks = entries.map((entry) => `${entry.count} × ${this.#entryName(entry)}`).join(", ");
    const key = `ACKS.attackRoutine.summary.${total === 1 ? "one" : "other"}`;
    return game.i18n.format(key, { total, entries: attacks });
  }

  /**
   * Sheet context of every routine.
   * @return {object[]}
   */
  prepareContext() {
    const active = this.activeRoutine;
    const { slotWeapons } = this;
    return this.#current.list.map((routine) => {
      const isActive = routine.id === active?.routine.id;
      const entries = routine.entries.map((entry, index) => {
        const left = entry.count - (isActive ? active.used[index] : 0);
        const problem = this.#entryProblem(entry, slotWeapons);
        return {
          name: this.#entryName(entry),
          problem,
          blocked: !!problem || left === 0,
          picksWeapon: entry.itemId === null && slotWeapons.length > 1,
          // one dot per attack; clicking a dot that is left uses it and those after it, any other gives back up to it
          dots: Array.from({ length: entry.count }, (_, dot) => ({
            left: dot < left,
            sets: dot < left ? dot : dot + 1,
          })),
        };
      });
      return {
        id: routine.id,
        name: routine.name,
        summary: this.describe(routine),
        isActive,
        hasProblem: entries.some((entry) => entry.problem),
        entries,
      };
    });
  }

  /**
   * Use a routine this round, with all its attacks left. Replaces the active one.
   * @param {string} id
   * @return {Promise<void>}
   */
  async activate(id) {
    const routine = this.get(id);
    if (routine) await this.#update({ active: id, used: routine.entries.map(() => 0) });
  }

  /**
   * Stop using the active routine, if there is one.
   * @return {Promise<void>}
   */
  async stop() {
    if (this.#current.active) await this.#update({ active: null, used: [] });
  }

  /**
   * Give back all attacks of the active routine.
   * @return {Promise<void>}
   */
  async restore() {
    const { active } = this.#current;
    if (active) await this.activate(active);
  }

  /**
   * Correct how many attacks are left in one entry of the active routine.
   * @param {number} index  Entry of the routine
   * @param {number} left
   * @return {Promise<void>}
   */
  async setAttacksLeft(index, left) {
    await AttackRoutinesData.#writes.add(async () => {
      const active = this.activeRoutine;
      const entry = active?.routine.entries[index];
      if (!entry) return;
      await this.#update({ used: active.used.with(index, Math.clamp(entry.count - left, 0, entry.count)) });
    });
  }

  /**
   * Make one attack of the active routine. It counts only once it is made: dismissing the Attack Throw dialog costs
   * nothing.
   * @param {number} index  Entry of the routine
   * @param {object} [options]
   * @param {string} [options.weaponId]  Weapon for the weapon slot; not needed when there is only one
   * @param {boolean} [options.skipDialog=false]
   * @return {Promise<boolean>} whether the attack was made
   */
  async attack(index, { weaponId, skipDialog = false } = {}) {
    const active = this.activeRoutine;
    const entry = active?.routine.entries[index];
    const item = entry && this.#getEntryItem(entry, weaponId);
    if (!item) return false;

    const pending = AttackRoutinesData.#pending;
    const key = `${this.actor.uuid}.${active.routine.id}.${index}`;
    const underway = pending.get(key) ?? 0;
    if (active.used[index] + underway >= entry.count) return false;

    pending.set(key, underway + 1);
    try {
      if (!(await item.use({ skipDialog }))) return false;
      await AttackRoutinesData.#writes.add(async () => {
        // the routine may have been stopped, switched or edited while the dialog was open
        const now = this.activeRoutine;
        const current = now?.routine.id === active.routine.id ? now.routine.entries[index] : null;
        if (current?.itemId !== entry.itemId) return;
        await this.#update({ used: now.used.with(index, Math.min(now.used[index] + 1, current.count)) });
      });
      return true;
    } finally {
      const others = pending.get(key) - 1;
      if (others) pending.set(key, others);
      else pending.delete(key);
    }
  }

  /**
   * Add a routine, or replace the one with the same id. Editing the active routine keeps its used attacks.
   * @param {{id?: string, name: string, entries: TAttackRoutineEntry[]}} routine
   * @return {Promise<void>}
   */
  async save(routine) {
    const { list } = this.#current.toObject();
    const index = list.findIndex(({ id }) => id === routine.id);
    if (index < 0) {
      await this.#update({ list: [...list, { ...routine, id: foundry.utils.randomID() }] });
      return;
    }

    const changes = { list: list.with(index, routine) };
    const active = this.activeRoutine;
    if (active?.routine.id === routine.id) {
      const before = active.routine.entries.map(({ itemId }, i) => ({ itemId, used: active.used[i] }));
      changes.used = routine.entries.map(({ itemId, count }) => {
        const match = before.findIndex((entry) => entry.itemId === itemId);
        return match < 0 ? 0 : Math.min(before.splice(match, 1)[0].used, count);
      });
    }
    await this.#update(changes);
  }

  /**
   * @param {string} id
   * @return {Promise<void>}
   */
  async delete(id) {
    const current = this.#current;
    const changes = { list: current.toObject().list.filter((routine) => routine.id !== id) };
    if (current.active === id) Object.assign(changes, { active: null, used: [] });
    await this.#update(changes);
  }

  /**
   * The object the actor has now, which may have replaced this one.
   * @type {AttackRoutinesData}
   */
  get #current() {
    return this.actor.system.attackRoutines;
  }

  /**
   * The item an entry attacks with.
   * @param {TAttackRoutineEntry} entry
   * @param {string} [weaponId]  Weapon chosen for the weapon slot
   * @return {AcksItem|undefined}
   */
  #getEntryItem({ itemId }, weaponId) {
    if (itemId !== null) return this.actor.items.get(itemId);
    const weapons = this.slotWeapons;
    if (weaponId) return weapons.find((weapon) => weapon.id === weaponId);
    return weapons.length === 1 ? weapons[0] : undefined;
  }

  /**
   * @param {TAttackRoutineEntry} entry
   * @return {string}
   */
  #entryName({ itemId }) {
    if (itemId === null) return game.i18n.localize("ACKS.attackRoutine.weapon");
    return this.actor.items.get(itemId)?.name ?? game.i18n.localize("ACKS.attackRoutine.missingItem");
  }

  /**
   * Why an entry can't be used at all, or an empty string.
   * @param {TAttackRoutineEntry} entry
   * @param {AcksItem[]} slotWeapons
   * @return {string}
   */
  #entryProblem({ itemId }, slotWeapons) {
    if (itemId === null) return slotWeapons.length ? "" : game.i18n.localize("ACKS.attackRoutine.noWeapon");
    return this.actor.items.has(itemId) ? "" : game.i18n.localize("ACKS.attackRoutine.missingItemHint");
  }

  /**
   * @param {{list?: TAttackRoutine[], active?: string|null, used?: number[]}} changes
   * @return {Promise<AcksActor>}
   */
  #update(changes) {
    return this.actor.update({ system: { attackRoutines: changes } });
  }
}

/**
 * The schema field of a creature's Attack Routines, see {@link AttackRoutinesData}.
 * @return {EmbeddedDataField}
 */
export function attackRoutinesField() {
  return new EmbeddedDataField(AttackRoutinesData);
}

/**
 * Work out Attack Routines from the marker color and the attack counter that weapons had before #338. Weapons that
 * share a color were used together, so they become one routine. The default colors group nothing: there each weapon is
 * a routine of its own. A single attack needs no routine.
 * @param {object[]} items  Stored items of a monster
 * @return {{id: string, name: string, entries: {itemId: string, count: number}[]}[]}
 */
export function attackRoutinesFromPatterns(items) {
  const groups = new Map();
  for (const { _id, type, system } of items ?? []) {
    const count = Math.floor(Number(system?.counter?.max));
    if (type !== ITEM_TYPE.WEAPON || !(count >= 1)) continue;
    const key = DEFAULT_PATTERNS.includes(system.pattern) ? _id : `color:${system.pattern}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ itemId: _id, count });
  }
  return [...groups.values()]
    .filter((entries) => entries.reduce((sum, { count }) => sum + count, 0) > 1)
    .map((entries) => ({ id: foundry.utils.randomID(), name: "", entries }));
}
