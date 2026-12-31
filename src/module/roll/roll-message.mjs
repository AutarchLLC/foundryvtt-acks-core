/* global foundry, game, ChatMessage, CONFIG */

/**
 * The chat message mode to use for a requested one.
 * @param {?string} [messageMode]
 * @return {string} the requested mode, or the user's current one when it is missing or unknown
 */
export function normalizeMessageMode(messageMode) {
  return messageMode in CONFIG.ChatMessage.modes ? messageMode : game.settings.get("core", "messageMode");
}

/**
 * Of messages that are posted together, let only one play its sound: one that everyone gets, if there is one.
 * @param {TChatMessageData[]} messageData - changed in place
 */
export function keepOneSound(messageData) {
  const audible = messageData.find(({ flags }) => !flags?.acks?.isSecretRoll) ?? messageData[0];
  for (const data of messageData) {
    if (data !== audible) data.sound = null;
  }
}

/**
 * Post rolls to chat, all in one operation. Each message carries its dice, so message modes, hidden results and
 * Dice So Nice are handled by Foundry.
 * @param {TRollMessage[]} messages
 * @return {Promise<ChatMessage[]>} the created messages, not always in the order given
 */
export async function createRollMessages(messages) {
  const cls = ChatMessage.implementation;
  const messageData = await Promise.all(
    messages.map(async ({ template, context, rolls, speaker, messageMode, isSecret = false }) => {
      const data = {
        content: await foundry.applications.handlebars.renderTemplate(template, context),
        rolls,
        speaker: cls.getSpeaker(speaker),
      };
      if (isSecret) data.flags = { acks: { isSecretRoll: true } };
      // the mode is applied to each message, as the creation option would apply one mode to all of them
      return cls.applyMode(data, normalizeMessageMode(messageMode));
    }),
  );
  keepOneSound(messageData);
  return cls.create(messageData);
}

/**
 * Post one roll to chat.
 * @param {TRollMessage} message
 * @return {Promise<?ChatMessage>} null if a module prevented it
 */
export async function createRollMessage(message) {
  const [created] = await createRollMessages([message]);
  return created ?? null;
}
