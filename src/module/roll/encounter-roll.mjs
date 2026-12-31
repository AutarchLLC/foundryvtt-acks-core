/* global foundry, game, Roll */
import { ENCOUNTER_PLACE } from "../constants.mjs";
import { encounterEntryExists } from "../data/actor/templates/encounter.mjs";
import { makeRoll } from "./make-roll.mjs";
import { normalizeMessageMode } from "./roll-message.mjs";
import { evaluateRoll } from "./roll-resolution.mjs";

const TEMPLATE = "systems/acks/templates/chat/encounter-card.hbs";

/**
 * A roll that cannot be made from the stored Encounter: an absent entry, a loop of references, an invalid formula.
 * Its message is localised and meant for the user.
 */
export class EncounterRollError extends Error {}

/**
 * Name of an Encounter Entry: its Collective Noun, or the name of the entry itself ("Wilderness Lair").
 * @param {TEncounter} encounter
 * @param {string} key  Entry key, such as "wilderness.lair"
 * @return {string}
 */
export function encounterEntryName(encounter, key) {
  const noun = foundry.utils.getProperty(encounter, key)?.collectiveNoun?.trim();
  return noun || game.i18n.localize(`ACKS.encounter.entry.${key}`);
}

/**
 * An Encounter Entry as the sheet and chat show it: `Gang (2d4)`, or `Village (1d10 × Warband)` when it counts
 * another entry.
 * @param {TEncounter} encounter
 * @param {string} key
 * @return {string}
 */
export function describeEncounterEntry(encounter, key) {
  const entry = foundry.utils.getProperty(encounter, key);
  const number = entry.number.trim();
  const count = entry.entryRef ? `${number} × ${encounterEntryName(encounter, entry.entryRef)}` : number;
  return `${encounterEntryName(encounter, key)} (${count})`;
}

/**
 * Why the entry at `key` cannot be rolled: it, or an entry it counts, is absent or has an invalid formula, or the
 * references form a loop.
 * @param {TEncounter} encounter
 * @param {string} key  Entry key, such as "wilderness.lair"
 * @return {?string}  The localised reason, or null when the entry can be rolled
 */
export function encounterEntryProblem(encounter, key) {
  const seen = [];
  for (let current = key; current; current = foundry.utils.getProperty(encounter, current).entryRef) {
    const name = encounterEntryName(encounter, current);
    if (seen.includes(current)) return game.i18n.format("ACKS.encounter.error.loop", { name });
    seen.push(current);
    const entry = foundry.utils.getProperty(encounter, current);
    if (!encounterEntryExists(entry)) return game.i18n.format("ACKS.encounter.error.absent", { name });
    const formula = entry.number.trim();
    if (!Roll.validate(formula)) return game.i18n.format("ACKS.encounter.error.formula", { name, formula });
  }
  return null;
}

/**
 * Why a whole Dungeon or Wilderness Encounter cannot be rolled, or cannot always be: neither entry exists, or an
 * entry the Lair Chance can pick has a problem. Picks the same entries as {@link rollEncounter}.
 * @param {TEncounter} encounter
 * @param {ENCOUNTER_SETTING} setting
 * @return {?string}  The localised reason, or null when every roll will succeed
 */
export function encounterSettingProblem(encounter, setting) {
  const outsideKey = `${setting}.${ENCOUNTER_PLACE.OUTSIDE}`;
  const lairKey = `${setting}.${ENCOUNTER_PLACE.LAIR}`;
  const hasLair = encounterEntryExists(foundry.utils.getProperty(encounter, lairKey));
  if (!hasLair && !encounterEntryExists(foundry.utils.getProperty(encounter, outsideKey))) {
    const settingLabel = game.i18n.localize(`ACKS.encounter.${setting}`);
    return game.i18n.format("ACKS.encounter.error.none", { setting: settingLabel });
  }
  const chance = encounter.lairChance ?? 0;
  const keys = [];
  if (!hasLair || chance < 100) keys.push(outsideKey);
  if (hasLair && chance > 0) keys.push(lairKey);
  for (const key of keys) {
    const problem = encounterEntryProblem(encounter, key);
    if (problem) return problem;
  }
  return null;
}

/**
 * Throw when the entry at `key` cannot be rolled.
 * @param {TEncounter} encounter
 * @param {string} key
 * @throws {EncounterRollError}
 */
function checkEntry(encounter, key) {
  const problem = encounterEntryProblem(encounter, key);
  if (problem) throw new EncounterRollError(problem);
}

/**
 * Roll an Encounter Entry that {@link checkEntry} accepted, then every copy of the entry it counts.
 * @param {TEncounter} encounter
 * @param {string} key
 * @param {object} rollData
 * @param {string} messageMode
 * @return {Promise<TEncounterRollNode>}
 */
async function rollCheckedEntry(encounter, key, rollData, messageMode) {
  const entry = foundry.utils.getProperty(encounter, key);
  const roll = await evaluateRoll(new Roll(entry.number.trim(), rollData), messageMode);
  const node = {
    key,
    name: encounterEntryName(encounter, key),
    formula: roll.formula,
    total: roll.total,
    countsEntry: !!entry.entryRef,
    countedName: entry.entryRef ? encounterEntryName(encounter, entry.entryRef) : "",
    creatures: 0,
    children: [],
    rolls: [roll],
  };
  if (!entry.entryRef) {
    node.creatures = Math.max(0, roll.total);
    return node;
  }
  const copies = Math.max(0, Math.floor(roll.total));
  for (let i = 0; i < copies; i++) {
    const child = await rollCheckedEntry(encounter, entry.entryRef, rollData, messageMode);
    node.children.push(child);
    node.creatures += child.creatures;
    node.rolls.push(...child.rolls);
  }
  return node;
}

