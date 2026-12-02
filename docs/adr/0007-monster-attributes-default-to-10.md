# Monster Attributes default to 10

ACKS II says a monster's Attributes are almost always 9, and that a monstrous score below 9 or above 12 gives a modifier. Monsters gained Attributes in #302, and a new monster's six Attributes start at 10, not 9.

The book's Strength table for monsters cross-references STR with the average damage of each natural attack, and its neutral row is 10–11: at STR 9, an attack averaging 13–24 damage gets −1 to hit and damage, and one averaging 25 or more gets −2. Every monster's stat block is written assuming modifiers of 0. Monsters already in worlds and compendiums get the default on load, with no migration, so a default of 9 would silently weaken every hard-hitting monster. 10 gives a modifier of 0 in every table, the same as the character default. We treat the book's 9 as a slip.

## Consequences

- Do not change the default to 9 to match the book's wording. Saved monsters keep whatever value they were saved with, so changing the default later needs a migration.
- Monster Attribute modifiers add to rolls the same way a character's do, on top of the stat-block numbers, except that STR's attack and damage modifier for melee and thrown attacks comes from the monster table above (the average damage of the attack being made, rounded to the nearest whole number with halves rounded up, scores clamped to the 3 and 18 rows). That table's 3–6 column equals the character table, so every weapon a monster uses goes through it; weapons carry no "natural attack" flag.
