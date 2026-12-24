export default class MigrationBase {
  /** @type number */
  static version = 0;

  version = this.constructor.version;

  /**
   * Setting requiresFlush to true will indicate that the migration runner should not call any more
   * migrations after this in a batch. Use this if you are adding items to actors for instance.
   */
  requiresFlush = false;

  /**
   * Read what this migration needs to know about more than one document. Called once, before any pending migration
   * writes anything, earlier phases included.
   * @return {Promise<void>}
   */
  async prepare() {}

  /**
   * Migrate a single actor. Mutate `source` in place.
   *
   * `source` is the actor's stored data as the server holds it, legacy keys included. Only
   * `source.system`, `source.flags` and the `source.items` / `source.effects` rosters are written back.
   * Flags are written as a change: set or change one, but removing one is not written.
   *
   * Modify actor fields:  source.system.foo = newValue
   * Set a flag:           foundry.utils.setProperty(source, "flags.acks.foo", value)
   * Add an item:          push to source.items WITHOUT an _id
   * Remove an item:       splice/filter source.items by _id
   *
   * Item roster changes (add/remove) must only be done here, not in updateItem.
   * The runner diffs source.items by _id after this method runs:
   *   - Entry without _id  → createEmbeddedDocuments
   *   - Original _id missing from result → deleteEmbeddedDocuments
   *   - Do NOT copy an existing item with its _id to "duplicate" it — that updates the original.
   *
   * Embedded active effects follow the same rules through source.effects: edit an entry in place,
   * push one without an _id to create it, filter one out to delete it. Only effects whose data
   * changed are written. For an unlinked token, source.effects is the synthetic actor's full list
   * (base actor plus delta), and changes land in the delta.
   *
   * To delete a field from the DB use MigrationUtil.markPropertyForDeletion().
   *
   * @param {object} source  Actor plain object. Mutate in place.
   * @param {object} [context]
   * @param {boolean} [context.isWorldActor]  Is this an actor of the world, not one in a compendium or a token delta?
   *                                          Ids do not tell: a compendium actor can share its id with a world actor.
   * @param {TokenDocument} [context.token]    The unlinked token, when `source` is its delta
   * @return {Promise<void>}
   *
   * @example <caption>A — Rename a field</caption>
   * if (source.system.saves?.wand !== undefined && source.system.saves?.implements === undefined) {
   *   source.system.saves.implements = source.system.saves.wand;
   *   // Copy first, then mark the old key: the runner removes it from the DB.
   *   MigrationUtil.markPropertyForDeletion(source.system, "saves.wand");
   * }
   *
   * @example <caption>B — Restructure a flat value into an object</caption>
   * if (typeof source.system.movement === "number") {
   *   const old = source.system.movement;
   *   source.system.movement = { exploration: old, combat: old * 3 };
   * }
   *
   * @example <caption>C — Type coercion</caption>
   * if (typeof source.system.details?.xp === "string") {
   *   source.system.details.xp = Number(source.system.details.xp) || 0;
   * }
   *
   * @example <caption>D — Add a new embedded item</caption>
   * if (!source.items.some((i) => i.type === "language" && i.name === "Common")) {
   *   source.items.push({ type: "language", name: "Common", system: {} }); // no _id!
   * }
   *
   * @example <caption>E — Remove an embedded item</caption>
   * source.items = source.items.filter((i) => i.type !== "money" || i.name !== "Obsolete Currency");
   */
  // eslint-disable-next-line no-unused-vars
  async updateActor(source, context = {}) {}

  /**
   * Migrate a single item's own fields. Mutate `source` in place.
   * Do NOT add or remove items here — use updateActor for roster changes.
   *
   * Only `source.system` and the `source.effects` roster are written back. Effects follow the same rules as an
   * actor's, see {@link MigrationBase#updateActor}.
   *
   * @param {object} source            Item plain object. Mutate in place.
   * @param {object|null} actorSource  Parent actor plain object (after updateActor ran),
   *                                   or null when migrating a world item with no parent.
   * @return {Promise<void>}
   *
   * @example <caption>A — Rename a field</caption>
   * if (source.type === "weapon" && source.system.dmg !== undefined && source.system.damage === undefined) {
   *   source.system.damage = source.system.dmg;
   *   // v14+: ForcedDeletion permanently removes the key from the DB.
   *   source.system.dmg = new foundry.data.operators.ForcedDeletion();
   * }
   *
   * @example <caption>B — Set a new field from actor context</caption>
   * if (source.type === "ability" && source.system.classTag === undefined && actorSource) {
   *   source.system.classTag = actorSource.system.details.class ?? "";
   * }
   *
   * @example <caption>C — Restructure nested data</caption>
   * if (source.type === "spell" && typeof source.system.range === "string") {
   *   source.system.range = { value: source.system.range, unit: "ft" };
   * }
   */
  // eslint-disable-next-line no-unused-vars
  async updateItem(source, actorSource = null) {}

  /**
   * Tell the GM what this migration could not convert, e.g. in a whispered chat message. Called once, after the runner
   * has gone through every document, and also when it stopped on an error: what it had already converted is not
   * migrated again, so its old values would be lost.
   * @return {Promise<void>}
   */
  async report() {}
}
