# Humanoid monsters use the character breakpoints

Characters reach Low Encumbrance at 1.4 times their Normal Load instead of the book's one and a half times (ADR 0004). Humanoid monsters now use that rule too: Unencumbered up to 1 × Normal Load, Low up to 1.4 ×, Medium up to 2 ×, High up to the Maximum Load of 4 ×, then Overburdened (#288). A character is a Humanoid that a player controls, so the two should not follow different rules.

Strength still adjusts every Humanoid's Maximum Load by the book formula: the Strength modifier times a fifth of the Normal Load, rounded to the nearest stone, with halves rounded towards zero. With the usual 5-stone Normal Load that is the character rule (the Strength modifier in stone). A Humanoid monster with a large Normal Load gets a fair share of its Strength from it.

## Considered Options

- **Book factor (1.5) for Humanoid monsters, 1.4 for characters.** This follows the book, but then characters and Humanoid monsters follow different rules.
- **Book factor (1.5) for everyone.** ADR 0004 rejected this, because it moves the character breakpoint to 7½ stone.
- **A flat Strength modifier in stone for every Humanoid, as the character rule once read.** This matches the old character code exactly, but a cyclops with a Normal Load of 90 stone would gain only 3 stone from STR +3.

## Consequences

- Encumbrance Levels are worked out two ways: one for Humanoids (characters included) and one for other creatures. `ActorBaseData` holds both.
- A Humanoid monster with a Normal Load of 90 stone reaches Medium Encumbrance above 126 stone, where the book gives 135.
- A character whose Normal Load a house rule changes now gets its STR adjustment scaled by its Normal Load, rounded to the nearest stone. Before this, it got a flat amount. Characters with the usual 5 stone are unchanged.
