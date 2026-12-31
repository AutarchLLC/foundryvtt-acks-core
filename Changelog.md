# Changelog

This is the change history for the FoundryVTT ACKS II core system module (search for *acks* in the Foundry installer).

## Unreleased

### Rolls
- **Morale and Loyalty** cards list each modifier by its source, as saving throws do.
- Reaction and Loyalty cards show the real total. A total below 2 still counts as 2 in the table.
- A Hit Dice roll below 1 shows what was rolled, with a note that the minimum is 1.
- **Surprise** posts a card for each combatant, with its die and each modifier by name. Cards of hidden combatants, on
  either side, go to the GM only, and don't appear in players' chat at all. The other cards follow the GM's message mode.
- Players no longer see "privately rolled some dice" in chat when a hidden combatant rolls initiative.
- The roll dialog offers Foundry's current message modes, and can't be confirmed with an invalid situational modifier.
- Every roll attaches its dice to its chat message, so Foundry and modules such as Dice So Nice recognize it as a roll.
- A blind roll never asks a player who enters dice by hand for its result.
- New names: "Morale Roll", "Reaction Roll", "Loyalty Roll", and "Climb Throw" instead of "Climb test".

> ⚠️ **Breaking change for macros and modules:**
> - `actor.rollSave()` is now `actor.makeSavingThrow()`, and `actor.rollAdventuring()` is `actor.makeAdventuringThrow()`.
>   The `AcksDice` class is gone.
> - The `event` option of roll methods is gone. Pass `skipDialog: true` to roll without the dialog. New options:
>   `modifiers` (a list of `{ label, value }`), `targetValue` (Throws only), `messageMode`, and `createMessage: false` to
>   roll without posting.
> - Roll methods return an outcome, `{ roll, total, targetValue, isSuccess, message }`, instead of a `Roll`, or `null` when
>   nothing was rolled. Reaction and Loyalty add `tableResult`. `rollEncounter()` and `rollEncounterEntry()` return an
>   outcome instead of the chat message.
> - The outcome of `actor.makeAttackThrow()` has the attack roll in `roll` instead of `attackRoll`, what was rolled in
>   `description` instead of `result`, and no longer has `targetLabels`. Its `total` and `targetValue` have moved out of
>   `resolution`.

### Attack Routines for monsters
- A monster can have **Attack Routines**, listed above its items: sets of attacks it makes together in one round, such as
  "3 attacks (2 × Claw, 1 × Bite)". Click **Use** to start one and make its attacks one by one; the dots show how many
  are left, and an attack with none left is blocked. Click a dot to correct the count.
- A routine can use the monster's weapons, abilities and spells, and "any weapon": it then asks which one to use.
- The routine in use is cleared when a new round starts and when combat ends. Attacks made from the item list are never
  counted, so a monster without routines attacks as before.
- Weapons have a new category, **Natural Weapon**, for claws, bites and the like. "Any weapon" leaves them out, so set it
  on your monsters' natural attacks.
- The colored markers and attack counters on a monster's weapons are gone. When your world is updated, weapons that
  share a color become a routine if they add up to more than one attack; a white or uncolored weapon becomes one if it
  has more than one attack. Monsters imported later from the system's own compendium get no routines.

> ⚠️ **Breaking change for macros and modules:** `system.counter` and `system.pattern` on weapons and `system.pattern` on
> abilities are gone. A monster's routines are in `system.attackRoutines`.

### Encumbrance by Normal Load
- Every creature has a **Normal Load**, shown on the Primary Characteristics tab: the most it carries at full speed.
  A monster's is edited there; a character's is always 5 stone, and a house rule can change it with an Active Effect
  on `system.encumbrance.normalLoad6`.
- A character's **Encumbrance Level** (Unencumbered, Low, Medium, High Encumbrance, Overburdened) now follows from its
  Normal Load: 5, 7, 10 and 20 stone plus the STR modifier for the usual 5 stone. The sheet header shows the level as
  a tooltip and marks an Overburdened character.
- Actor Tweaks' movement bonus now changes full speed before the level's share is taken, rounded down to whole feet:
  a character with +30' carrying 8 stone moves 75', not 90'.
- Actor Tweaks no longer has a forced maximum encumbrance. Any forced value is removed when your world is updated; use
  an Active Effect on Normal Load instead.

> ⚠️ **Breaking change for macros and modules:** `system.encumbrance.forcemax` is gone and `system.encumbrance.max`
> is no longer stored. `system.encumbrance.level` holds the Encumbrance Level as a number from 0 (Unencumbered) to
> 4 (Overburdened).

### Structured Hit Dice and Temporary Hit Points
- Every creature's **Hit Dice** are now a count, a Hit Die and a modifier, each edited in its own input in the sheet
  header, instead of one dice formula. The count can be a fraction such as `1/2` or `1/4`; the Hit Die can have any
  number of sides (d8 by default). The header shows them as the book does: "HD 2+2", "HD 1/2", "HD 3 (d12)".
- Rolling Hit Dice follows the ACKS II rules for characters and monsters alike: each Hit Die adds the CON modifier and
  counts as at least 1, a fractional count rolls one Hit Die and divides the result (rounded up), the modifier is added
  once, and the total is at least 1. A character no longer adds CON × level. A monster with average CON rolls exactly
  its stat block.
- New **Temporary Hit Points** next to Hit Points. Damage takes them first, from the sheet and from the attack card's
  apply damage button alike; healing never restores them.
- Damage can take Hit Points below −99: there is no lower limit.
- Each creature's old Hit Dice formula is converted when your world is updated: "2d8+2" becomes HD 2+2, "1d4" HD 1 on
  a d4. A formula that can't be read becomes HD 1 on a d8. The system's monster compendium now gives Kobolds, Giant
  Centipedes, Giant Rats and Sapient Rats HD 1/2.

> ⚠️ **Breaking change for macros and modules:** `system.hp.hd` is gone. Read `system.hitDice.count`,
> `system.hitDice.divisor`, `system.hitDice.die` and `system.hitDice.modifier` instead. HD 1/2 is stored as count 1,
> divisor 2; `system.hitDice.countText` gives the count as the book writes it, "3" or "1/2".
> `system.hp.temp` holds Temporary Hit Points.

