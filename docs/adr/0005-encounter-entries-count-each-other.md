# Encounter Entries store a formula and a reference, not the book's text

A monster's Dungeon Encounter and Wilderness Encounter are stored as four Encounter Entries: in a dungeon or the wilderness, away from the Lair or inside it. Each holds a Collective Noun, a Number Encountered formula, and optionally a reference to one of the other three entries. The books print these as text such as `Gang (2d4) / Lair (1 warband)`, where "1 warband" means one roll of the Wilderness entry "Warband (2d6 gangs)", and each gang is in turn one roll of "Gang (2d4)" (#299).

We chose the structured form over storing the text and parsing it. Parsing would have to match free-text Collective Nouns ("warband", "warbands", "gangs") against the other entries, in English only. The reference lets the system roll a whole encounter, following references across settings, without knowing what a Collective Noun means. The cost is that a stat block is no longer typed in as printed: a referenced count is picked from a list, and the sheet shows it as `1d10 × Warband` rather than "1d10 warbands".

## Consequences

- An entry exists only when its formula is filled in. An Encounter with neither entry is "None".
- References must never form a loop. The sheet does not offer a reference that would close one or that points at an absent entry, and a roll that meets one anyway stops with an error.
- A Number Encountered that mixes creatures and groups, such as "1 warband plus 1d4 ogres", cannot be stored; that goes in the monster's notes.
