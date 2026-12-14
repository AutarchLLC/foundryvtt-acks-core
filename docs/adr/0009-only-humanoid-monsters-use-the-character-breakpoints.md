# Monsters that are only Humanoid use the character breakpoints

Characters reach Low Encumbrance at 1.4 times their Normal Load instead of the book's one and a half times (ADR 0004). A monster whose only Creature Type is Humanoid uses that character rule too: Unencumbered up to 1 × Normal Load, Low up to 1.4 ×, Medium up to 2 ×, High up to the Maximum Load of 4 ×, then Overburdened (#288). Such a monster is a person in all but who controls it, so it should move as a character does.

A Humanoid monster that has other Creature Types as well, a Humanoid Monstrosity for example, uses the book's rule: Low up to 1.5 × Normal Load, with the other levels the same. A character always uses the character rule, whatever its Creature Types. Creatures that are not Humanoid go from Unencumbered (up to 1 ×) straight to Medium (up to the Maximum Load of 2 ×).

Strength adjusts the Maximum Load as the book says. A Humanoid's changes by the Strength modifier × Normal Load / 5, rounded to the nearest stone, with halves rounded towards zero. With the usual 5-stone Normal Load that adds the Strength modifier in stone, which was the character rule before. Any other creature's changes by the Strength modifier × Normal Load / 10, unrounded.

## Considered Options

- **The book's 1.5 for every Humanoid monster, 1.4 for characters.** This follows the book, but a plain Humanoid monster would then move differently from a character carrying the same load.
- **1.4 for every Humanoid.** This is simpler, but it applies the character exception to Humanoids that are also something else, which the exception was never meant to cover.
- **A flat Strength modifier in stone for every Humanoid, as the character rule once read.** This matches the old character code exactly, but a cyclops with a Normal Load of 90 stone would gain only 3 stone from STR +3.

## Consequences

- One rule in `ActorBaseData` covers characters and monsters. Characters override only which factors they use.
- A Humanoid monster's breakpoints depend on its Creature Types. Adding a second type moves its Low Encumbrance breakpoint from 1.4 to 1.5 × Normal Load.
- A non-Humanoid's Maximum Load can fall between whole stones.
- A character whose Normal Load a house rule changes gets a STR adjustment that scales with that Normal Load. Characters with the usual 5 stone are unchanged.