### Adding Money and Item Bundles
- Dropping Money on a character or monster adds all the coins the dropped item carries, or one coin if it has none.
  They go to the entry with the same name and value; only without one is a new entry made. Before, dropping 500 Gold
  could create a second Gold entry with 501 coins, and dropping another character's Gold added a single coin.
- The item you drop keeps its coins, and its Banked coins are not copied. Dropping Money on its own character's sheet
  changes nothing.
- An Item Bundle with an entry whose item was deleted now adds everything else, and a warning names what is missing.
- The Money header on the Inventory tab shows the value of the Carried coins, with their weight, and the total with the
  Banked coins.
- Gold rolled in the Scores Generator goes to the character's Gold entry. Without one, a warning says how much to add.

> ⚠️ **Breaking change for macros and modules:** `actor.manageMoney()` is gone. Use
> `actor.addMoney(moneyItem, quantity)` to add coins and `actor.addBundle(bundleItem)` to add a Bundle's contents;
> `actor.findMoney(name, coppervalue)` finds an entry. `actor.getTotalMoneyGC()` is now
> `actor.getCarriedMoneyValue()`, and `actor.getTotalMoneyValue()` includes Banked coins. On Money items
> `system.unitweight` is gone and `system.totalvalue` is calculated, not stored.

### Hireling wages as numbers
- A hireling's **Wage** is now a number of gold pieces per month, zero or more, fractions allowed. A wage such as
  "10 gp" no longer turns the employer's total wages into `NaN`, and fractional wages are paid to the copper piece.
- Each stored wage is converted when your world is updated: "10", "1,000" and "10 gp" become that number. A wage that
  can't be read, such as "5 sp" or "2d6", becomes 0, and a chat message to the GM lists those actors with their old
  wage.

- **Pay Wages** takes exactly the wages or nothing. It used to spend the smallest coins first and could take less than
  it announced. Now the largest coins go first, and when the exact amount can't be made up it asks whether to break a
  coin into smaller ones. Change is given only in coins the character already has an entry for; without any that fit,
  nothing is paid.

> ⚠️ **Breaking change for macros and modules:** `system.retainer.wage` is a number, not text.

### Followers
- **Follower** is a new hireling category, next to Henchman, Mercenary and Specialist. Followers have their own list on
  the Hirelings tab, and their wages count in the total. Existing hirelings keep their category.

### Monsters as hirelings
- Monsters can be hired: drop one on a character's sheet. Hiring turns on the monster's Hireling setting and links its
  token, after asking. A hired monster works like any other hireling, in any category, and starts as a Henchman. Only
  characters can be employers.
- A monster with the Hireling setting on shows its employer and category in its sheet header.
- The Hirelings lists show a dash where a hireling has no value, such as a monster's class and level, and the morale
  its roll adds, with the CHA modifier for monsters.

### Henchmen limit
- The Henchmen heading on the Hirelings tab shows how many henchmen the character has and its limit of 4 + CHA modifier,
  such as "Henchmen (5 / 4)", and is highlighted when there are more than the limit. A henchman entry counts by its
  quantity; followers, mercenaries and specialists don't count.
- Hiring a henchman over the limit still works, but shows a warning.
- The Modifiers window now counts Active Effects on attributes, as the rest of the sheet does.

### Morale and Loyalty totals
- **Morale now has a base, a modifier and a total, and Morale and Loyalty totals are no longer limited.** The sheet shows
  the Base Morale next to the total, whose tooltip lists what makes it up: the base, Active Effects and a monster's own
  CHA modifier. The morale roll and the Hirelings lists use the total.
- A creature with an empty Base Morale, and every Mindless monster, has no morale: it shows a dash and never rolls.
- Your stored morale scores become the base when your world is updated. Please check:
  - **Hirelings:** if you added a leader's CHA modifier to morale by hand, remove it and apply it as an Active Effect
    while they lead.
  - **Empty morale:** a creature whose morale field is empty now has no morale and never rolls it. Type 0 if it should
    roll. Mindless monsters never roll morale.
  - **Active Effects:** effects on morale now change `system.details.morale.mod`. An effect of the "Override" type now
    replaces only the modifier, not the whole score.

> ⚠️ **Breaking change for macros and modules:** `system.details.morale` is no longer a number. Read
> `system.details.morale.value` for the total and `system.details.morale.base` for the base. A Hireling's loyalty has
> the same fields in `system.retainer.loyalty`.

### Monsters that earn Experience
- Actor Tweaks has a new **Can earn XP** switch for monsters, off by default. A monster with it on takes part in Deal XP
  by its Experience Share and Bonus Experience, and shows Experience and Next level in its sheet header. It starts with
  a share of 50% and its next level at 3,000 XP, which suits a henchman.
- Reaching the next level changes nothing by itself: the Judge raises the monster's Hit Dice by hand.
- A monster's **XP Value**, what defeating it is worth, stays on the Encounter tab. It is moved to its new place in the
  data when your world is updated.

> ⚠️ **Breaking change for macros and modules:** a monster's `system.details.xp` changed from a number to an object with
> `value`, `next`, `share` and `bonus`, the same as a character's. Read `system.encounter.xpValue` for its XP Value.

### Armor Class modifiers on monsters
- A monster's Armor Class now counts Conditions and other Active Effects on `system.ac.mod`, as a character's does, so
  attack throws against it use the right number. The sheet still shows and edits the stat block value; its tooltip
  shows the total.
- A bonus already stored in a monster's `system.ac.mod`, for example by a macro, now counts too.
- A monster's stat block AC is now stored apart from the total, so saving the total can no longer change it. Totals stay
  the same when your world is updated.
- **Active Effects** on `system.ac.value` now change `system.ac.base`, except those applied in the final phase, which
  still act on the total. An effect on a character's `system.ac.value` that did nothing before may now change its AC.

> ⚠️ **Breaking change for macros and modules:** `system.ac.value` is still the total Armor Class of characters and
> monsters, but it can't be written. Macros that set a monster's AC, or create monsters with one, must use
> `system.ac.base`.

### One set of names for Armor Class, Initiative, Morale and Loyalty
- The four scores now have the same fields: `base` is the number typed on the sheet, `mod` is changed by Active Effects,
  and `value` is the total. Nothing changes on the sheet, and no total changes when your world is updated.

