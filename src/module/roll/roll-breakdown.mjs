/**
 * Render a roll with its modifier breakdown inside the roll's expandable dice tooltip, so the breakdown is shown
 * when the roll is clicked rather than cluttering the card.
 * @param {Roll} roll - evaluated roll
 * @param {TStringValueWithLabel[]} modifiers
 * @return {Promise<string>} roll HTML
 */
export async function renderRollWithModifiers(roll, modifiers) {
  const container = document.createElement("div");
  container.innerHTML = await roll.render();
  if (!modifiers.length) {
    return container.innerHTML;
  }

  // Foundry only renders the tooltip for rolls with dice; add an empty one for flat formulas
  let wrapper = container.querySelector(".dice-tooltip .wrapper");
  if (!wrapper) {
    const tooltip = document.createElement("div");
    tooltip.classList.add("dice-tooltip");
    wrapper = document.createElement("div");
    wrapper.classList.add("wrapper");
    tooltip.append(wrapper);
    container.querySelector(".dice-total")?.before(tooltip);
  }
  wrapper.append(createModifierList(modifiers));
  return container.innerHTML;
}

/**
 * @param {TStringValueWithLabel[]} modifiers
 * @return {HTMLUListElement}
 */
function createModifierList(modifiers) {
  const list = document.createElement("ul");
  list.classList.add("roll-modifiers");
  list.dataset.rollModifiers = "";
  for (const { label, value } of modifiers) {
    const labelSpan = document.createElement("span");
    labelSpan.textContent = label;
    const valueSpan = document.createElement("span");
    valueSpan.classList.add("roll-modifiers__value");
    valueSpan.textContent = value;
    const item = document.createElement("li");
    item.dataset.rollModifier = "";
    item.append(labelSpan, valueSpan);
    list.append(item);
  }
  return list;
}
