/* global foundry, game */

/** Change types whose numeric value can be listed as a signed modifier. */
const SIGN_BY_CHANGE_TYPE = Object.freeze({ add: 1, subtract: -1 });

/**
 * Break one or more actor modifier fields that add to the same roll into labelled roll modifiers: their stored values
 * (set in Actor Tweaks), one line for each active Active Effect that adds to any of them (a Condition, for example),
 * and an "Other Effects" line for whatever effects changed that cannot be listed, such as multiplied or overridden
 * values (ADR 0003). An effect that changes several of the fields shows once, with its total.
 * Together the lines always add up to the sum of the fields' prepared values.
 * @param {CharacterData|MonsterData} system - actor system data
 * @param {string|string[]} paths - path of each modifier field under `system`, e.g. `"attack.mod.melee"`
 * @param {string} label - label of the stored values
 * @return {TNumValueWithLabel[]}
 */
export function getEffectModifierBreakdown(system, paths, label) {
  const fields = [paths].flat();
  const sum = (source) =>
    fields.reduce((total, path) => total + (Number(foundry.utils.getProperty(source, path)) || 0), 0);
  const stored = sum(system._source);
  const prepared = sum(system);
  const modifiers = [{ label, value: stored }];

  let listed = stored;
  const keys = fields.map((path) => `system.${path}`);
  for (const effect of system.parent?.allApplicableEffects() ?? []) {
    if (!effect.active) continue;
    const value = effect.system.changes.reduce((total, change) => total + getListedValue(change, keys), 0);
    if (!value) continue;
    modifiers.push({ label: effect.name, value });
    listed += value;
  }

  const other = prepared - listed;
  if (other) {
    modifiers.push({ label: game.i18n.localize("ACKS.throw.modifier.otherEffects"), value: other });
  }
  return modifiers;
}

/**
 * Break an actor multiplier field into labelled factors: one line for each active Active Effect that multiplies it,
 * with the product of its changes, and an "Other Effects" line for whatever else changed it, such as an override.
 * Together the factors always multiply to the field's prepared value; a factor of 1 is left out.
 * @param {CharacterData|MonsterData} system - actor system data
 * @param {string} path - path of the multiplier field under `system`, e.g. `"hp.bhr.mod.multiplier"`
 * @return {TNumValueWithLabel[]}
 */
export function getEffectMultiplierBreakdown(system, path) {
  const key = `system.${path}`;
  const stored = Number(foundry.utils.getProperty(system._source, path)) || 0;
  const prepared = Number(foundry.utils.getProperty(system, path)) || 0;
  const factors =
    stored === 1 ? [] : [{ label: game.i18n.localize(system.schema.getField(path).label), value: stored }];

  let listed = stored;
  for (const effect of system.parent?.allApplicableEffects() ?? []) {
    if (!effect.active) continue;
    const value = effect.system.changes.reduce((product, change) => {
      const factor = Number(change.value);
      return change.key === key && change.type === "multiply" && Number.isFinite(factor) ? product * factor : product;
    }, 1);
    if (value === 1) continue;
    factors.push({ label: effect.name, value });
    listed *= value;
  }

  if (listed !== prepared) {
    const other = listed ? prepared / listed : prepared;
    factors.push({ label: game.i18n.localize("ACKS.throw.modifier.otherEffects"), value: other });
  }
  return factors;
}

/**
 * @param {{key: string, type: string, value: unknown}} change - Active Effect change
 * @param {string[]} keys - the change keys being listed
 * @return {number} the signed amount the change adds to one of `keys`, or 0 if it cannot be listed
 */
function getListedValue(change, keys) {
  const sign = SIGN_BY_CHANGE_TYPE[change.type];
  const value = Number(change.value);
  return keys.includes(change.key) && sign && Number.isFinite(value) ? sign * value : 0;
}
