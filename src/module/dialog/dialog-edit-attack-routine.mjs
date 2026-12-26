/* global foundry, game */
import { describeAttackRoutine, getRoutineItems } from "../attack-routine/attack-routine.mjs";
import { ATTACK_ROUTINE_ITEM_TYPES } from "../constants.mjs";

const TEMPLATE = "systems/acks/templates/dialog/attack-routine/editor.hbs";

/**
 * Edit an Attack Routine, or make a new one: its name, and what it attacks with how many times.
 * @param {AcksActor} actor
 * @param {TAttackRoutine} [routine]  Omit to make a new one
 * @return {Promise<{name: string, entries: TAttackRoutineEntry[]}|"delete"|null>} the edited routine, "delete" when the
 *   user wants to delete it, or null when the dialog is dismissed
 */
export default async function editAttackRoutine(actor, routine) {
  // the first item is the likeliest attack; a monster without items can still have a weapon attack
  const blank = { itemId: getRoutineItems(actor)[0]?.id ?? null, count: 1 };
  const entries = [...(routine?.entries ?? [blank]), blank];

  const content = document.createElement("div");
  content.innerHTML = await foundry.applications.handlebars.renderTemplate(TEMPLATE, {
    id: foundry.utils.randomID(),
    name: routine?.name ?? "",
    rows: entries.map(({ itemId, count }) => ({ count, groups: prepareOptions(actor, itemId) })),
  });

  const buttons = [
    {
      action: "save",
      label: "ACKS.attackRoutine.save",
      icon: "fas fa-save",
      default: true,
      callback: (_event, _button, dialog) => readRoutine(dialog.element),
    },
    { action: "cancel", label: "Cancel", icon: "fas fa-xmark" },
  ];
  if (routine) buttons.splice(1, 0, { action: "delete", label: "ACKS.Delete", icon: "fas fa-trash" });

  const result = await foundry.applications.api.DialogV2.wait({
    window: { title: routine ? "ACKS.attackRoutine.edit" : "ACKS.attackRoutine.new" },
    classes: ["acks2", "attack-routine-dialog"],
    position: { width: 460 },
    content,
    buttons,
    rejectClose: false,
    render: (_event, dialog) => activateListeners(dialog, actor),
  });
  // a button without a callback resolves to its action
  return result === "cancel" ? null : result;
}

/**
 * Choices for one row, grouped: the weapon slot, then the monster's own items by type. An item that is gone stays
 * selected, so that saving does not silently change it.
 * @param {AcksActor} actor
 * @param {string|null} selectedId
 * @return {{label: string, options: {value: string, label: string, selected: boolean}[]}[]}
 */
function prepareOptions(actor, selectedId) {
  const option = (value, label) => ({ value: value ?? "", label, selected: value === selectedId });
  const items = getRoutineItems(actor);

  const general = [option(null, game.i18n.localize("ACKS.attackRoutine.anyWeapon"))];
  if (selectedId !== null && !items.some((item) => item.id === selectedId)) {
    general.push(option(selectedId, game.i18n.localize("ACKS.attackRoutine.missingItem")));
  }

  const groups = ATTACK_ROUTINE_ITEM_TYPES.map((type) => ({
    label: game.i18n.localize(`TYPES.Item.${type}`),
    options: items.filter((item) => item.type === type).map((item) => option(item.id, item.name)),
  })).filter(({ options }) => options.length);
  return [{ label: game.i18n.localize("ACKS.attackRoutine.general"), options: general }, ...groups];
}

/**
 * @param {DialogV2} dialog
 * @param {AcksActor} actor
 */
function activateListeners(dialog, actor) {
  const { element } = dialog;
  const list = element.querySelector(".attack-routine-dialog__entries");
  const blankRow = list.lastElementChild;
  blankRow.remove();

  const refresh = () => {
    const routine = readRoutine(element);
    const isEmpty = !routine.entries.length;
    element.querySelector('[data-action="save"]').disabled = isEmpty;
    element.querySelector(".attack-routine-dialog__summary").textContent = isEmpty
      ? game.i18n.localize("ACKS.attackRoutine.empty")
      : describeAttackRoutine(actor, routine);
  };

  element.querySelector("[data-add]").addEventListener("click", () => {
    list.append(blankRow.cloneNode(true));
    refresh();
  });
  list.addEventListener("click", (event) => {
    if (!event.target.closest("[data-remove]")) return;
    event.target.closest("li").remove();
    refresh();
  });
  element.addEventListener("input", refresh);
  refresh();
}

/**
 * @param {HTMLElement} element
 * @return {{name: string, entries: TAttackRoutineEntry[]}}
 */
function readRoutine(element) {
  const rows = [...element.querySelectorAll(".attack-routine-dialog__entry")];
  return {
    name: element.querySelector('[name="name"]').value.trim(),
    entries: rows.map((row) => ({
      itemId: row.querySelector('[data-field="itemId"]').value || null,
      count: Math.max(1, Math.floor(row.querySelector('[data-field="count"]').valueAsNumber) || 1),
    })),
  };
}
