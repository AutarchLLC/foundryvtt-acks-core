# Initiative keeps a manual modifier on the sheet

A creature's Initiative Modifier can be typed straight into an input on its sheet (`initiative.base`), next to the read-only total. Active Effects add to a separate field (`initiative.mod`), and the total (`initiative.value`) is derived from the DEX modifier, the typed value and the effects. The sheet input replaces the Initiative Bonus field in Actor Tweaks.

ADR 0010 sends one-off modifiers to Active Effects because a number typed into Actor Tweaks is out of sight: it shows only as "Actor Tweaks" and nobody remembers to clear it. A number on the sheet itself doesn't have that problem. It sits next to the total it changes, and the tooltip lists it as "Manual" with every Active Effect by name. A Judge setting a creature's standing modifier, such as a zombie that always acts last, types it where they read it instead of creating an effect.

This applies to initiative only. The modifiers that #329 moves out of Actor Tweaks (attack, damage, Armor Class, all-saves) follow ADR 0010 unless #329 decides to give them a manual input too.

## Considered Options

- **Active Effects only, as ADR 0010 says.** This gives one rule for every modifier, but a standing modifier for a creature needs an effect created by hand.
- **Active Effects target the typed field directly.** This needs one field fewer, but effects that already target `system.initiative.mod` would have to be rewritten. An effect can still target the base; the input shows the stored number either way.

## Consequences

- Initiative has the fields of ADR 0013: `base` is stored and edited on the sheet, `mod` is stored and targeted by effects, and `value` is derived and not stored.
- Migration moves the stored `initiative.mod` to `initiative.base`, resets `mod` to 0 and deletes the stored `initiative.value`. The deprecated monster packs are left as they are.