/**
 * Message mode for an encounter roll: a Public (or In Character) roll is whispered to the GM, so players do not
 * learn what is coming; Blind and Self stay as chosen. The GM can reveal the message afterwards.
 * @param {string} [requested]  The user's current mode by default
 * @return {string}
 */
function encounterMessageMode(requested) {
  const mode = normalizeMessageMode(requested);
  return mode === "public" || mode === "ic" ? "gm" : mode;
}

/**
 * Prepare the chat message of an encounter roll.
 * @param {AcksActor} actor
 * @param {TEncounterRollDescription} description
 * @param {TEncounterOutcome} outcome
 * @return {TRollMessage}
 */
function prepareEncounterMessage(actor, { title, messageMode }, { node, lair }) {
  return {
    template: TEMPLATE,
    context: {
      actor,
      title,
      entry: describeEncounterEntry(actor.system.encounter, node.key),
      node,
      lair: lair && {
        total: lair.roll.total,
        chance: lair.chance,
        result: game.i18n.localize(lair.inLair ? "ACKS.encounter.lair" : "ACKS.encounter.outside"),
      },
    },
    rolls: [lair?.roll, ...node.rolls].filter(Boolean),
    speaker: { actor, token: actor.token },
    messageMode,
  };
}

/**
 * Roll the Lair Chance if there is one, then the entry it picks.
 * @param {AcksActor} actor
 * @param {TEncounterRollDescription} description
 * @return {Promise<TEncounterOutcome>}
 * @throws {EncounterRollError}
 */
async function resolveEncounter(actor, { key, lairKey, lairChance, messageMode }) {
  const { encounter } = actor.system;
  let lair = null;
  if (lairChance > 0) {
    const roll = await evaluateRoll(new Roll("1d100"), messageMode);
    lair = { roll, chance: lairChance, inLair: roll.total <= lairChance };
  }

  const rolledKey = lair?.inLair ? lairKey : key;
  checkEntry(encounter, rolledKey);
  const node = await rollCheckedEntry(encounter, rolledKey, actor.getRollData(), messageMode);
  return {
    roll: node.rolls[0],
    total: node.creatures,
    targetValue: null,
    isSuccess: null,
    node,
    lair,
    message: null,
  };
}

/**
 * @param {AcksActor} actor
 * @param {Omit<TEncounterRollDescription, "messageMode">} description
 * @param {TRollOptions} options
 * @return {Promise<TEncounterOutcome>}
 */
function makeEncounterRoll(actor, description, { messageMode, createMessage }) {
  return makeRoll(
    { ...description, messageMode: encounterMessageMode(messageMode) },
    { skipDialog: true, createMessage },
    {
      resolve: (described) => resolveEncounter(actor, described),
      prepareMessage: (described, outcome) => prepareEncounterMessage(actor, described, outcome),
    },
  );
}

/**
 * Roll one Encounter Entry of a monster, following its references, and post the result to chat.
 * @param {AcksActor} actor
 * @param {string} key  Entry key, such as "wilderness.lair"
 * @param {TRollOptions} [options]
 * @return {Promise<TEncounterOutcome>}
 * @throws {EncounterRollError}
 */
export async function rollEncounterEntry(actor, key, options = {}) {
  // the entry's own name ("Wilderness Lair"), so the card says which setting it is in; the Collective Noun is in the
  // entry line below it
  return makeEncounterRoll(actor, { title: game.i18n.localize(`ACKS.encounter.entry.${key}`), key }, options);
}

/**
 * Roll a monster's whole Dungeon or Wilderness Encounter and post the result to chat. With an in-Lair entry and a
 * Lair Chance above 0%, a d100 at or below the chance picks the in-Lair entry; otherwise the outside entry is rolled.
 * @param {AcksActor} actor
 * @param {ENCOUNTER_SETTING} setting
 * @param {TRollOptions} [options]
 * @return {Promise<TEncounterOutcome>}
 * @throws {EncounterRollError}
 */
export async function rollEncounter(actor, setting, options = {}) {
  const encounter = actor.system.encounter;
  const title = game.i18n.localize(`ACKS.encounter.${setting}`);
  const key = `${setting}.${ENCOUNTER_PLACE.OUTSIDE}`;
  const lairKey = `${setting}.${ENCOUNTER_PLACE.LAIR}`;
  const hasLair = encounterEntryExists(foundry.utils.getProperty(encounter, lairKey));
  if (!hasLair && !encounterEntryExists(foundry.utils.getProperty(encounter, key))) {
    throw new EncounterRollError(game.i18n.format("ACKS.encounter.error.none", { setting: title }));
  }
  const lairChance = hasLair ? (encounter.lairChance ?? 0) : 0;
  return makeEncounterRoll(actor, { title, key, lairKey, lairChance }, options);
}
