# Coding standards

What a review checks in this system's code. ESLint and Prettier check the rest (`npm run lint`,
`npm run format:check`). Rules for tests are in `docs/e2e-testing.md`, under "Writing tests".
Module paths are relative to `src/module/`.

- **Foundry globals** are declared per file with `/* global foundry, game, CONFIG */` (only those
  used) and never imported. Destructure namespaced classes at module top, e.g.
  `const { HandlebarsApplicationMixin } = foundry.applications.api;`.
- **Sheets and apps** use `HandlebarsApplicationMixin(ApplicationV2 / ActorSheetV2 / ItemSheetV2)`.
  Never use the AppV1 classes (`Application`, `FormApplication`, `foundry.appv1.*`).
- **Dialogs** use `foundry.applications.api.DialogV2`. Add a new dialog as its own file in
  `dialog/` and re-export it from `dialog/index.mjs`.
- **Data models** extend `BaseDataModel` (items extend `ItemBaseData`, Physical Items `PhysicalItemData`; never `TypeDataModel` directly) and build `defineSchema()`
  from `foundry.data.fields.*`. Shared schema pieces live in `data/*/templates/`.
- **Rolls**: every roll that posts to chat goes through `makeRoll()` (`roll/make-roll.mjs`), or its separate steps for
  several rolls posted together. Resolving posts nothing and reads no settings; `roll/roll-message.mjs` creates the
  messages. Exceptions: initiative (`combat/combat.mjs`), and the mortal wounds and tampering tables (#376). Success rules are centralised in `ROLL_TYPE` and `roll/roll-resolution.mjs`.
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
- **Actor and item types** are referred to via `ACTOR_TYPE` / `ITEM_TYPE` from `constants.mjs`, not string literals.