> ⚠️ **Breaking change for macros and modules:** the Initiative Modifier typed on the sheet is now in
> `system.initiative.base`; in 14.2.0 it was in `system.initiative.mod`, which is now for Active Effects. The totals are
> `system.ac.value`, `system.initiative.value`, `system.details.morale.value` and `system.retainer.loyalty.value`. They
> are never stored, so writing one changes nothing.

### Welcome message for every user
- Each user now sees the welcome message once after a system update, whoever loads the world first. Players no longer get
  it on every load, and the console no longer logs a permission error for them.

## Release 14.2.0

> Your world's data is updated automatically the first time a GM loads it. **Back up your world before upgrading.**

### ACKS II Conditions
- The token HUD now offers the **ACKS II Conditions** instead of Foundry's core status effects, each with its own
  icon. Foundry's special effects (dead, invisible, fly, burrow, hover) are still available.
- A small subset of Conditions (eleven of them) now apply their **Condition Modifiers** while they are on, changing
  the creature's attack throws, damage, AC or saving throws. The other Conditions are markers only and do not change
  any numbers yet. Attack throw and damage breakdowns list each effect that contributes.
- Core status effects already on actors and tokens (blind, deaf, sleep, restrain, paralysis, silence, fear, bless)
  are converted to the matching ACKS Condition when your world is updated.
- New setting **Include Foundry core status effects** (off by default) adds Foundry's core status effects back to the
  token HUD after the ACKS Conditions.

### Quantity for every item
- Weapons and armour now have a **Quantity**, like other equipment. Edit it in the inventory or in the item sheet.
  Encumbrance multiplies an item's weight by its Quantity for equipment, weapons and armour.
- Quantities and coins are whole numbers. Fractional values are rounded down when your world is updated.
- Dropping an Item Bundle now adds one item per entry with the entry's Quantity ("Torch ×6" gives one Torch with
  Quantity 6), instead of one copy per unit.

> ⚠️ **Breaking change for macros and modules:** an item's Quantity moved from `system.quantity.value` to
> `system.quantity`, a plain whole number, on equipment, clothing, weapons and armour. Money already used
> `system.quantity` (Carried coins) and `system.quantitybank` (Banked coins). Reading `system.quantity.value` now
> returns `undefined`.

### Fixes
- **Repairs characters and monsters from worlds upgraded to 14.1.0.** That update did not save some converted values,
  so after reloading the world some actors showed default numbers instead of their own: AC 0, attack throw 10, Blast 15,
  Implements 16, weapon damage 1d6, and missing languages. This release restores the original values automatically
  when a GM loads the world. Anything you have entered by hand since then is kept.
- A weapon with a saving throw shows its **Save** button again, on the Attack Throw card (on a hit) and on the
  weapon's item card.
- AC now adds up every piece of equipped armour, so equipping a helmet no longer resets the armour's AC.
- Inventory rows are dragged by the item name, so the quantity fields can be selected and edited.
- Creating an actor from a macro or module keeps the system data passed in (for example, ability scores).

Various other internal changes, fixes and improvements.

## Release 14.1.0

> ⚠️ This release requires **Foundry v14** (build 14.359 or later). Foundry v13 is no longer supported.
> Your world's data is updated automatically the first time a GM loads it. **Back up your world before upgrading.**

### New Attack Throw dialog and chat card
- All attacks now open one **Attack Throw dialog**. You pick the attack type, grip, range, direction (flank/rear,
  backstab/ambush) and situational modifiers, and see a live preview of the throw and damage.
- Results post to a new **Attack Throw chat card** with a hit / miss / critical result. GMs get an **Apply Damage**
  button that subtracts the damage from the targeted token.
- Monster weapon attacks now follow the same rules as character attacks.

### Weapon rework
- Weapons now have damage types, shown as icons, and an alternate damage formula (for example, two-handed use).
- The weapon bonus is split into a separate **attack bonus** and **damage bonus**.
- Weapon tags and the weapon sheet have been reworked.
- The **Secret** tag is now visible only to the GM.

### New settings
- **Critical Hits**: optional rule (JJ 391). If you beat the target by 10 or more, the damage dice are doubled. It is
  separate from **Exploding 20s**.
- **Show Target's AC to Players**: off by default. While it is off, players see "??" instead of the target's AC.
- **Heroic Fate**: shows or hides Fate points on the character sheet.

### Data and compendium updates
- Saving throws now use their ACKS II names: Wands → **Implements**, Breath → **Blast**.
- Attribute modifiers are now calculated automatically, including for scores above 18, and they take Active Effects
  into account.
- Removed leftover fields from older rules (for example, exploration skills and the slow weapon initiative penalty).
- The Adventuring Equipment compendium has been refreshed, and clothing has been split into separate variants.
- New **Judge Macros** compendium, with a **Force World Migration** macro.

### Fixes
- Active Effect controls on actor sheets work again, and the Active Effects tab has been restyled.
- A sheet now opens even if one of its hirelings has been deleted.
- Bolt cases and quivers now have the correct encumbrance.
- Fixed formatting on the monster sheet.

Various other internal changes, fixes and improvements.

## Release 14.0.1
1. FIX: fixed a bug with spell chat card's buttons not working.
2. FIX: now opening and updating values in Tweaks dialog will not increase changed values indefinitely if same value is also modified by Active Effects.
3. FIX: fixed roll result chat card's header.
4. Updated some development documentation.

## Release 14.0.0

1. Added support for Foundry v13 and v14. Dropped support for Foundry v12 and below.
2. Updated look and feel for Character, Monster and Item Sheets.
3. Updated look and feel for various dialogs and applications.
4. New Item type - **Item Bundle**. Add other items into a bundle and then drop the bundle on Character Sheet to
   quickly fill it.
5. New setting which allows automatic HP roll for unlinked monster actors when you drop them on scene.
6. New setting which allows you to enable deletion confirmation of items from Actor Sheets.
7. FIX: Fixed Active Effect tabs for Actors and Items.
8. FIX: Now you can drop Roll Table on Monster Sheet to create a Treasure Link Button for quick access to the Table.
9. FIX: Dragging Items from Actor Sheet to create a Macro now works again.
10. Various other internal changes, fixes and improvements.

