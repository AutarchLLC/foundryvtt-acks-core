/* global game */

/**
 * Whether the user holds the key that skips roll dialogs.
 * @param {?Event} event - the click that asks for the roll
 * @return {boolean}
 */
export function isSkipDialogKeyHeld(event) {
  return Boolean(event?.[game.settings.get("acks", "skip-dialog-key")]);
}
