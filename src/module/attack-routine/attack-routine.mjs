/* global foundry, game */
import { ATTACK_ROUTINE_ITEM_TYPES, ITEM_TYPE } from "../constants.mjs";

/**
 * Attack Routines (#338): what they show, and using and editing them. They work for any actor whose data model has
 * `attackRoutinesField()`, although only monsters have it so far.
 *
 * Routines are a visual clue for the Judge. Items used outside of them are never counted.
 */

/** Attacks being made right now, by attack: a second click can't make an attack that is no longer left. */
const pending = new Map();

/** Counts are written one at a time, so two attacks that end together are both counted. */
const writes = new foundry.utils.Semaphore(1);

/**
 * The actor's items that can be an attack in a routine.
 * @param {AcksActor} actor
 * @return {AcksItem[]} by type, then by name
 */
export function getRoutineItems(actor) {
  return ATTACK_ROUTINE_ITEM_TYPES.flatMap((type) =>
    actor.items.filter((item) => item.type === type).sort((a, b) => a.name.localeCompare(b.name, game.i18n.lang)),
  );
}

/**
 * The weapons that can fill the weapon slot of a routine: all but the Natural Weapons.
 * @param {AcksActor} actor
 * @return {AcksItem[]}
 */
export function getSlotWeapons(actor) {
  return getRoutineItems(actor).filter((item) => item.type === ITEM_TYPE.WEAPON && !item.system.isNatural);
}

/**
 * The routine as a stat block prints it, without its name: "3 attacks (2 × Claw, 1 × Bite)".
 * @param {AcksActor} actor
 * @param {TAttackRoutine} routine
 * @return {string}
 */
export function describeAttackRoutine(actor, routine) {
  const total = routine.entries.reduce((sum, { count }) => sum + count, 0);
  const entries = routine.entries.map((entry) => `${entry.count} × ${entryName(actor, entry)}`).join(", ");
  return game.i18n.format(`ACKS.attackRoutine.summary.${total === 1 ? "one" : "other"}`, { total, entries });
}

/**
 * Whether the creature has already attacked with its active routine.
 * @param {AcksActor} actor
 * @return {boolean}
 */
export function hasUsedAttacks(actor) {
  return !!getActive(actor)?.used.some((used) => used > 0);
}

/**
 * @param {AcksActor} actor
 * @param {string} id
 * @return {TAttackRoutine|undefined}
 */
export function getAttackRoutine(actor, id) {
  return actor.system.attackRoutines.list.find((routine) => routine.id === id);
}

/**
 * Sheet context of every routine.
 * @param {AcksActor} actor
 * @return {object[]}
 */
export function prepareAttackRoutines(actor) {
  const active = getActive(actor);
  const slotWeapons = getSlotWeapons(actor);
  return actor.system.attackRoutines.list.map((routine) => {
    const isActive = routine.id === active?.routine.id;
    const entries = routine.entries.map((entry, index) => {
      const left = entry.count - (isActive ? active.used[index] : 0);
      const problem = entryProblem(actor, entry, slotWeapons);
      return {
        name: entryName(actor, entry),
        problem,
        blocked: !!problem || left === 0,
        picksWeapon: entry.itemId === null && slotWeapons.length > 1,
        // one dot per attack; clicking a dot that is left uses it and those after it, any other gives back up to it
        dots: Array.from({ length: entry.count }, (_, dot) => ({ left: dot < left, sets: dot < left ? dot : dot + 1 })),
      };
    });
    return {
      id: routine.id,
      name: routine.name,
      summary: describeAttackRoutine(actor, routine),
      isActive,
      hasProblem: entries.some((entry) => entry.problem),
      entries,
    };
  });
}

/**
 * Use a routine this round, with all its attacks left. Replaces the active one.
 * @param {AcksActor} actor
 * @param {string} id
 * @return {Promise<void>}
 */
export async function activateAttackRoutine(actor, id) {
  const routine = getAttackRoutine(actor, id);
  if (routine) await update(actor, { active: id, used: routine.entries.map(() => 0) });
}

/**
 * Stop using a routine. Does nothing for a creature without an active one.
 * @param {AcksActor} actor
 * @return {Promise<void>}
 */
export async function clearAttackRoutine(actor) {
  if (actor.system.attackRoutines?.active) await update(actor, { active: null, used: [] });
}

/**
 * Give back all attacks of the active routine.
 * @param {AcksActor} actor
 * @return {Promise<void>}
 */
export async function restoreAttacks(actor) {
  const active = getActive(actor);
  if (active) await activateAttackRoutine(actor, active.routine.id);
}

/**
 * Correct how many attacks are left in one entry of the active routine.
 * @param {AcksActor} actor
 * @param {number} index  Entry of the routine
 * @param {number} left
 * @return {Promise<void>}
 */
export async function setAttacksLeft(actor, index, left) {
  await writes.add(async () => {
    const active = getActive(actor);
    const entry = active?.routine.entries[index];
    if (entry) await update(actor, { used: active.used.with(index, Math.clamp(entry.count - left, 0, entry.count)) });
  });
}

