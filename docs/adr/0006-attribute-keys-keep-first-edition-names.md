# Attribute keys keep their first-edition names

ACKS II renamed two Attributes: Wisdom became Will and Intelligence became Intellect (#297). The labels follow ACKS II, but the stored keys stay as they were: `system.scores.wis` holds Will and `system.scores.int` holds Intellect. The other keys (`str`, `dex`, `con`, `cha`) already matched.

Renaming `wis` to `wil` would make the data read like the rules, but it needs a migration and breaks things the migration cannot reach: users' macros, Active Effects on their own items that target `system.scores.wis.mod`, and modules that read `system.scores.int`, such as the Polyglot integration. Nobody sees a key on screen, so leaving it does not confuse players. The only cost is developers seeing `wis` under the label "Will".

## Consequences

- Code reads Will from `scores.wis` and Intellect from `scores.int`. Localisation keys follow the stored keys (`ACKS.scores.wis.*`, `ACKS.scores.int.*`).
- Do not rename these keys to match the labels without weighing the breakage above. If they ever do change, it needs a migration, a deprecation shim for reads and a Changelog entry naming the old and new paths.
