# AGENTS.md — ACKS II for Foundry VTT

## What This Is

A Foundry VTT **game system** (id: `acks`) implementing the Adventurer Conqueror King System II tabletop RPG.
Vanilla ES modules (`.mjs`), no TypeScript, no framework.

**Targets Foundry v14 and later only** (`system.json` → `compatibility.minimum: "14.359"`).
Use current v14 APIs directly: namespaced classes (`foundry.applications.*`, `foundry.documents.*`,
`foundry.data.fields.*`), ApplicationV2 / DialogV2, `renderChatMessageHTML`, `ForcedDeletion`.
No compatibility code for older Foundry versions, and avoid APIs Foundry has deprecated. A deprecation
shim for one of the system's own breaking data changes is allowed when it logs
`foundry.utils.logCompatibilityWarning` with `since`/`until` versions and is removed at `until`.

## Foundry Core Source (reference only)

`foundry/` (gitignored) contains directory junctions into a local Foundry v14 install:

```
foundry/client/      ← client-side JS (applications, documents, canvas, hooks)
foundry/common/      ← shared JS (data models, fields, document base classes, utils)
foundry/templates/   ← core Handlebars templates
foundry/public/      ← core CSS and assets
```

Read these to check how a Foundry class, hook or template actually behaves instead of guessing
from memory. Never edit them. They may be missing on other machines; recreate with
`New-Item -ItemType Junction -Path foundry\<dir> -Target <foundry>\resources\app\<dir>`.

## Architecture Overview

```
src/acks.mjs              ← entry point; init/setup/ready hooks, document classes, data models, sheet registration
src/system.json           ← system manifest
src/styles/               ← stylesheets, one per feature; loaded in the order listed in system.json `styles`
src/module/
  config.mjs              ← ACKS config object (CONFIG.ACKS), incl. conditions and combatStates
  status-effects.mjs      ← replaces CONFIG.statusEffects with the ACKS Conditions (init hook)
  fonts.mjs               ← registers the system fonts in CONFIG.fontDefinitions (init hook)
  constants.mjs           ← frozen enums (ACTOR_TYPE, ITEM_TYPE, ROLL_TYPE, ATTACK_TYPE, …)
  _types.mjs              ← JSDoc @typedef declarations only (no runtime code)
  settings.mjs            ← game settings
  helpers.mjs             ← Handlebars helpers
  preloadTemplates.mjs    ← template preloading
                            The root holds only these entry-level modules; every feature lives in a folder below.
  data/
    common/               ← BaseDataModel (_schemaVersion field, migrateData base)
    actor/                ← CharacterData, MonsterData + templates/ (shared schema pieces)
    item/                 ← WeaponData, SpellData, … + templates/, fields/ (custom fields)
  documents/              ← AcksActor, AcksItem, ACKSToken, ACKSChatMessage
  actor/                  ← actor sheets (ApplicationV2): base, character, monster
  item/                   ← item sheets (ApplicationV2): generic item, weapon
  apps/                   ← standalone ApplicationV2 apps (party overview, tweaks, stat generator, chat commands, …)
  dialog/                 ← one dialog per file, each a default-exported async function;
                            index.mjs re-exports them (imported as `* as ACKSDialog`)
  throw/                  ← throws (d20 against a target value): AcksAttackThrow, its builder, resolution,
                            chat message, and whether the target's AC is shown
  roll/                   ← rolls that are not throws: AcksDice (dispatches on ROLL_TYPE), ModifiedFormula
                            (formula + labelled modifiers), AcksDamageRoll, and encounter rolls (an Encounter
                            Entry's dice formula expanded through the entries it counts)
  money/                  ← how to pay an exact amount out of a set of coins, breaking one into change if needed
  combat/                 ← AcksCombat and AcksCombatHelper: ACKS combat / initiative rules
  chat/                   ← chat message buttons and handlers (apply damage)
  macros/                 ← hotbar macros (rollItem, createACKSMacro)
  effect/                 ← active effect utilities
  hooks/                  ← isolated hook handlers (hotbar-drop, render-actor-directory)
  util/                   ← generic helpers (acks-utility, html-util)
  migration/              ← schema migrations (see docs/MIGRATION.md)
src/templates/            ← Handlebars templates: actors/, items/, apps/, dialog/, chat/
src/lang/en.json          ← localisation strings (all keys under ACKS.)
src/ruledata/             ← static rule tables loaded at runtime (internal_tables.json)
src/assets/               ← images and icons
src/packs/                ← compiled LevelDB compendiums (gitignored except _source)
src/packs/_source/        ← editable JSON source for all compendium entries
scripts/                  ← Node build / pack / link scripts
e2e/                      ← Playwright tests, test server launcher, fixture world (see docs/e2e-testing.md)
docs/                     ← MIGRATION.md, RELEASE_PROCESS.md, dev-setup.md, dev-workflow.md, e2e-testing.md
```