/**
 * Make one attack of the active routine. It counts only once it is made: dismissing the Attack Throw dialog costs
 * nothing.
 * @param {AcksActor} actor
 * @param {number} index  Entry of the routine
 * @param {object} [options]
 * @param {string} [options.weaponId]  Weapon for the weapon slot; not needed when there is only one
 * @param {boolean} [options.skipDialog=false]
 * @return {Promise<boolean>} whether the attack was made
 */
export async function makeRoutineAttack(actor, index, { weaponId, skipDialog = false } = {}) {
  const active = getActive(actor);
  const entry = active?.routine.entries[index];
  const item = entry && getEntryItem(actor, entry, weaponId);
  if (!item) return false;

  const key = `${actor.uuid}.${active.routine.id}.${index}`;
  const underway = pending.get(key) ?? 0;
  if (active.used[index] + underway >= entry.count) return false;

  pending.set(key, underway + 1);
  try {
    if (!(await item.use({ skipDialog }))) return false;
    await writes.add(async () => {
      // the routine may have been stopped, switched or edited while the dialog was open
      const now = getActive(actor);
      const current = now?.routine.id === active.routine.id ? now.routine.entries[index] : null;
      if (current?.itemId !== entry.itemId) return;
      await update(actor, { used: now.used.with(index, Math.min(now.used[index] + 1, current.count)) });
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
 * @param {AcksActor} actor
 * @param {{id?: string, name: string, entries: TAttackRoutineEntry[]}} routine
 * @return {Promise<void>}
 */
export async function saveAttackRoutine(actor, routine) {
  const list = storedList(actor);
  const index = list.findIndex(({ id }) => id === routine.id);
  if (index < 0) {
    await update(actor, { list: [...list, { ...routine, id: foundry.utils.randomID() }] });
    return;
  }

  const changes = { list: list.with(index, routine) };
  const active = getActive(actor);
  if (active?.routine.id === routine.id) {
    const before = active.routine.entries.map(({ itemId }, i) => ({ itemId, used: active.used[i] }));
    changes.used = routine.entries.map(({ itemId, count }) => {
      const match = before.findIndex((entry) => entry.itemId === itemId);
      return match < 0 ? 0 : Math.min(before.splice(match, 1)[0].used, count);
    });
  }
  await update(actor, changes);
}

/**
 * @param {AcksActor} actor
 * @param {string} id
 * @return {Promise<void>}
 */
export async function deleteAttackRoutine(actor, id) {
  const changes = { list: storedList(actor).filter((routine) => routine.id !== id) };
  if (actor.system.attackRoutines.active === id) Object.assign(changes, { active: null, used: [] });
  await update(actor, changes);
}

/**
 * The active routine and the attacks used in each of its entries.
 * @param {AcksActor} actor
 * @return {{routine: TAttackRoutine, used: number[]}|null}
 */
function getActive(actor) {
  const { active, used } = actor.system.attackRoutines;
  const routine = active && getAttackRoutine(actor, active);
  return routine ? { routine, used: routine.entries.map((_, index) => used[index] ?? 0) } : null;
}

/**
 * The item an entry attacks with.
 * @param {AcksActor} actor
 * @param {TAttackRoutineEntry} entry
 * @param {string} [weaponId]  Weapon chosen for the weapon slot
 * @return {AcksItem|undefined}
 */
function getEntryItem(actor, entry, weaponId) {
  if (entry.itemId !== null) return actor.items.get(entry.itemId);
  const weapons = getSlotWeapons(actor);
  if (weaponId) return weapons.find((weapon) => weapon.id === weaponId);
  return weapons.length === 1 ? weapons[0] : undefined;
}

/**
 * @param {AcksActor} actor
 * @param {TAttackRoutineEntry} entry
 * @return {string}
 */
function entryName(actor, { itemId }) {
  if (itemId === null) return game.i18n.localize("ACKS.attackRoutine.weapon");
  return actor.items.get(itemId)?.name ?? game.i18n.localize("ACKS.attackRoutine.missingItem");
}

/**
 * Why an entry can't be used at all, or an empty string.
 * @param {AcksActor} actor
 * @param {TAttackRoutineEntry} entry
 * @param {AcksItem[]} slotWeapons
 * @return {string}
 */
function entryProblem(actor, { itemId }, slotWeapons) {
  if (itemId === null) return slotWeapons.length ? "" : game.i18n.localize("ACKS.attackRoutine.noWeapon");
  return actor.items.has(itemId) ? "" : game.i18n.localize("ACKS.attackRoutine.missingItemHint");
}

/**
 * A copy of the stored routines, to change and write back.
 * @param {AcksActor} actor
 * @return {TAttackRoutine[]}
 */
function storedList(actor) {
  return foundry.utils.deepClone(actor.system._source.attackRoutines.list);
}

/**
 * @param {AcksActor} actor
 * @param {{list?: TAttackRoutine[], active?: string|null, used?: number[]}} changes
 * @return {Promise<AcksActor>}
 */
function update(actor, changes) {
  return actor.update({ system: { attackRoutines: changes } });
}
