# Data Migration Guide — ACKS II for Foundry VTT

This document explains how the ACKS data migration system works and how to add new migrations when the system data schema changes.

---

## Table of Contents

1. [Overview](#overview)
2. [Architecture](#architecture)
3. [How Migrations Run](#how-migrations-run)
   - [Entry Point](#entry-point)
   - [The `systemSchemaVersion` World Setting](#the-systemschemaversion-world-setting)
   - [Migration Phases and `requiresFlush`](#migration-phases-and-requiresflush)
   - [What Gets Migrated](#what-gets-migrated)
4. [The `_schemaVersion` Field](#the-_schemaversion-field)
5. [The `migrateData()` Safety Net](#the-migratedata-safety-net)
6. [Deleting DB Fields](#deleting-db-fields)
7. [Step-by-Step: Adding a New Migration](#step-by-step-adding-a-new-migration)
8. [Migration File Reference](#migration-file-reference)
9. [Development Tips](#development-tips)
10. [Compendium Source Files](#compendium-source-files)

---

## Overview

The migration system handles **one-time, permanent database writes** that update stored actor and item data to match the current data model schema. Migrations are needed whenever you:

- Rename a stored field (e.g., `saves.wand` → `saves.implements`)
- Change a field's type or structure (e.g., a number becoming an object)
- Remove a field permanently
- Add a derived or denormalised field that must be back-filled from existing data
- Add or remove embedded items from actors wholesale
- Change or remove embedded active effects on actors (e.g. status ids)

Migrations run automatically on the `ready` hook, **GM-only**, once per schema version bump. Players are unaffected — they simply see a UI notification while the GM's browser runs the migration in the background.

---

## Architecture

```
src/module/migration/
  migration.mjs               ← Public API: runMigrations(); re-exports CURRENT_SCHEMA_VERSION, isCurrentSchema()
  schema-version.mjs          ← CURRENT_SCHEMA_VERSION, isCurrentSchema() (no imports, safe for data models)
  migration-util.mjs          ← MigrationUtil: cross-version helpers (e.g., markPropertyForDeletion)
  runner/
    migration-base.mjs        ← MigrationBase: base class for all migrations
    migration-list.mjs        ← Reads barrel file, sorts by static version
    migration-runner.mjs      ← Orchestrates all migration phases
  migrations/
    index.mjs                 ← Barrel file — re-exports every migration class
    m1-ii-saving-throws.mjs   ← Migration version 1
    m2-item-weight.mjs        ← Migration version 2
    …
```

### Key files

| File | Responsibility |
|------|---------------|
| `migration.mjs` | Entry point; called from `acks.mjs` `ready` hook; re-exports `CURRENT_SCHEMA_VERSION` and `isCurrentSchema()` |
| `schema-version.mjs` | Holds `CURRENT_SCHEMA_VERSION` and `isCurrentSchema()`. Has no imports, so data models can import it without joining the migration ↔ data model import cycle |
| `migration-util.mjs` | `MigrationUtil.markPropertyForDeletion()` — marks a stored field for deletion |
| `migration-base.mjs` | `MigrationBase` — base class; override `updateActor()` and/or `updateItem()`, and optionally `prepare()` and `report()` |
| `migration-list.mjs` | `MigrationList.fromVersionTo(from, to)` — filters and instantiates pending migrations |
| `migration-runner.mjs` | `MigrationRunner` — runs phases; handles world actors, items, token deltas, compendiums |
| `migrations/index.mjs` | Barrel file; add one export per migration class here |

---

## How Migrations Run

### Entry Point

`runMigrations()` in `migration.mjs` is called from the `ready` hook in `acks.mjs`:

```js
// src/acks.mjs
Hooks.once("ready", async () => {
  await runMigrations();
  // … rest of ready logic
});
```

Only the GM executes migrations — the function returns immediately for non-GM users.

### The `systemSchemaVersion` World Setting

The world setting `acks.systemSchemaVersion` (registered in `settings.mjs`) stores the last completed migration version as a plain integer. On first install it defaults to `0`.

```
worldSchemaVersion = game.settings.get("acks", "systemSchemaVersion")  // e.g. 0
CURRENT_SCHEMA_VERSION = 2 (defined in schema-version.mjs)

If worldSchemaVersion < CURRENT_SCHEMA_VERSION  →  migration runs
After successful migration  →  worldSchemaVersion is updated to CURRENT_SCHEMA_VERSION
```

`MigrationList.fromVersionTo(from, to)` selects only migration classes with `static version > from && version <= to`, so each migration runs exactly once across the life of a world.

### Migration Phases and `requiresFlush`

To support migrations that depend on previously committed DB state (e.g., a later migration that reads an item created by an earlier one), the runner splits the migration list into **phases** at every `requiresFlush` boundary:

```js
// In your migration class:
requiresFlush = true; // Flush DB after this migration before continuing
```

Each phase is a complete pass over all documents. Phases run in order. Within a phase, migrations run in ascending `static version` order.

**Example:** if migrations 1, 2, and 3 exist and migration 2 has `requiresFlush = true`:
- Phase 1: run migrations 1 and 2 over all documents, commit to DB
- Phase 2: run migration 3 over all documents, commit to DB

Most migrations do not need `requiresFlush`.

Every phase writes `system` through the current schema, which drops keys the schema no longer has. A migration that
compares several documents, or needs the old form of a field `migrateData()` converts (see `m20-loyalty-base.mjs`), reads
their stored data in `prepare()`, which the runner calls on every pending migration
before the first phase.

### What Gets Migrated

For each phase, the runner processes these targets in order:

1. **World Actors** — including all their embedded items.
2. **World Items** — standalone items in the Items sidebar.
3. **Unlinked Token Deltas** — `ActorDelta` data for unlinked tokens in every scene. A delta stores no actor type, so the runner gives its source the synthetic actor's `type`, and the token's `name` if the delta has none (neither is written back). Linked tokens are skipped because they derive their data from the world actor. A delta that only adds or overrides effects, its own or its items' (no `system` overrides behind the current schema), is migrated for them alone: migrations see the synthetic actor's `system` for context, but only effect changes are written.
4. **World-owned Compendium Packs** — packs whose `packageType === "world"`. System and module packs are **read-only** at runtime and are not touched here; they rely on `migrateData()` instead.

For actors, the runner:
1. Calls `migration.updateActor(actorSource, context)` — you can mutate actor fields, set flags, and the `items` and `effects` arrays.
2. Calls `migration.updateItem(itemSource, actorSource)` for every embedded item.
3. Diffs the `items` and `effects` arrays, and each item's own `effects`, before/after by `_id` to determine creates, updates, and deletes. Only effects whose data changed are updated. For a token delta, `effects` holds the synthetic actor's full list (base actor plus delta), so changes land in the delta.
4. Stamps `system._schemaVersion` on the actor and its items with the highest version in the phase (`CURRENT_SCHEMA_VERSION` after the last phase).

For standalone world items, the runner calls `migration.updateItem(itemSource, null)` only, and diffs the item's `effects` the same way.

Each document only gets the migrations newer than its own `_schemaVersion`, and so does each embedded item.

### Stored data, not loaded documents

Migrations receive each document's **stored** data, read straight from the server with
`MigrationUtil.fetchStoredSources()`, embedded items and effects included. They never see a loaded document's
`toObject()`: by the time the `ready` hook fires, `migrateData()` has already converted the legacy fields in memory,
and schema cleaning has dropped every key the schema does not know. A loaded document holds neither the legacy data
a migration reads nor the keys it deletes.

The runner writes the result as a whole: the update replaces `system` with a `ForcedReplacement`, minus the keys
marked for deletion, and is sent with `diff: false`. Foundry's usual update diff compares against the loaded document,
which already looks migrated, and would drop exactly the values the migration set. A plain `ForcedDeletion` of a key
outside the schema would not survive client-side cleaning either.

So, for items, **only `system` and the `effects` roster are written**; for actors, **only `system`, flags and the `items` and `effects`
rosters**. Effects are written as whole objects with the usual diff, since no `migrateData()` converts them in memory.
An actor's flags are written as the change from its stored flags, merged into them: a migration can set or change a
flag, but removing one is not written.

> ACKS 14.1.0 shipped a runner that migrated loaded documents. It wrote nothing but `_schemaVersion`, so every
> migrated field fell back to its schema default on the next load. Migration 7 re-runs migrations 1–5 to repair those
> worlds. The `migration-runner` e2e spec guards against this: it seeds raw legacy data, migrates, reloads, and checks
> both the stored data and the loaded documents.

---

## The `_schemaVersion` Field

Every actor and item data model inherits `_schemaVersion` from `BaseDataModel`:

```js
// src/module/data/common/base-data-model.mjs
static defineSchema() {
  return {
    _schemaVersion: new NumberField({ required: true, initial: 0, integer: true, min: 0 }),
  };
}
```

This field is **internal** — never display or edit it in sheets. It tracks the migration state per-document:

- `0` — never migrated (legacy documents, and anything stored without the field).
- `N` — migrated up to version N.
- `=== CURRENT_SCHEMA_VERSION` — fully up-to-date, skip by both the runner and `migrateData()`.

The runner stamps `system._schemaVersion` at the end of every actor/item migration (see [What Gets Migrated](#what-gets-migrated)). `isCurrentSchema(source)` in `schema-version.mjs` is a guard used to skip already-migrated documents:

```js
export function isCurrentSchema(source) {
  return (source?._schemaVersion ?? 0) >= CURRENT_SCHEMA_VERSION;
}
```

### New documents

`BaseDataModel._preCreate()` stamps `CURRENT_SCHEMA_VERSION` on documents created from scratch (`Actor.create({ name, type })`, the sidebar's Create dialog, `createEmbeddedDocuments()`), including items passed inline in a new actor's `items` array. Without it they would be stored at `0` and `migrateData()` would re-run every migration on them at every load.

Only creation data **without** a `_schemaVersion` is stamped. Compendium imports, duplicates and JSON imports are built with `toObject()`, which always includes the field, so a document created from old data keeps its old version and `migrateData()` keeps migrating it on load.

> **Do not** change the field's `initial` to `CURRENT_SCHEMA_VERSION`. Foundry fills a missing field with `initial` whenever it loads a document, so legacy world documents without the field would read as current and the runner would skip them.

---

## The `migrateData()` Safety Net

System-bundled compendium packs (e.g., `acks.acks-monsters`) are read-only at runtime. The migration runner cannot write to them. However, when Foundry loads a document from a read-only compendium it calls the static `migrateData(source)` method on the data model — this is Foundry's built-in in-memory migration hook.

`BaseDataModel.migrateData()` is the right place to put **in-memory equivalents** of your migration logic for read-only documents. Any migration that renames a field should also be reflected here so that compendium items work correctly even without a DB write.

Delegate the actual transformation logic to a shared template helper so both paths use identical code:

```js
// src/module/data/actor/templates/saving-throws.mjs
static migrateWandToImplements(source) {
  if (source.saves?.wand !== undefined && source.saves?.implements === undefined) {
    source.saves.implements = source.saves.wand;
  }
}
```

```js
// In your Migration class (updateActor):
SavingThrowsTemplate.migrateWandToImplements(source.system);

// In the data model (migrateData):
static migrateData(source) {
  if (isCurrentSchema(source)) return super.migrateData(source);
  SavingThrowsTemplate.migrateWandToImplements(source);
  return super.migrateData(source);
}
```

> **Pattern:** Put the transformation logic in a static method on the relevant template class (e.g. `SavingThrowsTemplate`, `ItemPhysicalTemplate`). Call it from both the migration `updateActor`/`updateItem` **and** the data model's `migrateData()`.

> **Keep `migrateData()` transforms idempotent and safe on partial data.** Foundry also runs `migrateData()` on the partial `system` diff of every update, which never contains `_schemaVersion`, so the `isCurrentSchema()` guard does not skip it there. Only act when the old shape is actually present (e.g. `typeof damage === "string"`), never unconditionally.

---

## Deleting DB Fields

Foundry v14 deletes a stored key through `foundry.data.operators.ForcedDeletion`.

**Always use `MigrationUtil.markPropertyForDeletion()`**, which sets the key to a `ForcedDeletion`:

```js
import MigrationUtil from "../migration-util.mjs";

// Deletes source.system.saves.wand from the DB.
MigrationUtil.markPropertyForDeletion(source.system, "saves.wand");

// Supports dot-notation for nested keys:
MigrationUtil.markPropertyForDeletion(source.system, "movement.old");
```

The key must actually exist on the object or the call is a no-op. Always copy the value to its new name **before** marking the old key for deletion.

> Call `MigrationUtil.markPropertyForDeletion()` rather than assigning `ForcedDeletion` yourself. The runner strips the marked keys before it writes `system` (see [Stored data, not loaded documents](#stored-data-not-loaded-documents)).

---

## Step-by-Step: Adding a New Migration

### 1. Create the migration file

Create `src/module/migration/migrations/mN-description.mjs` where `N` is the next integer:

```js
import MigrationBase from "../runner/migration-base.mjs";
import MigrationUtil from "../migration-util.mjs";
// Import relevant template helpers as needed

export class MigrationNDescription extends MigrationBase {
  static version = N; // Must be unique and greater than all previous versions

  // Override only the method(s) you need.

  /** @param {object} source - Actor plain object. Mutate in place. */
  async updateActor(source) {
    // Rename a field:
    if (source.system.oldField !== undefined && source.system.newField === undefined) {
      source.system.newField = source.system.oldField;
      MigrationUtil.markPropertyForDeletion(source.system, "oldField");
    }
  }

  /**
   * @param {object} source       - Item plain object. Mutate in place.
   * @param {object|null} actorSource - Parent actor (null for world items).
   */
  async updateItem(source, actorSource = null) {
    if (source.type === "weapon" && source.system.someField !== undefined) {
      // transform source.system.someField
    }
  }
}
```

**Rules for `updateActor`:**
- Mutate `source.system.*` to change actor fields.
- Set or change a flag with `foundry.utils.setProperty(source, "flags.acks.<name>", value)` (see `m9-new-actor-flag.mjs`).
  Removing a flag is not written.
- To **add** an embedded item: push to `source.items` **without** an `_id`.
- To **remove** an embedded item: filter `source.items` by `_id`.
- Do NOT copy an existing item with its `_id` to "duplicate" it — the runner treats existing `_id`s as updates to the original.
- Embedded active effects follow the same rules through `source.effects`: edit an entry in place, push one without an `_id` to create it, filter one out to delete it.

- Changes outside `system`, `flags`, `items` and `effects` are not written.

**Rules for `updateItem`:**
- Mutate `source.system.*` item fields and the `source.effects` array only. Nothing else is written. Effects follow the
  rules for `updateActor`.
- Do NOT add or remove items here — that belongs in `updateActor`.
- `actorSource` is `null` when migrating a standalone world item.

**Common patterns:**

```js
// A — Rename a field
if (source.system.oldName !== undefined && source.system.newName === undefined) {
  source.system.newName = source.system.oldName;
  MigrationUtil.markPropertyForDeletion(source.system, "oldName");
}

// B — Restructure a flat value into an object
if (typeof source.system.movement === "number") {
  const old = source.system.movement;
  source.system.movement = { exploration: old, combat: old * 3 };
}

// C — Type coercion
if (typeof source.system.details?.xp === "string") {
  source.system.details.xp = Number(source.system.details.xp) || 0;
}

// D — Add a new embedded item
if (!source.items.some((i) => i.type === "language" && i.name === "Common")) {
  source.items.push({ type: "language", name: "Common", system: {} }); // no _id!
}

// E — Remove an embedded item
source.items = source.items.filter((i) => i.type !== "money" || i.name !== "Obsolete Currency");

// F — Set a field from actor context (only possible in updateItem)
if (source.type === "ability" && source.system.classTag === undefined && actorSource) {
  source.system.classTag = actorSource.system.details.class ?? "";
}
```

### 2. Export from the barrel file

Add your new class to `src/module/migration/migrations/index.mjs`:

```js
export { Migration1IISavingThrows } from "./m1-ii-saving-throws.mjs";
export { Migration2ItemWeightToStone } from "./m2-item-weight.mjs";
export { MigrationNDescription } from "./mN-description.mjs"; // ← add this line
```

### 3. Bump `CURRENT_SCHEMA_VERSION`

In `src/module/migration/schema-version.mjs`, update the constant to the new version number:

```js
export const CURRENT_SCHEMA_VERSION = N; // bump to highest migration version when you add migrations
```

### 4. Update `defineSchema()` in the affected data model

Update the relevant data model(s) in `src/module/data/actor/` or `src/module/data/item/` to reflect the new schema (add the new field, remove the old one, change the type, etc.).

### 5. Add an in-memory equivalent to `migrateData()`

For the data model that owns the changed field, add or update `static migrateData(source)` to apply the same transformation in memory. This covers documents read from read-only compendium packs that cannot be written to by the runner.

```js
// Example: in CharacterData (or the relevant model)
static migrateData(source) {
  if (isCurrentSchema(source)) return super.migrateData(source);

  // Apply the same transformations as your migration's updateActor/updateItem,
  // but operating directly on source (not source.system — migrateData receives system data).
  SomeTemplate.migrateSomething(source);

  return super.migrateData(source);
}
```

Import `isCurrentSchema` at the top of the file:
```js
import { isCurrentSchema } from "../../migration/schema-version.mjs";
```

> **Never import `migration.mjs` from data models or the runner.** It imports every migration class, and migrations import data models, so doing so creates a circular import. Use `schema-version.mjs`, which has no imports.

### 6. Update compendium source JSON

Hand-edit the relevant JSON files under `src/packs/_source/` to reflect the new schema, then rebuild the LevelDB databases:

```bash
npm run packs:sourceToDatabase
```

### Checklist

- [ ] `mN-description.mjs` created with `static version = N`
- [ ] Class exported from `migrations/index.mjs`
- [ ] `CURRENT_SCHEMA_VERSION` bumped to `N` in `schema-version.mjs`
- [ ] `defineSchema()` updated in the affected data model(s)
- [ ] `migrateData()` updated with in-memory equivalent
- [ ] Compendium `_source` JSON updated + `npm run packs:sourceToDatabase`
- [ ] Dev-only `resetSchemaVersions()` call is **not** present in `migration.mjs`

---

## Migration File Reference

### `MigrationBase`

```
src/module/migration/runner/migration-base.mjs
```

| Member | Type | Description |
|--------|------|-------------|
| `static version` | `number` | Unique version number. Must be a positive integer greater than all previous migrations. |
| `version` | `number` | Instance copy of `static version`. |
| `requiresFlush` | `boolean` | Default `false`. Set to `true` if subsequent migrations depend on this migration's DB writes being committed first. |
| `async prepare()` | method | Override to read data across documents (see `m18-employer-link.mjs`). Called once, before any pending migration writes anything. |
| `async updateActor(source, context)` | method | Override to migrate actor data. Receives raw actor plain object. `context.isWorldActor` is false for compendium actors and token deltas; `context.token` is the unlinked token whose delta this is. |
| `async updateItem(source, actorSource)` | method | Override to migrate item data. `actorSource` is the parent actor or `null`. |
| `async report()` | method | Override to tell the GM what could not be converted (see `m17-wage-as-number.mjs`). Called once after all documents, even if the runner stopped on an error. |

### `MigrationUtil`

```
src/module/migration/migration-util.mjs
```

| Method | Description |
|--------|-------------|
| `static markPropertyForDeletion(obj, key)` | Marks a property for DB deletion with a `ForcedDeletion`. Supports dot-notation keys. No-op if the property does not exist. |
| `static withoutDeletions(data)` | Deep copy of `data` without the keys marked for deletion. The runner uses it to build the `system` it writes. |
| `static retargetEffects(effects, oldKey, newKey, { phase })` | Points the changes of stored effects at another key, for a field that has moved. With `phase`, only the changes of that phase or stored without one. |
| `static async fetchStoredSources(documentName, pack)` | Stored data of every document in a world collection (or compendium pack), read from the server, by id. |

### `MigrationList`

```
src/module/migration/runner/migration-list.mjs
```

| Method | Description |
|--------|-------------|
| `static get all()` | All migration classes in ascending version order. |
| `static fromVersionTo(from, to)` | Returns instantiated migration objects for all versions `> from` and `<= to`. |

### `MigrationRunner`

```
src/module/migration/runner/migration-runner.mjs
```

| Method | Description |
|--------|-------------|
| `needsMigration(current, latest)` | Returns `true` if `current < latest`. |
| `async runMigration()` | Runs all phases across world actors, world items, scene tokens, and world compendiums, then each migration's `report()`. Calls each migration's `prepare()` first. |
| `static async resetSchemaVersions(resetVersion = 0)` | **Dev only.** Resets all `_schemaVersion` fields and the world setting to the given version. Never call in production. |

---

## Development Tips

### Re-running migrations during development

To test your migration from scratch without starting a new world, temporarily uncomment this line in `migration.mjs`:

```js
await MigrationRunner.resetSchemaVersions(); // FIXME: reset for testing; remove before releasing
```

This resets `_schemaVersion` on all actors, items, token deltas, and the `systemSchemaVersion` world setting to `0`, causing all pending migrations to re-run on the next page reload.

**Always remove this line before committing or releasing.**

### Testing a migration end to end

Unit-style checks of `updateActor()` / `updateItem()` on plain objects do not prove that anything reaches the
database. `e2e/tests/migration-runner.spec.mjs` shows the full check: write raw legacy documents straight through the
socket (`SocketInterface.dispatch("modifyDocument", …)`, which skips client-side cleaning and migration), set the
`systemSchemaVersion` setting back, reload so the migration runs, reload again, then assert on both the stored data
(a raw socket `get`) and the loaded documents.

### Console logging

The runner logs progress to the browser console:
```
ACKS | Starting migration from schema v1 to v2…
ACKS | Migrating 3 world actor(s)…
ACKS | Migrating 5 world item(s)…
ACKS | Migration to schema v2 complete.
```

Check the browser console (`F12`) for the full trace and any errors.

### Guard conditions in migration methods

Always write idempotent, defensive migration code. Check that the old value is present **and** the new value is absent before transforming. This prevents double-applying a migration if `resetSchemaVersions()` is used:

```js
// Good — idempotent
if (source.system.oldField !== undefined && source.system.newField === undefined) {
  source.system.newField = source.system.oldField;
  MigrationUtil.markPropertyForDeletion(source.system, "oldField");
}

// Bad — would overwrite already-migrated data
source.system.newField = source.system.oldField;
```

### Shared transformation logic

When a transformation must appear in both a migration `updateActor`/`updateItem` **and** a data model's `migrateData()`, extract it into a static method on the relevant template class (e.g., `SavingThrowsTemplate`, `ItemPhysicalTemplate`) so both callers use identical logic:

```
src/module/data/actor/templates/saving-throws.mjs   ← static migrateWandToImplements(source)
src/module/data/item/templates/item-physical-template.mjs  ← static migrateWeightToWeight6(source)
```

---

## Compendium Source Files

System compendium packs are read-only at runtime. After writing a migration you must also update the source JSON so that freshly compiled databases are already at the current schema:

1. **Hand-edit** the relevant JSON files under `src/packs/_source/<pack-name>/`.
2. Set `"_schemaVersion": N` (the new `CURRENT_SCHEMA_VERSION`) in every affected document's `system` object.
3. Apply the same field transformations that the migration performs.
4. Rebuild the LevelDB databases:

```bash
npm run packs:sourceToDatabase
```

For large packs, run `npm run packs:databaseToSource` first to dump the current state to JSON, edit, then repack. Use `npm run packs:cleanupSource` to strip ownership and sourceId noise before committing.

