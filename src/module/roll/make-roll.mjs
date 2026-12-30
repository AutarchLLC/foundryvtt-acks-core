/* global game */
import * as ACKSDialog from "../dialog/index.mjs";
import { ROLL_TYPE } from "../constants.mjs";
import ModifiedFormula from "./modified-formula.mjs";
import { prepareRollMessage } from "./roll-card.mjs";
import { createRollMessage, normalizeMessageMode } from "./roll-message.mjs";
import { resolveRoll } from "./roll-resolution.mjs";

/**
 * The one way to make a roll that posts to chat, in three steps: describe it, resolve it, post it.
 *
 * The defaults make a simple roll described by {@link describeRoll}. A roll with its own dialog, rules or card, such as
 * the attack throw, passes its own steps.
 * @template {{messageMode: string}} Description
 * @template {TRollOutcome} Outcome
 * @param {Description} description - the roll as it is made without the dialog
 * @param {TRollOptions} [options] - `skipDialog` and `createMessage`; the others belong in the description
 * @param {object} [steps]
 * @param {(description: Description) => Promise<?Description>} [steps.askDetails] - show the dialog; resolves to the
 * completed description, or null if it was dismissed
 * @param {(description: Description) => Promise<Outcome>} [steps.resolve] - roll without posting
 * @param {(description: Description, outcome: Outcome) => Promise<TRollMessage>} [steps.prepareMessage]
 * @return {Promise<?Outcome>} null if the dialog was dismissed
 */
export async function makeRoll(
  description,
  { skipDialog = false, createMessage = true } = {},
  { askDetails = askRollDetails, resolve = resolveRoll, prepareMessage = prepareRollMessage } = {},
) {
  const completed = skipDialog ? description : await askDetails(description);
  if (!completed) return null;
  const outcome = await resolve(completed);
  if (createMessage) {
    outcome.message = await createRollMessage(await prepareMessage(completed, outcome));
  }
  return outcome;
}

/**
 * Describe a simple roll.
 * @param {object} roll
 * @param {string} roll.title - title of the dialog and the chat card
 * @param {string} roll.formula - dice formula without modifiers
 * @param {(TNumValueWithLabel|TStringValueWithLabel)[]} [roll.modifiers=[]] - added to the formula
 * @param {TStringValueWithLabel[]} [roll.includedModifiers=[]] - already in the formula, only listed in the breakdown
 * @param {ROLL_TYPE} [roll.type] - success rule; none by default
 * @param {?number} [roll.targetValue=null] - what the total is compared with
 * @param {{success: string, failure: string}} [roll.outcomeLabels] - localisation keys that replace "Success" and
 * "Failure" on the card
 * @param {?Record<number, string>} [roll.table=null] - results by the lowest total that gives them
 * @param {?number} [roll.minimum=null] - the outcome's total is at least this
 * @param {string} [roll.hint=""] - explains the roll in the dialog
 * @param {string} [roll.img=""] - image on the card
 * @param {object} [roll.data={}] - roll data for `@` references
 * @param {object} [roll.speaker={}] - who rolls, as `ChatMessage.getSpeaker` takes it
 * @param {TRollOptions} [options] - what the caller of the roll method asked for
 * @return {TRollDescription}
 */
export function describeRoll(
  {
    title,
    formula,
    modifiers = [],
    includedModifiers = [],
    type = ROLL_TYPE.RESULT,
    targetValue = null,
    outcomeLabels = null,
    table = null,
    minimum = null,
    hint = "",
    img = "",
    data = {},
    speaker = {},
  },
  options = {},
) {
  return {
    title,
    formula: new ModifiedFormula(formula).addModifiers(modifiers).addModifiers(options.modifiers ?? []),
    includedModifiers,
    type,
    // the caller can replace the Target Value of a Throw, but not the number that other rolls stay at or under
    targetValue: type === ROLL_TYPE.ABOVE ? (options.targetValue ?? targetValue) : targetValue,
    outcomeLabels,
    table,
    minimum,
    hint,
    img,
    data,
    speaker,
    messageMode: normalizeMessageMode(options.messageMode),
  };
}

/**
 * Show the simple roll dialog, and add what the player entered to the description.
 * @param {TRollDescription} description
 * @return {Promise<?TRollDescription>} null if the dialog was dismissed
 */
async function askRollDetails(description) {
  const details = await ACKSDialog.getRollDetails(description);
  if (!details) return null;
  const formula = new ModifiedFormula(description.formula.base)
    .addModifiers(description.formula.modifiers)
    .addModifier(game.i18n.localize("ACKS.SitMod"), details.situational);
  return { ...description, formula, messageMode: details.messageMode };
}
