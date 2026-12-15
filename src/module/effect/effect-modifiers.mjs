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
 * @param {{key: string, type: string, value: unknown}} change - Active Effect change
 * @param {string[]} keys - the change keys being listed
 * @return {number} the signed amount the change adds to one of `keys`, or 0 if it cannot be listed
 */
function getListedValue(change, keys) {
  const sign = SIGN_BY_CHANGE_TYPE[change.type];
  const value = Number(change.value);
  return keys.includes(change.key) && sign && Number.isFinite(value) ? sign * value : 0;
}
