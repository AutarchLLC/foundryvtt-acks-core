/**
 * Who sees the message of a roll the system makes for a combatant. The roll of a hidden combatant goes to the GM only,
 * and players must not learn that it was made at all.
 * @param {Combatant} combatant
 * @return {{isSecret: boolean, messageMode: string|undefined}} without a mode, the user's current one applies
 */
export function getCombatantRollVisibility(combatant) {
  const isHidden = Boolean(combatant.hidden || combatant.token?.hidden);
  return { isSecret: isHidden, messageMode: isHidden ? "gm" : undefined };
}
