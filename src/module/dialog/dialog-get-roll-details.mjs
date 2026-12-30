/* global foundry, game, CONFIG */
import ModifiedFormula from "../roll/modified-formula.mjs";

/**
 * Show the simple roll dialog, where the player enters a situational modifier and picks the message mode. It can't be
 * confirmed while the modifier is not a valid roll formula.
 * @param {TRollDescription} description - the roll to be made
 * @return {Promise<?{situational: string, messageMode: string}>} null if the dialog was dismissed
 */
export default async function getRollDetails({ title, hint, formula, messageMode }) {
  const { createFormGroup, createSelectInput, createTextInput } = foundry.applications.fields;
  const contentParts = [];

  if (hint) {
    const hintDiv = document.createElement("div");
    hintDiv.textContent = hint;
    hintDiv.classList.add("roll-details");
    contentParts.push(hintDiv);
  }

  contentParts.push(
    createFormGroup({
      input: createTextInput({ name: "formula", disabled: true, value: formula.formula }),
      label: "ACKS.Formula",
      localize: true,
    }),
    createFormGroup({
      input: createTextInput({ name: "bonus", placeholder: game.i18n.localize("ACKS.RollExample") }),
      label: "ACKS.SitMod",
      localize: true,
    }),
    createFormGroup({
      input: createSelectInput({
        name: "messageMode",
        options: Object.entries(CONFIG.ChatMessage.modes).map(([value, { label }]) => ({ value, label })),
        value: messageMode,
        localize: true,
      }),
      label: "ACKS.MessageMode",
      localize: true,
    }),
  );

  const details = await foundry.applications.api.DialogV2.input({
    window: { title },
    content: contentParts.map((element) => element.outerHTML).join(""),
    position: { width: 420 },
    ok: {
      label: "ACKS.Roll",
      icon: "fas fa-dice-d20",
    },
    render: (_event, dialog) => {
      const input = dialog.element.querySelector('input[name="bonus"]');
      const button = dialog.element.querySelector('button[data-action="ok"]');
      input.addEventListener("input", () => {
        const isValid = ModifiedFormula.isValidModifier(input.value);
        input.setCustomValidity(isValid ? "" : game.i18n.localize("ACKS.throw.error.invalidSituational"));
        button.disabled = !isValid;
      });
    },
  });
  return details && { situational: details.bonus ?? "", messageMode: details.messageMode };
}