Actor types: `character`, `monster`.
Item types: `item`, `weapon`, `armor`, `spell`, `ability` (proficiency), `language`, `money`, `bundle`.
Always refer to them via `ACTOR_TYPE` / `ITEM_TYPE` from `constants.mjs`, not string literals.

## Developer Workflows

### Build, lint, format

```bash
npm install
npm run build          # clean → rollup+terser (dist/acks.mjs) → postcss/autoprefixer (dist/styles/)
npm run lint           # eslint: src, e2e and scripts
npm run format:check   # prettier, whole repo
npm run format:fix
```

`dist/` is the release artifact. During development Foundry loads `src/` directly through a
symlink, so no build step is needed. CSS, `.hbs` and lang files hot-reload (`system.json` → `flags.hotReload`).

### Link `src/` into Foundry

```bash
npm run link           # prompts for the Foundry Data path, links Data/systems/acks → src/
```

### Compendium packs

JSON source in `src/packs/_source/<pack>/` is the source of truth; LevelDB in `src/packs/<pack>/` is compiled.

```bash
npm run packs:sourceToDatabase   # _source JSON → LevelDB (after hand-editing JSON)
npm run packs:databaseToSource   # LevelDB → _source JSON (after editing in the Foundry UI)
npm run packs:cleanupSource      # strip ownership / sourceId noise from _source
```

File names are slugified via `slugify()` in `scripts/common.mjs`.

### Tests

End-to-end tests run the system in a real Foundry server with Playwright. See `docs/e2e-testing.md`.
They need a local licensed Foundry install configured in `e2e/foundry.config.json`.

```bash
npm run test:e2e        # starts a throwaway Foundry server (.foundry-test/, world acks-e2e) and runs e2e/tests
npm run test:e2e -- e2e/tests/<name>.spec.mjs --reporter=line   # one spec, compact output
node scripts/e2e-parallel.mjs   # the full suite, split over 4 servers at once (~5 min instead of ~13)
npm run foundry:test    # start that server by hand (http://localhost:30001; join as Gamemaster, no password)
```

Verify behaviour changes in Foundry: add or extend a spec in `e2e/tests/` when practical. Otherwise
check by hand with `npm run foundry:test`.

## Code Conventions

- **Foundry globals** are declared per file with `/* global foundry, game, CONFIG */` (only those
  used) and never imported. Destructure namespaced classes at module top, e.g.
  `const { HandlebarsApplicationMixin } = foundry.applications.api;`.
- **Sheets and apps** use `HandlebarsApplicationMixin(ApplicationV2 / ActorSheetV2 / ItemSheetV2)`.
  Never use the AppV1 classes (`Application`, `FormApplication`, `foundry.appv1.*`).
- **Dialogs** use `foundry.applications.api.DialogV2`. Add a new dialog as its own file in
  `dialog/` and re-export it from `dialog/index.mjs`.
- **Data models** extend `BaseDataModel` (items extend `ItemBaseData`, Physical Items `PhysicalItemData`; never `TypeDataModel` directly) and build `defineSchema()`
  from `foundry.data.fields.*`. Shared schema pieces live in `data/*/templates/`.
