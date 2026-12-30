/* global game */
import { renderRollWithModifiers } from "./roll-breakdown.mjs";

const TEMPLATE = "systems/acks/templates/chat/roll-result.hbs";

/**
 * Prepare the chat message of a simple roll.
 * @param {TRollDescription} description
 * @param {TRollOutcome} outcome
 * @return {Promise<TRollMessage>}
 */
export async function prepareRollMessage(description, outcome) {
  const { title, img, formula, includedModifiers, speaker, messageMode, outcomeLabels } = description;
  const { roll, total, targetValue, isSuccess, tableResult } = outcome;
  const labels = outcomeLabels ?? { success: "ACKS.Success", failure: "ACKS.Failure" };
  return {
    template: TEMPLATE,
    context: {
      title,
      img,
      tableResult,
      outcome: isSuccess === null ? null : { isSuccess, label: isSuccess ? labels.success : labels.failure },
      targetValue,
      minimumNote: total === roll.total ? null : game.i18n.format("ACKS.roll.minimum", { value: total }),
      rollHTML: await renderRollWithModifiers(roll, [...includedModifiers, ...formula.effectiveModifiers]),
    },
    rolls: [roll],
    speaker,
    messageMode,
  };
}