## Release 12.3.6
commit eb1c5d34bf525af40b462334fa8f32310acce091

There are two major areas of improvement within this release:
1. Convert internal item structure to use Foundry v12's DataModel.
2. Continued migration to App v2 for the UI.

### Bugfixes
- **2025-08-02:** Fix language import.  
Fixed a long-standing bug having to do with migrating Language items from the older character sheets to the ACKS II character sheets.

### Improvements and Updates
- **2025-08-03:** Remove legacy configuration for Descending AC (#143)  
ACKS II has ascending AC so removed configuration, variables, and calculations for the unused case of descending AC.
- **2025-08-02:** Migrate Items to v12 Data Model (#141)  
Replace template with data model definitions.  
Rename files; Add new Data Models for the following:  
  * basic Item
  * Language Item
  * Money Item
  * Weapon Item
  * Armor Item
  * Spell Item
  * Ability Item
- **2025-07-10:** Weapon sheet v2 (#140)  
Continued revision of the v2 Item Sheets.  
  * Add weapon sheet v2; small refactoring of styles; moved weight and cost into header
  * Update settings.js: fixed settings error in Foundry v13
  * Update settings.js: Used Foundry's ColorField data type instead of String - Foundry will handle rendering of HTML controls itself.
- **2025-06-30:** More v2 item sheets (#138)  
Continued revision of the v2 Item Sheets.  
  * Language Sheet v2: added language sheet v2. Also now Effects tab is removed for some items that can't have effects, like language and money
  * Money Sheet v2
  * Ability Sheet v2
  * Spell Sheet v2
  * Sheet height fix: Fixed height for character's inventory, spell, ability and hireling tabs, monster's attributes tab
- **2025-06-25:** Item armor sheet v2 (#137)  
Add App V2 version of armor sheet:  
  * Armor sheet v2
  * Armor types update
  * Add Very Light and Medium armor types
- **2025-06-23:** Item Sheet v2 (#136)  
Begin migrating to App V2 interface.  
  * Add Item Sheet v2 - Only for Foundry v13+.  
    For item of type "item" (and clothing) for now.

## Release 12.3.5
commit 420c92f035fc9acf49678fab052b86bb2f07b4dc

Bugfixes for FoundryVTT v13 compatibility
### Bugfixes
- **2025-06-14:** fixed active effect error in foundry v13 (#135)  

## Release 12.3.4
commit cf50b993325d1e2982941467dba450a9b65e6ac6

Improve the appearance of the ACKS System Module on Foundry & Forge sites.
### Improvements and Updates
- **2025-06-11:** Update to add some Manifest+ fields. Closes #133.  
- **2025-06-06:** Add ACKS II VTT image for use by Foundry & Forge.  

## Release 12.3.3
commit b3108027baa8db78446c4984581676db99357817

Bugfixes for FoundryVTT v13 compatibility
### Bugfixes
- **2025-06-04:** Small v13 fixes (#132)  
* Update acks.css: Make actor buttons in combat tracker wrap when in Foundry v13
* Update monster-attributes-tab.html: Fix issue where if click text field to change HD of a monster, you get the Hit Dice roll dialogue instead; added Dice icons to HD and Throw sections of monster sheet to indicate you can click on them to roll;
* Update config.js: Fix attributes order

## Release 12.3.2
commit 694b8133193a509d68d595f99ba116800065dd75

Fix a bug with the party-sheet functionality.
### Bugfixes
- **2025-06-01:** Update party-sheet.js (#131)  
Remove unused code that was throwing the error.

## Release 12.3.1
commit 2191720fbbf8f9cb91b59ab905f5b40cc10c1117

Bugfixes and improvements.
### Improvements and Updates
- **2025-05-31:** Party overview fixes and other small stuff (#130)  
  Bugfixes and improvements including:
  * Fix party overview visibility - Now party overview button is always visible
  * Update party-sheet.hbs - Changed extension to HBS (Handlebars) and auto formatting
  * Improve party overview - Now party overview will correctly show current / max encumbrance with a tooltip
  * Update character-inventory-tab.html - Fixed encumbrance breakpoint indicators not showing on inventory tab
  * Update utility.js - Fixed error in Foundry v13 when creating Mortal Wounds and Tampering buttons
  * Fix tampering with mortality - Added Middle aged option to Tampering with Mortality dialogue
- **2025-05-30:** Add code formatter (#128)  
  * prettier setup
  * auto formatting applied
  * Create CONTRIBUTING.md

### Bugfixes
- **2025-05-29:** Fix #129 : color and CSS management changes in v13


## Release 12.3.0
commit aa046ff86a472c012381b8bea655aabaa666af23

**Add Wounds and Woe:**  
Adds the capability to roll on the Mortal Wounds and Tampering with Mortality tables.  
Bugfixes and improvements.

### Improvements and Updates
- **2025-05-16:** Update verified version to FoundryVTT v13
- **2025-05-16:** Add welcome message for 12.3
- **2025-03-27:** Update party button
- **2025-05-06:** Merge pull request #127 from thetwoface/foundry-v13-update  
Update for Foundry v13
- **2025-05-04:** Add full mortal wounds and tampering rolls, #126
- **2025-05-03:** Add a new field to manage tweaked max encumbrance, #119
- **2025-03-25:** added base movement mod  
Add base movement mod
- **2025-04-30:** Update party-sheet.js  
Clean up
- **2025-04-30:** Update acks.css  
Temporary fix for saving throw label not fitting into the box
- **2025-04-29:** Merge pull request #125 from thetwoface/master  
Party button update moves the button from the Actors sidebar to the toolbar.
- **2025-04-18:** Update party-sheet.js  
Can now select all actors in party sheet add dialogue


### Bugfixes
- **2025-05-02:** Fix observer case, related  to #123
- **2025-04-08:** reverted character only filter  
Revert character only filter
- **2025-03-17:** Merge pull request #1 from thetwoface/attack-error-fix  
Attack error fix
- **2025-03-17:** Fix attack error  
Fixed error so player can now click on MELEE or RANGED field in his character sheet
- **2025-04-30:** foundry v13 fixes  
Fixing critical errors


## Release 12.2.6
commit b97e4bd47d9346469027a99d226bbbf3a6363a30

Updates and Bugfixes  
Updates for Movement, base movement, rolling Hit Dice, and added developer documentation.

### Updates
- **2025-04-02:** Merge pull request #110 from thetwoface/feat-movement-speed-mod
- **2025-03-31:** Expand documentation and usage instructions for ACKS development. (added new Markdown files)
- **2025-03-29:** added ACKS.EncumbranceStone
- **2025-03-29:** Update entity.js - Updating Hit Dice Roll to Multiply Con Mod by Level
- **2025-03-25:** added base movement mod

### Bugfixes
- **2025-04-10:** Fix #123 - Avoid a user permissions issue if non-GM is first login after updating ACKS game system versions.
- **2025-03-31:** Merge Hit Dice pull request #113 from wyatt-kinkade/master -- Fix to issue #94

## Release 12.2.5
Mainly a Bugfix Release

### Updates

- **2025-03-22:** Added first draft of developer information as ./notes/tools.md
- **2025-03-22:** Update README.md:  
  1. Add Table of Contents.
  2. Add instructions for downgrading (reverting) to older releases.

### Bugfixes

- **2025-03-26:** Implements change to deal with ActiveEffect from Items
- **2025-03-26:** Fix MEL/DIS
- **2025-03-26:** Fix wrong table usage
- **2025-03-25:** Prevent issue with out of bounds values
- **2025-03-21:** Update actions
- **2025-03-21:** Update Changelog for release.  
Rename Changelog.txt to Markdown (Changelog.md).

## Release 12.2.4
Updates to Initiative and Surprise

### Updates
- Move the remaining ACKS (original) packs into an ACKS Rulebook folder. This separates each of the ACKS content areas by publication (e.g. Original Rules, Revised Rules, Judges Journal, Monstrous Manual, and so on)
- Revise scrolling for inventory / encumbrance
- Remove "heavy items" concept

### Bugfixes
- Update surprise calculations to correctly incorporate Surprise Others / Avoid Surprise. These now work exactly as described in the ACKS II RR page
- Update Monster character sheet to add the fields for Surprise Others / Avoid Surprise.
- Allow grouping of Player Characters (friendlies).
- Fix initiative
- Fix missing backgrounds in some dialog tabs

### Change List

- **2025-03-17:** Fix surprise alignement for monsters
- **2025-03-16:** Add new surpise fields to monster
- **2025-03-16:** Simplify text used for Surprise results. Fix calculation for Surprise Others modifier.
- **2025-03-13:** Take care of surprise others/avoir surprise in surprise manager, #101
- **2025-02-23:** Remove/Hide treasure flag management (ie heavy items), #100
- **2025-02-22:** Fix item 1 of issue #99
- **2025-02-22:** Fix item 4 of issue #99
- **2025-02-18:** Allow PC grouping, fix item 5 of #99
- **2025-02-17:** Fix group initiative, with lowest init bonus
- **2025-02-15:** Move the remaining ACKS original packs into an ACKS Rulebook folder. This separates ACKS original book from ACKS II books. Closes #98.
- **2025-02-15:** In English, the term Armor is preferred over Armors.
- **2025-02-15:** Fix missing background color for item sheet tabs.
- **2025-02-08:** Ticket #97 - Fix initiative from players
- **2025-02-08:** Ticket #97 - Fix combat buttons
- **2025-02-08:** Ticket #97 - Fix warning with active effect
- **2025-02-08:** Fix #90 - Encumbrance outside of scroll area
- **2025-02-08:** Fix #90 - Encumbrance outside of scroll area
- **2025-02-08:** Fix #96 - Add additionnal check before migration
- **2025-02-08:** Fix #96 - Add additionnal check before migration
- **2025-01-16:** Align headers for weapons list, Fix #92
- **2025-01-16:** Move inventory bar out of scrolling zone, Fix #90
- **2025-01-09:** Add correct versions of Quintain icons.
- **2025-01-09:** Add the last missing Adventuring Equipment icons.

git log --pretty=changelog 0039810e5637b9c87683ee13be9e6213193b5424..84c67bdb3dc10116e0dee942d8c76903c4bc0d81

## Release 12.2.3
Compendium Updates

### Updates
- Add new ACKS II Adventuring Equipment table.
- Add new ACKS II Clothing table and provide item subtype to allow Clothing vs Equipment.
- Revise compendium folder layout and colors
- Add new icons

### Bugfixes
- Replace image backgrounds with colored backgrounds for tabs
- Drag and drop issues
- Improve default character sheet size

### Change List

- **2024-12-31:** ACKS II Adventuring Equipment: cleanup for issue #24.  
Remove obsoleted equipment items & fix folder names.
- **2024-12-31:** Add ACKS II Adventuring Equipment, updated equipment for issue #24.  
  1. New acks-adventuring-equipment compendium pack as a separate pack file.
  2. Updated Equipment folder layout to include the new compendium pack.
- **2024-12-31:** Add acks-clothing compendium support for issue #25.  
  1. Add new icons from game-icons.net into a subdirectory game-icons.
     This was done to make it easier to track which came from where.
  2. Add acks-clothing compendium pack as a separate pack file.
  3. Update Equipment folder layout to include Clothing.
  4. Add background banner images for compendia.
- **2024-12-27:** Change bg color for tabs
- **2024-12-27:** Fix for item drag&drop between actors
- **2024-12-27:** Fix default width for monster
- **2024-12-27:** Apply changes

Git commit ID: 0039810e5637b9c87683ee13be9e6213193b5424

## Release 12.2.2
Bugfix Release

### Updates
None

### Bugfixes
- Fix a regression in character-creation workflow.

### Change List

- **2024-12-25:** Fix roll for new characters

Git commit ID: be9d090c77fc4b92be9699e5cca30f4642684b35

## Release 12.2.1
Bugfix Release

### Updates
- Add / restore support for the Polyglot module that had worked in ACKS (original).
- Add Base Healing Rate (BHR) support

### Bugfixes

- Fix the item weights to match ACKS II (most of them, some were overlooked)
- Prevent Hireling from being set to itself as its own Hireling
- Character sheet improvements
- Set reasonable default values when generating new characters
- Fix "pay wages"

### Changes

- **2024-12-23:** Fix item #15 of issue #85
- **2024-12-20:** Fix default values + set default language + set literate #85
- **2024-12-20:** Add Polyglot support
- **2024-12-19:** Fixing weights for Armor, Equipment, and Weapons.
- **2024-12-19:** Fix tooltip from surprise/init bonus for issue #85
- **2024-12-19:** Fix wages button for issue #85
- **2024-12-19:** Fix step 6 in #86 : treasure type E
- **2024-12-19:** Fix step 5 in #85 : key to skip dialog
- **2024-12-19:** Fix step 11 in #85
- **2024-12-17:** Fix henchan being drop on itself

Git commit ID: 72d583b058ae3f68f54bd9d14781355644259bd9

## Release 12.2.0
### Update for ACKS II
Major drop of ACKS II updates and corrections

### New Features
* ACKS II Character Sheet Updates
   * Many visual enhancements to the actor sheet
   * Favorites items
   * Proper saves name
   * Better organization of fields for efficient access
* ACKS II Hireling & Henchmen Support
   * New character sheet tab
   * Set this using the Tweaks menu
* ACKS II Coins and Money
   * Can track individual counts of each type of coin (cp, sp, gp, etc.)
   * Coins carried are tracked separately from coins in the bank
   * Allows adding user-defined money types
* ACKS II Languages
   * Added all languages from ACKS II Revised Rulebook
   * Languages are now separate Items to add to the character sheet
   * New Language compendium (in ACKS II Revised Rulebook / Setting)
* Active Effects
   * Added new character sheet tab for Active Effects.

### Improvements and Updates
* Compendium Organization
   * Sections reorganized to match ACKS II Rulebook structure
   * Most sections are still original content, not yet ACKS II
* Combat Tracker
   * Improved the initiative-order sorting for combat tracker
* Weight and Encumbrance
   * Now calculated in Stone and Item.
   * Converted all weights to stones.
   * Modified the weight tracking for consumables like arrows, spikes, torches.

### Data that is Automatically Migrated
This information will be automatically updated as part of the update.
* Character statistics
* Saving throws
* Weights
* Encumbrance
* Movement Rates

### Manual Updates: Things you need to do
After the upgrade, you will need to check and update the following.
* Languages: Check if migrated
* Gold / Money
* Encumbrance
* Movement Rates: You may need to manually set if it's not based on encumbrance.

### Change List

Git commit ID: a33d4441bc8c248244f36c1273875261688ae056

- **2024-12-17:** Add welcome message
- **2024-12-17:** Sync compendiums with branch
- **2024-12-17:** Resolve conflicts
- **2024-12-16:** Updates to ACKS Compendium layout.  
  1. Updated the colors used
  2. Moved game journal
  3. Added all ACKS languages from rulebook
- **2024-12-14:** Fix climb/steamth values from #81
- **2024-12-09:** Fix task 3 of issue #81
- **2024-12-09:** Rework char creation message, as per #81A
- **2024-12-01:** Change saves order for monster sheets + dice #81
- **2024-12-01:** Closing issue #7.  
  1. Make the character-generator dialog smaller.
  2. Changed the definition in English file, added to Spanish file.
- **2024-11-26:** Minor updates
- **2024-11-25:** Add language icon
- **2024-11-24:** Updated graphical icon attributions.
  1. Revised README.md to add the proper attribution for Flaticon.com usage.
  2. Reorganized that section of the readme.  
- **2024-11-24:** Fix pay wages order, cf #64
- **2024-11-23:** Fix task #2 of issue #80
- **2024-11-23:** Fix task #1 of issue #80
- **2024-11-23:** Fix issue #69
- **2024-11-14:** Fix folder colors
- **2024-11-10:** Add clothing support for equipment, #25
- **2024-11-10:** Manage languages during upgrade, #79
- **2024-11-10:** Manage languages again, #70
- **2024-11-05:** Add compendiums
- **2024-11-04:** Change font size
- **2024-11-02:** Update health and shield icons
- **2024-11-01:** Change font as per  #78
- **2024-11-01:** Change H1 actor font #72, and apply it to item title also
- **2024-10-31:** Remove slashes for fixing #77
- **2024-10-31:** Merge pull request #75 from wyatt-kinkade/monster-hp-calculation-fixes  
Update entity.js to resolve issue #74
- **2024-10-30:** Update entity.js  
Fix to HP Calculation Returns
- **2024-10-30:** Enhance UI with font + back color, #69.  
Manages #73 with packed items weight
- **2024-10-29:** Ehnahce actor sheet
- **2024-10-28:** Fix initiative ordering and loop
- **2024-10-27:** Use new compendium structure
- **2024-10-27:** Various enhancements for #70, #69, #68, #64
- **2024-10-27:** Implements modification for issue #68
- **2024-10-26:** Remove compendium back and minor changes for hirelings, #66 and #67
- **2024-10-25:** Manage Hireling quantity feature, #66
- **2024-10-12:** No more display loyalty results, cf #63
- **2024-10-12:** Fix payment order #64
- **2024-10-12:** Implements all other fix for #61
- **2024-10-12:** Remove default Foundry compendium background images #61
- **2024-10-12:** Implements all remaining requests from ticket #63
- **2024-10-12:** Implements fix for point 1, 2 and 3 in ticket  #63
- **2024-10-12:** Implements fix for item of of ticket #63 (ie clear warning message)
- **2024-10-12:** Implements changes for tickets #64
- **2024-10-06:** Add favorite/scores rolls from the token HUD, #49
- **2024-10-06:** Fix money/encumbrance/movement issues, cf #57 and #58
- **2024-10-01:** Enhance Henchman management, add money items, wages payment, #47
- **2024-10-01:** Enhance Henchman management, as well as weapons display, cf #47
- **2024-09-29:** Firx roll call, #57
- **2024-09-29:** Fix proficiency changes, #48
- **2024-09-29:** Sheet rework ongoing, #47
- **2024-09-25:** Fix for issue #57: Fix treasure roll table warning.
- **2024-09-25:** Merge pull request #56 from Exile1043/fix/55-treasure-rolltable-button-unresponsive  
Fix #55 treasure rolltable button unresponsive. Reviewed change and looks good.
- **2024-09-25:** Merge pull request #54 from wyatt-kinkade/monster-sheet-saving-throw-adjustments  
Monster sheet saving throw adjustments.  
This corrects errors in the saving throw targets and changes the displayed field order.
- **2024-09-25:** Fix #55 treasure rolltable button unresponsive  
Note: `result` contains `weight` directly, while `data` does not exist
- **2024-09-24:** Restructure README so that the ACKS description reads better on the Forge site.
- **2024-09-09:** Update Monster Save UI
- **2024-09-09:** Update Monster Saving Throws in config.js  
Update Monster Saving Throws in config.js
- **2024-09-08:** Add adventuring and specific movement names

## Releases 12.0.0 to 12.1.0 - Initiative & Surprise Release

First major drop of ACKS II updates and corrections

### Updates

- Full initiative and surprise management: Update combat to use ACKS II Initiative sequence (first draft of it)
- Added ability to group combatants for initiative
- Added concept of outnumbering for combat
- Specific ACKS statuses displays: Combatant states like Readied, Done etc
- Colors for groups in the tracker (as an option)
- Helper document included
- Various fixes and improvements to support Foundry v11 and v12

### Bugfixes

- Fix rollHP
- Fix morale/loyalty rolls
- Fix for monsters items
- Properly recording of character scores during creation
- Fix equipped armors

### Change List

- **2024-08-26:** Update README.md to add compatibility instructions and clean up installation URLs.
- **2024-08-26:** Merge pull request #45 from AutarchLLC/initiative  
Force to add journal repository
- **2024-08-26:** Force to add journal repository
- **2024-08-26:** Merge pull request #44 from AutarchLLC/initiative  
Merge Initiative feature branch to master
- **2024-08-26:** Merge branch 'master' into initiative
- **2024-08-26:** Update Changelog
- **2024-08-22:** Merge pull request #43 from wyatt-kinkade/loyalty-roll-fix  
Update entity.js
- **2024-08-19:** Update entity.js  
Updates Loyalty Roll to use correct modifiers
- **2024-08-03:** Add lib folder in packaging
- **2024-08-25:** Change outnumbering computation (cf #19), by taking into account defeated combatants. Enable again color for combatant in the tracker
- **2024-08-25:** Compendium v12 alignement
- **2024-08-22:** Fix #43 in initiative branch
- **2024-08-22:** Fix #41 to rollHP  in initiative branch
- **2024-08-22:** Fix #42 in initiative branch
- **2024-08-12:** Fix #39 : Check done/delayed/readied state when toggling
- **2024-08-12:** Fix #37 : KCheck and fix outnumbering management, including when group are in same size
- **2024-08-12:** Fix #34 : Rework/rename outnumbering displays
- **2024-08-12:** Fix #38 : Initiative bonus management and display
- **2024-08-12:** Fix #35 : Casting management cleanup
- **2024-08-12:** Fix #36 : Hide surprise rolls for hidden monsters
- **2024-08-11:** Add image to Journal Helpers
- **2024-08-04:** Rework color select
- **2024-08-04:** Fixes regarding monsters items, fix #32
- **2024-08-03:** Fix various issues with color settings
- **2024-08-03:** Add colorsettings
- **2024-08-03:** Update main.yml
- **2024-08-02:** Add initiative/surprise for monsters, #20
- **2024-08-01:** Add group management for combat tracker, #17
- **2024-07-10:** Record properly character scores during creation, fix #29
- **2024-07-07:** Fix equipped armors, fix #28
- **2024-07-07:** Display a warning when initiative buttons are clicked before starting the combat, fix #27
- **2024-06-23:** Fix incorrect image path from images/ to system/acks/assets/
- **2024-06-23:** Integrate colorsettings into the system itself

## Helpful Git Notes

1. Define a new git log format,
2. Get the commit IDs for each tag you care about (e.g. tag-1 and tag-2),
3. Use git log to print a changelog of all commits between the two git commit IDs from tag-1 and tag-2.
4. Use that formatted outut to create the release info in the Changelog.md.


1. Use this to define a new format style to be used with Git log:
`git config --global --add pretty.changelog format:"- **%as:** %s  %n%-b"`

2. Use this to get the commit associated with a specific tag name:
`git rev-list -n 1 12.2.5`

3. Use git log to print a changelog of the updates between commits:
`git log --pretty=changelog old..new
`git log --pretty=changelog 29f949a21e487c76d9eedc57072acf1ad0c31d40..1f2f4f137399d7cfb629eeb7e0aec66ae22df34e


## Releases 11.0.0 to 11.0.1: Early Development & FoundryVTT Updates

First release to support "modern" FoundryVTT

### Updates
- Update acks module to Foundry v11

### Bugfixes
- Fix internal script errors that were evident in the developer console.

### Changes

git log --pretty=changelog b6ff1c611aaeb08c0e00ff844ff76c34b7a1f587..3aa18d2fd6e70f015b361bbd4ac138ab8a08129f

- **2024-03-26:** Release automation for v11, WIP, #1
- **2024-03-26:** New beta testing release for v11, #1
- **2024-03-23:** Cleanup compendiums data, part of v11 migration - See #1
- **2024-03-23:** Fix #5 (weapon type selector) and #6 (spell name click)
- **2024-03-18:** #1 - Fixing manual packaging URL and links
- **2024-03-18:** #1 - Fix duplicated compendiums in system.json
- **2024-03-18:** #1 - Mnaul settings for package delivery
- **2024-03-18:** #1 - Add packaging workflow in CI/CD

## Git Configuration Information

How to configure Git to produce useful change history records:  
git config --global --add pretty.changelog format:"- %as: %s  %n%n%-b"  
git log --pretty=changelog

# ACKS (Original) Module History.

**v0.9.2 Encumbrance fix**
**MINOR CHANGES:**
Made encumbrance bar more efficient. (Azarvel)

**BUG FIXES:**
Encumbrance was not calculating properly. (Azarvel and THA)

**v0.9.1 A few bugs**
**BUG FIXES:**
Fixed Shield overriding AC. (Azarvel)
Fixed tweaks not working for PC sheets. (Azarvel)

**v0.9.0 Compatibility Release**
**MAJOR CHANGES:**
Thanks to the single-handed efforts of Azarvel, FoundryACKS is now compatible with release 9.0 of Foundry.

**v0.7.5 Saving Throw changes, Investments, and compatibility**

**MINOR CHANGES:**
Thank you to Olle Skogren for contributing the Investment Vagary tables from AXIOMS 3. You can find them in the ACKS Compendium.
Clarified language for Saving Throw bonuses to more clearly indicate when the bonus was being given.
Certified compatibility with Foundry 0.7.9.

**BUG FIXES:**
Fixed template preloading url error.
Fixed character creation dialog box not closing properly.

**v0.7.4 Saving Throw bonus**
**MINOR CHANGES:**
Changed wording in settings menu to reflect that the Wisdom bonus applies to all saves is not a houserule, but an HFH option.
HFH Option for wisdom bonuses to apply to all saves was only removing the "magic" button, now it applies the mod as well.

**BUG FIXES:**
Fixed wisdom bonus and penalties being swapped when rolling saves.

**v0.7.3 Monster Ability Fix**
**BUG FIXES:**
Monster sheet was unable to add abilities.

**v0.7.2 Monster Save Fix**
**MINOR CHANGES:**
Changed the changelog to bold text.

**BUG FIXES:**
Monster sheet was unable to roll saves for monsters pre-dating 0.7.0 release.

**v0.7.1 Cosmetics**
**MINOR CHANGES:**
Fixed tab heights and cleaned up sheets for legibility.

**BUG FIXES:**
Die icon for rolling morale checks and number appearing was obscuring field values.
Fixed a treasure bug where values were based off floats and not rounding properly to the nearest CP.

**v0.7.0 Compatibility with new Foundry release**
**MAJOR CHANGES:**
FoundryACKS is now compatible with release 7.5 of Foundry.

**MINOR CHANGES:**
Added support for ability scores above 18. It is assumed that every point above 18 adds a further +1 modifier. All dialogs adjusted accordingly.
Added a saving throw modifier to the tweaks dialog. This allows for a bonus or penalty to be applied to all saving throws (ex. Divine Blessing or Ring/Cloak of Protection). Suggested by Bobloblah.
Added support for applying half (resistant) or double (vulnerable) damage from chat cards. Suggested by Bobloblah.

**BUG FIXES:**
Added support for HP to dip into the negatives when auto-applied from chat cards. It was previously clamped to zero.

**IMPORTANT NOTE:**
*If you are upgrading characters from an older world, you may have blank "Saving Throw Bonus" fields in your tweaks. Put a value here (0 is fine) or you will be unable to roll saves.*

**v0.6.2 Further Compendium updates**
**MINOR CHANGES:**
Added Class Abilities, Monster Abilities, Monsters, Treasure Tables, and tokens and icons for all.
Swapped map with .webp format to save about 2MB from download package.

**v0.6.1 Removed Vancian spellcasting**
**MINOR CHANGES:**
When a spell is cast, it is incrememented (to remind the player what they cast already), and the total count of spells of that level cast also increment.
When spells are reset, they now roll back to 0. 
If converting a sheet from an earlier version, a one-time reset may be required to purge old values.

**v0.6.0 Now with more Compendium**
**MAJOR CHANGES:**
Bobloblah's compendium was imported and folded in to the ACKS release. There is more to be done, but most of the core arcane, divine spells, basic equipment, and proficiencies are in place, with their associated art icons, weights, descriptions, stats and costs. 
Added a world map of Cybele if a judge would like to use the default ACKS setting.

**v0.5.3 Morale and Loyalty systems**
**MINOR CHANGES:**
On retainer sheets, Morale and Loyalty can now be rolled by clicking on their fields.
Morale should be a number (typically between -6 and +4) and Loyalty is a text field, in which the Judge can write things to remind him of any bonuses or penalties that need to be applied to the Morale or Loyalty check.
Morale rolls are made each time the henchman suffers a calamity. A calamity includes suffering an energy drain, a curse, a magical disease, or being nearly killed (Judge's discretion).
Loyalty rolls should make a morale roll for each henchman at the end of each adventure whenever the henchman has leveled up, to determine if the henchman strikes off on his own or remains with the adventurer.

**v0.5.2 Houserule: Wisdom bonus to all saves**
**MINOR CHANGES:**
Added the popular wisdom bonus houserule to settings menu. Selecting it removes the prompt during rolling a save and declutters the Save vs Magic field from the sheet.

**v0.5.1 HFH Options / Core Toggle**
**MINOR CHANGES:**
Added toggle for Exploding 20s and BHR
Implemented auto-miss on 1 and auto-hit on 20 for Core Rules (non-HFH)

**BUG FIXES:**
Monster Saves pre-fill not present when monster is new
Negative Con mod could make HD roll negative (now floored at 1)
Negative Str mod could make damage negative (now minimum 1)

**v0.5.0 Initial Release**
**MAJOR FEATURES:**
Defaulted to exploding 20s in combat from HFH optional rules
Added BHR to the character sheet from HFH optional rules
Changed Ascending Armor Class to ACKS AC
Uncapped the dexterity and charisma bonuses
Implemented ACKS encumbrance rules (uses coin weight instead of stone - 1000 coins to a stone)
Changed default exploration checks (hear noise, open door, etc) to ACKS style rolls instead of 1d6 checks
Added more tweaks to the tweak section, to allow for ACKS proficiencies modifying throws, AC, and more.
Changed "Slow weapon" to subtract 1 from initiative instead of making the character last in the order.
Added a HOLD TURN icon to the Combat Tracker to remind the judge that a player has held their action.
Modified the encumbrance bar to reflect ACKS standard movement penalties while encumbered, and to show that on the bar.

**MINOR CHANGES:**
Renamed saving throws to be in-line with ACKS standards and order
Changed literacy to match ACKS standards
Added Auran languages and removed alignment tongues
Changed LR to Morale for Henchmen (To-do: Add roll table for Morale Checks instead of OSE roll-under)
Changed monster reaction rolls to match ACKS language
Changed default monster saves to match ACKS numbers (actually makes monsters a bit less resistant overall)
Removed DAC field from armor items

**BUG FIXES:**
Fixed a rounding error present in the OSE code
Fixed some areas where AC was not shown correctly in OSE code
