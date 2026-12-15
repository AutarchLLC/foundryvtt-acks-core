# Modifiers come from Active Effects, not Actor Tweaks

A modifier to a creature's rolls or scores, such as a Saving Throw Modifier for one category (#321), is set only through Active Effects. It gets a stored field that effects can target, but no input in Actor Tweaks. Items, Conditions and spells already carry their bonuses and penalties as Active Effects. A Judge who wants a one-off modifier adds an effect to the actor. Each source then shows by name in a roll's breakdown and goes away when its source does. A number typed into Tweaks shows only as "Actor Tweaks" and stays until someone remembers to clear it.

Actor Tweaks keeps the switches that change how the sheet is shown, such as Spellcasting or Retainer. The modifier fields it still has (attack, damage, Armor Class and the all-saves Saving Throw Modifier) move to Active Effects in #329, which also migrates any stored values.

## Considered Options

- **A Tweaks input for every new modifier, as before.** This is consistent with the existing fields, but it adds more places that do the same job as Active Effects, each one making the later move bigger.
- **Move every Tweaks modifier in #321.** That gives one consistent rule at once, but it needs a migration of stored values and effect keys that has nothing to do with per-category saving throws.

## Consequences

- Until #329 lands, Actor Tweaks has an all-saves Saving Throw Modifier but no per-category ones.
- Active Effect change keys are now the interface for these modifiers. Renaming a field means migrating the effects that target it, including effects held on items.
- Each modifier field has a label, so the Active Effect form tells the keys apart.