- **Rolls**: roll types are centralised in `ROLL_TYPE`; general roll logic belongs in `roll/dice.mjs`.
  Attack throws are modelled by `AcksAttackThrow` (`throw/attack-throw.mjs`).
- **Styles**: plain CSS in `src/styles/`, one file per feature (sheet, app, chat, …), no preprocessor.
  Foundry imports every `styles` entry of `system.json` into the `system` cascade layer, in list order,
  so a new file must be added there (and the Foundry server restarted to pick it up). Nest rules
  with native CSS nesting under the component's root class (`.sheet.acks.actor-v2 { … }`,
  `.acks2.attack-throw-dialog { … }`). Native nesting does not join names: `&__name` is not
  `.root__name`, so write BEM classes out in full.
- **Localisation**: every user-facing string goes in `src/lang/en.json` under `ACKS.` and is read
  with `game.i18n.localize()` / `game.i18n.format()`. Several `CONFIG.ACKS` sub-objects are
  localised automatically in the `setup` hook.
- **System id** is `acks` everywhere: settings (`game.settings.get("acks", …)`), socket
  (`system.acks`), compendiums (`acks.acks-monsters`), paths (`systems/acks/…`).
- **JSDoc** public functions and classes; put shared typedefs in `_types.mjs`.
- **Do not modify** `package.json`, `package-lock.json`, or anything in `.github/` without filing
  an issue first (see `docs/dev-setup.md`).

## Where to Start for Common Tasks

| Task | Start here |
|------|-----------|
| Add an actor field | `src/module/data/actor/<type>-data.mjs` → `defineSchema()` |
| Add a score (typed number plus modifiers) | `scoreFields()` in `src/module/data/actor/templates/score.mjs`; see `docs/adr/0013-*` |
| Add an item type | `src/module/data/item/`, add to `ITEM_TYPE`, register in `acks.mjs` (`CONFIG.Item.dataModels`) |
| Add a Handlebars helper | `src/module/helpers.mjs` |
| Add a game setting | `src/module/settings.mjs` |
| Change roll behaviour | `src/module/roll/dice.mjs`, `ROLL_TYPE` in `constants.mjs` |
| Change attack throws | `src/module/throw/attack-throw.mjs`, `dialog/dialog-get-attack-throw-details.mjs` |
| Change Attack Routines | `AttackRoutinesData` in `src/module/data/actor/templates/attack-routines.mjs`; `ATTACK_ROUTINE_ITEM_TYPES` in `constants.mjs` lists what can be an attack |
| Add a dialog | new file in `src/module/dialog/`, export from `dialog/index.mjs` |
| Add a combat hook | `src/module/combat/combat-helper.mjs`, wire it in `acks.mjs` |
| Add a feature module | a folder in `src/module/` named for what it holds; the root takes only entry-level modules |
| Change styles | the feature's file in `src/styles/`; a new file goes into `styles` in `src/system.json` |
| Add a Condition or Combat State | `conditions` / `combatStates` in `src/module/config.mjs` (registered by `status-effects.mjs`); see `GLOSSARY.md`, `docs/adr/0001-*` |
| Add / change a compendium entry | JSON under `src/packs/_source/`, then `npm run packs:sourceToDatabase` |
| Rename / remove / restructure stored fields | add a migration: read `docs/MIGRATION.md` first |

## Data Model Migration

Stored actor and item data changes through one-time migrations gated by `_schemaVersion`. Read
`docs/MIGRATION.md` before adding one: it covers the steps, what the runner writes, deleting fields, and the
e2e proof a migration needs.

Data models import `CURRENT_SCHEMA_VERSION` / `isCurrentSchema` from `migration/schema-version.mjs`, never
from `migration.mjs`, which imports every migration and so creates a circular import.

## Agent skills

### Issue tracker

GitHub Issues on `AutarchLLC/foundryvtt-acks-core` via `gh` (always pass `--repo`; never target the `thehappyanarchist/foundryacks` parent). See `docs/agents/issue-tracker.md`.

### Triage labels

Default vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at the repo root (created lazily). See `docs/agents/domain.md`.
