/* global ChatMessage, foundry */
import MigrationBase from "../runner/migration-base.mjs";
import { migrateWageText } from "../../data/actor/templates/wage.mjs";

/**
 * Turns every actor's wage `retainer.wage` from text into a number of gold pieces per month (#341).
 *
 * A text that is not a wage in gold pieces ("5 sp", "2d6") becomes 0, and one chat message tells the GM which actors
 * had one and what it said. The same conversion runs in memory, without the message, in each actor data model's
 * `migrateData()`.
 */
export class Migration17WageAsNumber extends MigrationBase {
  static version = 17;

  /**
   * Actors whose wage could not be read, with its old text.
   * @type {{name: string, text: string}[]}
   */
  #unreadable = [];

  /**
   * @override
   * @inheritDoc
   */
  async updateActor(source) {
    const text = migrateWageText(source.system);
    if (text !== null) this.#unreadable.push({ name: source.name, text });
  }

  /**
   * @override
   * @inheritDoc
   */
  async report() {
    if (!this.#unreadable.length) return;
    const content = await foundry.applications.handlebars.renderTemplate(
      "systems/acks/templates/chat/unreadable-wages.hbs",
      { actors: this.#unreadable },
    );
    await ChatMessage.implementation.create({
      content,
      whisper: ChatMessage.implementation.getWhisperRecipients("GM"),
    });
  }
}
