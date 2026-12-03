import HitDiceCountField from "../data/actor/fields/hit-dice-count-field.mjs";

/**
 * The dice formula that rolls a creature's Hit Points from its Hit Dice, by the ACKS II rules:
 * - each Hit Die adds the CON modifier and counts as at least 1;
 * - a fractional count 1/N rolls one Hit Die and divides the result by N, rounded up, before adding CON;
 * - the modifier is added once, and the total is at least 1.
 *
 * Where a floor cannot matter (CON modifier and Hit Dice modifier of 0 or more) the formula leaves it out, so the
 * usual case reads like the stat block: `2d8 + 2`.
 * @param {THitDice} hitDice
 * @param {number} conModifier
 * @return {string}
 */
export function hitDiceFormula({ count, die, modifier }, conModifier) {
  const isFraction = count < 1;
  const dieCount = isFraction ? 1 : count;
  const perDieTerm = isFraction ? `ceil(1d${die} / ${HitDiceCountField.denominator(count)})` : `1d${die}`;

  let diceTerm;
  if (conModifier < 0) {
    diceTerm = Array.from({ length: dieCount }, () => `max(${perDieTerm} - ${-conModifier}, 1)`).join(" + ");
  } else {
    diceTerm = isFraction ? perDieTerm : `${count}d${die}`;
    if (conModifier > 0) diceTerm += ` + ${conModifier * dieCount}`;
  }

  if (modifier > 0) return `${diceTerm} + ${modifier}`;
  if (modifier < 0) return `max(${diceTerm} - ${-modifier}, 1)`;
  return diceTerm;
}
