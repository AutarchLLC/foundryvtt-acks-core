# Scores built from a typed number use `base`, `mod` and `value`

Armor Class, Initiative, Morale and Loyalty are each a number typed on the sheet plus modifiers. All four hold the same fields, on both actor types:

- `base` is typed by hand, and is the only part the sheet edits. A character's Armor Class has no typed number, so its base is not stored and only an Active Effect can change it.
- `mod` is the modifier that Active Effects change (ADR 0010).
- `value` is the derived total. It is never stored, so writing it changes nothing.

What a score adds besides these two, such as the DEX modifier or the Employer's CHA modifier, belongs to that score. `scoreFields()` builds the fields, and one breakdown and one sheet control serve every score that shows them.

A new score uses this shape when its total is a typed number plus modifiers. The total is called `value` because `ac.value` and `initiative.value` were already released, and the initiative roll formula reads `@initiative.value`.

These don't use it:

- **Saving throws and attack throws.** Their stored number is a target to roll against, and modifiers go on the d20.
- **Attributes.** Their `mod` is derived from the score, not added to it.
- **Base Healing Rate.** It is a dice formula with a multiplier and a flat bonus, and Proportional Healing can replace the typed one, which stays `manual`.
- **Surprise Others and Avoid Surprise.** They would suit the shape, but their paths are already released, so renaming them would break macros for no gain in play.
- **Hit Points, Experience and movement.** They are not a base plus modifiers.

## Considered Options

- **Keep `manual` for Initiative and `total` for Morale and Loyalty.** This needs no migration, but macro authors and Active Effects would have to remember a different name for each score. The names were not released yet, so this was the last cheap moment to change them.
- **Call the total `total` everywhere.** This reads better next to `base`, but it breaks the two released paths.

## Consequences

- Whether `mod` is stored still differs: Armor Class and Initiative store it, Morale and Loyalty don't.
- Loyalty's `value` is a getter instead of a schema field, because the Employer may be prepared after its Hireling.
- A creature with an empty Base Morale has no Morale, so its `value` is null.
