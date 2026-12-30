# ACKS II for Foundry VTT

The vocabulary of the Adventurer Conqueror King System II as this Foundry system models it.

## Language

### Stat block

**Primary Characteristics**:
The first part of a creature's stat block: what it is and how it moves, perceives and fights, such as its Creature Types, Size, Speed, Armor Class, Hit Dice, Saving Throws, Morale, Senses and Normal Load.
_Avoid_: Main stats, core stats

**Secondary Characteristics**:
The second part of a monster's stat block, after its Primary Characteristics: its Intelligence, whether it is a Carnivore, its Supply Cost, Training Period and Training Modifier, Battle Rating, Lifespan, Untrained Value and Trained Values. Of these, only Intelligence changes anything else, because a Mindless monster has no Morale. Characters have no Secondary Characteristics.
_Avoid_: Details, extra stats, misc

**Encounter Characteristics**:
The last part of a creature's stat block, after its Secondary Characteristics: how it is met and what it is worth, namely its Lair Chance, Dungeon Encounter and Wilderness Encounter, Alignment, Treasure Types and XP Value.
_Avoid_: Encounter (on its own it means one setting's Encounter Entries), appearing

**Morale**:
A creature's confidence in battle, whether or not it is a Hireling. It is the Base Morale plus any Morale Modifiers from items, Conditions, spells and a Leader, and, for a monster, its own CHA modifier. Some creatures, including every Mindless monster, have no Morale and never roll it.
_Avoid_: Loyalty (a Hireling's fidelity to its Employer), courage

**Base Morale**:
The part of a creature's Morale that belongs to the creature itself: the stat block value for a monster, 0 to start with for a character. It takes every permanent change over time. A creature without one has no Morale.
_Avoid_: Starting morale

### Monster Entry

**Monster Entry**:
The prose that follows a monster's stat block and describes it in words, in up to seven sections: Description, Combat, Ecology, Spoils, Encounter, Lore and Notes. Characters have none.
_Avoid_: Entry (on its own, beside Encounter Entry), biography, description (that is one section)

**Description** (Monster Entry):
The monster's typical height or length, weight and appearance. Every Monster Entry starts with it.
_Avoid_: Appearance, overview

**Combat** (Monster Entry):
How to run the monster in a fight, including its special abilities: a full account of abilities only it has, and a short summary of ones many monsters share.
_Avoid_: Tactics, special abilities

**Ecology** (Monster Entry):
How the monster reproduces, how its kind is organised and whether it can be trained.
_Avoid_: Habitat, society

**Spoils** (Monster Entry):
What can be harvested from the monster's body.
_Avoid_: Treasure (see Treasure Type), loot, components

**Encounter** (Monster Entry):
A ready-made encounter at the monster's Lair, with short descriptions, abbreviated stat blocks and the treasure found there. Only some Monster Entries have one.
_Avoid_: Encounter Characteristics, Dungeon Encounter or Wilderness Encounter (those are numbers in the stat block)

**Lore** (Monster Entry):
Short in-world texts about the monster, such as quotes or accounts by adventurers and scholars, that the Judge may share with characters who know about such things. Only some Monster Entries have one.
_Avoid_: Flavour text, legends

**Notes** (Monster Entry):
Brief remarks for the Judge, such as references to other books or economic notes, whether the book gives them or the Judge adds them. Few Monster Entries in the book have one.
_Avoid_: Biography, GM notes

### Creature states

**Condition**:
A state defined by the ACKS II rules that can be placed on a creature, such as Blinded, Prone or Slumbering. The system carries only its name and icon, never its rules text.
_Avoid_: Status, debuff

**Combat State**:
A piece of initiative and turn bookkeeping that the combat tracker places on a combatant, such as Done, Readied, Delayed or Overnumbered. It is not a Condition from the rules.
_Avoid_: Condition, combat status

**Status Effect**:
Foundry's umbrella term for any toggleable marker on a token. Both Conditions and Combat States are Status Effects.
_Avoid_: Using it to mean only Conditions

**Condition Modifier**:
A number a Condition adds to one of the affected creature's own rolls or scores, such as its attack throws, Armor Class or saving throws, for as long as the creature has that Condition. Several Condition Modifiers on the same roll or score add together.
_Avoid_: Penalty, debuff, condition bonus

### Attributes

**Attribute**:
One of six innate scores every creature has: Strength (STR), Intellect (INT), Will (WIL), Dexterity (DEX), Constitution (CON) and Charisma (CHA). Each has a value and a modifier that it adds to certain rolls. A monster's numbers as written assume average Attributes, so its Attributes start at 10, with a modifier of 0, and only a stronger or weaker monster than usual differs.
_Avoid_: Ability score, ability, stat; Wisdom (now Will); Intelligence (now Intellect; Intelligence is a monster characteristic)

### Rolls and Throws

**Roll**:
Dice rolled for a situation, plus any modifiers, with the total applied as that situation requires: directly, as for damage; against other rolls, as for initiative; or looked up in a table, as for reactions and Loyalty.
_Avoid_: Check, test

**Throw**:
A Roll made for an action that succeeds or fails, such as an attack throw, a Saving Throw or a proficiency throw. It is usually 1d20 plus modifiers, and succeeds on a total equal to or above its Target Value.
_Avoid_: Check, test; using it for a Roll that has no Target Value

**Target Value**:
The number a Throw's total must equal or exceed to succeed, written with a plus sign, such as 11+. A lower one is easier.
_Avoid_: Difficulty, DC, target number

### Saving Throws

**Saving Throw**:
A throw a creature makes to escape the full effect of a spell, a monster's attack or a hazard. It is one of five categories, and whatever causes it names which: Paralysis, Death, Blast, Implements or Spells. When an effect could fit several, the earliest in that order applies. Every creature has a target value for each category, set by its class, level or Hit Dice. It rolls 1d20, adds its Saving Throw Modifiers and succeeds on a total equal to or above the target. A natural 20 always succeeds and a natural 1 always fails.
_Avoid_: Save (except as a short label on the sheet), saving roll, resistance

**Paralysis** (Saving Throw):
Against effects that leave the creature unable to act or drive it away, such as paralysis, petrification, magical sleep or fear.

**Death** (Saving Throw):
Against effects that ignore hit points and kill or maim outright, such as instant death, disease, disintegration or blindness.

**Blast** (Saving Throw):
Against damage that strikes an area, such as a fireball, a breath weapon or a collapsing ceiling.

**Implements** (Saving Throw):
Against magic from items such as rings, rods, staffs and wands.
_Avoid_: Wands

**Spells** (Saving Throw):
Against magic from a cast spell.

**Saving Throw Modifier**:
A number added to a creature's roll for one Saving Throw category or for all of them. A positive number helps. The creature's Will modifier is one, applying to all five. Others come from items, Conditions and spells. They all add together.
_Avoid_: Save bonus (it can be negative), bonus vs magic

**Initiative Modifier**:
A number added to a creature's 1d6 initiative roll. A positive number helps. The creature's DEX modifier is one. Others come from items, Conditions and spells, or are set for the creature by the Judge. They all add together.
_Avoid_: Initiative bonus (it can be negative), I.B.

### Surprise

**Surprise Roll**:
A 1d6 roll that shows whether a creature is caught unready when an encounter begins. Only creatures on a side that could be surprised make one, which depends on each side's Foreknowledge and Line of Sight. The creature adds its own Avoid Surprise, the opposing side's Surprise Others and any modifier for the situation or from the Judge. On a total of 2 or less it is Surprised, a Condition; otherwise it is attentive.
_Avoid_: Surprise check, surprise throw

**Surprise Others**:
A number a creature adds to its opponents' Surprise Rolls, not its own. A negative number helps the creature. Only one applies per side, the one that helps that side least, so a single member with 0 cancels the penalties of the rest.
_Avoid_: Surprise bonus (a negative number is the helpful one), S.O.

**Avoid Surprise**:
A number a creature adds to its own Surprise Roll. A positive number helps. Several bonuses on the same creature add together, but they never extend to the rest of its side.
_Avoid_: Surprise bonus (it can be negative), A.S.

**Foreknowledge**:
What a side has when it detected its opponents by any means, such as sight, sound or smell, just before the encounter began.

**Line of Sight** (Surprise):
What a side has when it can see at least one opponent as the encounter begins.

### Attacks

**Attack Routine**:
A set of attacks a monster can make together in one round, such as two claws and a bite. A monster can have several and uses one of them in a round, or acts in some other way instead. It may have a name of its own. Each of its attacks is either a particular one, such as a bite, or a weapon attack, made with any weapon the monster has that is not a Natural Weapon.
_Avoid_: Attack pattern, multiattack, attack sequence

**Natural Weapon**:
A part of a creature's own body that it attacks with, such as its claws, bite, horns or spikes, as opposed to a weapon it wields.
_Avoid_: Unarmed attack, body weapon

### Hit Dice and Hit Points

**Hit Dice**:
How many hit points a creature can have, written as a count, a Hit Die and an optional modifier, such as "HD 2+2" (two d8s plus 2) or "HD 1-1". The count goes with the creature's level but is kept on its own. It can be a fraction such as 1/2 or 1/4, which means a single Hit Die whose result is divided by the fraction's denominator, rounded up: HD 1/2 gives 1 to 4 on a d8. Each Hit Die rolled adds the creature's CON modifier and counts as at least 1. The modifier is added once to the total.
_Avoid_: HD amount, level (as a synonym), hit dice formula

**Hit Die**:
The die rolled for each of a creature's Hit Dice, d8 unless something says otherwise. It can have any number of sides.
_Avoid_: HD value, HD size

**Hit Points**:
How much harm a creature can take, as a current and a maximum. The maximum is rolled from its Hit Dice and is never less than 1. Current hit points can fall to 0 or below with no limit; a creature there is incapacitated and possibly dead, which the Judge decides.
_Avoid_: HP (abbreviation only on the sheet), health, life

**Base Healing Rate**:
The dice a creature rolls for the hit points it recovers after a full day of rest in reasonably sanitary conditions. Every creature's is 1d3 unless the Judge sets another; under Proportional Healing it follows from the creature's maximum Hit Points instead. Effects such as a magic ring can multiply it or add a number to it, whichever way it was set.
_Avoid_: Healing Rate (on its own), heal roll; BHR (abbreviation only on the sheet)

**Proportional Healing**:
An optional rule (JJ 401) under which a creature's Base Healing Rate follows from its maximum Hit Points: 1d2 up to 3, rising through 1d3, 1d4, 1d6, 1d8, 1d10, 2d6, 2d8, 2d10, 2d12, 3d10, 4d10 and 5d10 to 6d10 at 171, with a further 1d10 for every full 30 past 171: 7d10 from 201, 8d10 from 231. The Judge turns it on for the whole world; it is off by default.
_Avoid_: HFH healing, scaled healing

**Temporary Hit Points**:
Extra hit points some spells grant, lost before a creature's own Hit Points when it takes damage. Healing never restores them. They have no maximum.
_Avoid_: Temp HP, bonus hit points

### Creatures

**Creature Type**:
The ACKS II category a creature belongs to, such as Animal, Humanoid, Monstrosity or Undead. A creature can have several, each at most once. Each can carry a free-text **Subtype**, written in parentheses after it, such as "Monstrosity (bestial)" or "Incarnation (Demon)". Characters are always Humanoid. Rules such as Encumbrance depend on it.
_Avoid_: Monster type, race, kind

**Size**:
How big a creature is, one of six steps from smallest to largest: Small, Man-Sized, Large, Huge, Gigantic, Colossal. Every creature has exactly one; a new creature is Man-Sized. It does not follow from Body Weight.
_Avoid_: Size class, scale; Weapon Size (a separate scale for weapons)

**Body Weight**:
How much a creature itself weighs, in stone, counted in sixths of a stone like every other weight. A new creature weighs 15 stone. It is not what the creature carries and adds nothing to its encumbrance.
_Avoid_: Weight (on its own it means carried weight), mass

**Intelligence**:
How capable of thought a creature is, one of four steps: Mindless, Bestial, Semi-Sapient or Sapient. A new monster is Bestial. It is not the Attribute, which is Intellect.
_Avoid_: Sapience, intellect (the Attribute)

**Carnivore**:
A creature that eats meat. A new monster is not one.
_Avoid_: Carnivorous, predator

**Supply Cost**:
What it costs per week to support a creature on a military campaign, in gold pieces: its food and water, and the pack animals and handlers that carry them. It can be zero.
_Avoid_: Upkeep, feed cost

**Battle Rating**:
How much a creature is worth on the battlefield, given at company scale: the higher it is, the more powerful the creature. It can be fractional. Here it is always the Battle Rating of one creature, not of a unit.
_Avoid_: BR, combat rating

**Alignment**:
Which side of the struggle between civilisation and chaos a creature stands on: Lawful, Neutral or Chaotic. Characters and monsters both have one.
_Avoid_: Ethos, morality

### Experience

**Experience**:
The experience points a creature has earned. Characters always earn it; a monster does only if the Judge allows it, which is usual only for one serving as a Henchman. A monster that earns it grows in Hit Dice rather than levels.
_Avoid_: XP Value (what defeating the creature is worth to others)

**Experience Share**:
How large a part of the Experience dealt to a party a creature gets, as a percentage weighed against the other members' shares: one with 50% gets half as much as one with 100%. A new character has 100%, a new monster 50%.
_Avoid_: XP split, cut

**Bonus Experience**:
A percentage added to the Experience a creature is dealt. It does not reduce what the others get.
_Avoid_: Experience Share, XP modifier

### Hirelings

**Hireling**:
A creature in the service of an Employer, whether a character or a monster. It has one Employer at a time and can have Hirelings of its own, but it can never end up serving itself, directly or through others. One Hireling entry can stand for several identical creatures.
_Avoid_: Retainer, henchman (one kind of Hireling), employee

**Hireling Category**:
What kind of Hireling a creature is: Henchman, Mercenary, Specialist or Follower. Every Hireling has exactly one.
_Avoid_: Hireling type, class

**Henchman**:
A Hireling who joins its Employer as a companion and shares the dangers of their adventures, dungeons included. An Employer is expected to have no more than 4 plus their CHA modifier, though the Judge can allow more.
_Avoid_: Sidekick; using it for every kind of Hireling

**Mercenary**:
A Hireling who soldiers for pay. Mercenaries fight and stand guard as troops, not as members of an adventuring party.
_Avoid_: Soldier, guard

**Specialist**:
A Hireling employed for a craft or a field of knowledge, such as an armourer or a sage. Adventuring is not part of the job unless it calls for that expertise.
_Avoid_: Expert, craftsman

**Follower**:
A Hireling who serves as a Henchman does but seeks out the Employer instead of being recruited, once the Employer is of 9th level or higher and has a stronghold. Followers don't count towards the number of Henchmen an Employer can have.
_Avoid_: Henchman, retinue

**Employer**:
The character a Hireling serves. Only characters can be Employers.
_Avoid_: Manager, boss, master

**Leader**:
The character who personally leads a Hireling at the moment, whether or not they are its Employer. Their CHA modifier counts in the Hireling's Morale only while they lead it.
_Avoid_: Employer (the one a Hireling serves), commander

**Loyalty**:
A Hireling's fidelity to its Employer. It is the Base Loyalty plus the Employer's CHA modifier, whatever kind of Hireling it is, plus any Loyalty Modifiers from items, Conditions and spells.
_Avoid_: Morale (confidence in battle)

**Base Loyalty**:
The part of a Hireling's Loyalty that belongs to the Hireling itself. It starts at 0 and takes every permanent change over time.
_Avoid_: Starting loyalty, loyalty score

**Wage**:
What one Hireling is paid per month, in gold pieces. It can be zero or a fraction. A Hireling entry that stands for several creatures costs that much for each.
_Avoid_: Upkeep, salary, pay

### Encounters

**Lair**:
The place where a creature lives and keeps its treasure. Creatures met there come in larger numbers than when met away from it. Not every creature makes one.
_Avoid_: Den, home, nest (a Lair may be called these in its Collective Noun)

**Lair Chance**:
The percent chance that a creature is met in its Lair rather than away from it. It can be left empty, shown as "None", which counts as 0%.
_Avoid_: Lair (on its own it means the place), lair percentage, % in lair

**Dungeon Encounter** / **Wilderness Encounter**:
How many creatures are typically met in a dungeon or in the wilderness, as two Encounter Entries: one for away from their Lair and one for inside it. A creature that makes no Lair has only the first. With neither, the Encounter is "None": the creature is not met in that setting unless the Judge places it there.
_Avoid_: Number appearing, NA, D.E. / W.E. (abbreviations only on the sheet)

**Encounter Entry**:
One of the four ways a creature can be met: in a dungeon or in the wilderness, away from its Lair or inside it. It has a Collective Noun and a Number Encountered, and it exists only when it has a Number Encountered.
_Avoid_: Group (that means combatants sharing initiative), band, party

**Collective Noun**:
What an Encounter Entry's creatures are called together, such as Gang, Warband, Den or Village. It only helps the Judge describe the encounter and lets other entries count it; it has no other effect. It may be left empty.
_Avoid_: Group name, group type

**Number Encountered**:
How many are met for an Encounter Entry: a dice roll or a plain number. On its own it counts creatures. It can instead count another Encounter Entry, as when a Warband is 2d6 Gangs and each Gang is 2d4 orcs; then each of those is rolled in turn and the creatures added up. An entry can never end up counting itself.
_Avoid_: Number appearing, NA, group size

**XP Value**:
How many experience points defeating one such creature is worth. It can be left empty, shown as "—", for creatures worth none.
_Avoid_: XP award, Experience (what a creature has earned itself)

**Treasure Type**:
A label from the rules for what treasure a creature keeps, usually a letter such as J or R. A creature can have several, each optionally with a note (such as "individual" or "in lair") and the table to roll it on. Nothing is rolled or worked out from it automatically.
_Avoid_: Loot, treasure table, Money

### Age and lifespan

**Age Category**:
A stage of a creature's life, from youngest to oldest: Baby, Juvenile, Adolescent, Adult, Middle Aged, Old, Ancient.
_Avoid_: Age band, life stage

**Lifespan**:
The age in years at which a creature enters each Age Category, plus the Maximum age it can live to. Every creature enters Baby at age 0. An **Oviparous** creature spends its Baby category as an egg. A dash in place of an Age Category means the creature never shows that age: it stays youthful until it reaches its Maximum. A creature with an **Indefinite** Lifespan does not age at all.
_Avoid_: Age, life expectancy

### Training and value

**Training Period**:
How long it takes to train a creature, in months. A creature without one cannot be trained.
_Avoid_: Training time

**Training Modifier**:
How many tricks a trained creature learns beyond or below the usual four. A Sapient creature has none, because it can learn any number of tricks.
_Avoid_: Trick bonus

**Untrained Value**:
What an untrained creature is worth, in gold pieces, at each of three Age Categories: Baby, Juvenile and Adult. A dash means it is worthless or cannot be bought at that age.
_Avoid_: Price, cost

**Trained Value**:
What a trained creature is worth, in gold pieces, usually for one Role. A creature can have several. A dash means it is worthless or cannot be bought trained.
_Avoid_: Trained price

**Role**:
The job a creature is trained for, such as a war mount or guard animal. Free text that may be left empty; the rules name some Roles but the list is open.
_Avoid_: Training type, job

### Encumbrance

**Encumbrance**:
How much a creature is carrying, in stone, counted in sixths of a stone. It is the weight of its Physical Items and its Carried Money. The more it carries, the slower it moves.
_Avoid_: Load (on its own), carried weight

**Normal Load**:
The most Encumbrance a creature can carry at full speed. Every creature has one. A character's is 5 stone unless a house rule changes it. It is a property of the creature itself, not of anything it carries.
_Avoid_: Base load, carrying capacity

**Maximum Load**:
The most Encumbrance a creature can carry and still move. Most creatures can carry twice their Normal Load; Humanoids four times. Strength adjusts it: by the Strength modifier times a tenth of the Normal Load, or for Humanoids times a fifth, rounded to the nearest stone with halves rounded towards zero. A character with the usual 5 stone Normal Load thus adds its Strength modifier in stone. Above it the creature cannot move.
_Avoid_: Max encumbrance, overload

**Encumbrance Level**:
How weighed down a creature is, which sets how fast it moves: Unencumbered (full speed), Low Encumbrance (three-quarters), Medium Encumbrance (half), High Encumbrance (one-quarter) or Overburdened (cannot move). Only Humanoids pass through all five; other creatures go straight from Unencumbered to Medium Encumbrance to Overburdened. Characters, and monsters whose only Creature Type is Humanoid, reach Low Encumbrance at 1.4 times their Normal Load rather than one and a half times (docs/adr/0004, docs/adr/0009). With a character's usual 5 stone that gives 5, 7, 10 and 20 stone plus their Strength modifier. A Humanoid monster with other Creature Types as well reaches it at one and a half times.
_Avoid_: Encumbrance band, load band, encumbrance (on its own it means the weight carried)

### Movement

**Movement Mode**:
A way a creature can move: Walking, Burrowing, Climbing, Flying, Flying (Hover), Swimming or Webcrawling. A creature has a Speed in each; a Speed of 0 means it cannot move that way. A new creature walks at 120 and has no other Movement Mode. Climbing as a Movement Mode means climbing unimpeded across walls and ceilings, which few creatures can do. A creature that is only Flying cannot stay still in the air or cast spells while flying; Flying (Hover) means it can do both.
_Avoid_: Movement category, movement action (Foundry's token term), movement type

**Speed**:
How far a creature moves in one Movement Mode in a turn of exploration, in feet. It is the one movement figure entered for a creature, as its stat block gives it; every other speed follows from it. A creature that is not Humanoid moves faster or slower by its DEX modifier: 10 feet per point for every 120 feet of its Speed in that Movement Mode, rounded down and never below 0. A stat block assumes average Dexterity, so its Speed is the one before this adjustment. Encumbrance then slows it. Shown on sheets as Exploration Speed.
_Avoid_: Movement rate, base movement, move, encounter speed

**Combat Speed**:
How far a creature moves in one Movement Mode in a combat round, in feet: a third of its Speed.
_Avoid_: Encounter speed (that is Speed), encounter movement

**Running Speed**:
How far a creature moves in one Movement Mode in a combat round when it runs or charges, in feet: the same number as its Speed.
_Avoid_: Charge speed, sprint

**Expedition Speed**:
How far a creature travels in one Movement Mode in a day, in miles: a fifth of its Speed before the DEX adjustment. A creature that is not Humanoid is limited by stamina as well as agility, so it travels farther or less far by the lower of its DEX and CON modifiers: 2 miles per point for every 120 feet of that Speed. Encumbrance then slows the result. A light horse with Speed 240, DEX +3 and CON +1 thus travels 48 + 4 = 52 miles a day.
_Avoid_: Overland speed, travel speed

**Spelunking Speed**:
How far a creature climbs in a combat round using the rules for Caving and Spelunking, with Climbing throws, in feet: a third of its Walking Combat Speed. Any creature can try it. It is not the Climbing Movement Mode, which needs no throws and is far rarer.
_Avoid_: Climb speed, climbing speed (both mean the Climbing Movement Mode)

**Sneaking Speed**:
How far a creature moves in a combat round while sneaking, in feet: half its Walking Combat Speed.
_Avoid_: Stealth speed

### Senses

**Sense**:
A way a creature perceives its surroundings. Senses come in two families: Visual Senses and Other Senses. A creature can have several of each, each switched on or off, and each with an optional range in whole feet. A Sense with no range reaches as far as the creature can perceive; it is written plainly, such as "Lightless Vision", while one with a range is written with it, such as "Lightless Vision (60')". The system records Senses but applies no rules for them.
_Avoid_: Detection mode, perception

**Visual Sense**:
A way a creature sees, or does not: Standard, Acute Vision, Blind, Lightless Vision, Night Vision or Shadowy Senses. A new creature has only Standard. Visual Senses are listed under the heading Vision.
_Avoid_: Vision Mode, Sight, Detection Mode (all Foundry's terms for token vision on the canvas); Vision Type, Vision Kind

**Standard** (Visual Sense):
Ordinary sight, as most creatures have it.
_Avoid_: Normal vision

**Blind** (Visual Sense):
The creature has no eyes and no sight at all, so it relies on its Other Senses. It is innate and permanent, unlike the Blinded Condition, and neither gives the other.
_Avoid_: Blinded (that is the Condition)

**Other Sense**:
A special Sense that is not sight: Acute Hearing, Acute Olfaction, Echolocation or one of the four kinds of Mechanoreception. Ordinary hearing, smell and touch are not Other Senses, so a new creature has none. Other Senses are listed under the heading Other Senses.
_Avoid_: Non-visual sense, Special Sense

**Mechanoreception** (Other Sense):
Sensing vibration through a medium. It comes in four kinds, by medium: Aerial (air), Aquatic (water), Terrestrial (ground) and Webbed (web). A creature can have several kinds, and each kind counts as its own Other Sense.
_Avoid_: Tremorsense, vibration sense

### Inventory

**Physical Item**:
Equipment a character can own, carry and weigh: gear, clothing, weapons and armour. Money is not a Physical Item.
_Avoid_: Gear (gear is one kind of Physical Item)

**Quantity**:
How many identical objects one inventory entry stands for, such as 20 arrows or 6 torches. Every Physical Item and every Money entry has one. Weight and value scale with it. It can be zero, as when the last torch is used up, and the entry stays in the inventory. For Money, Quantity is the Carried coins only; the Money total is Carried plus Banked.
_Avoid_: Count, amount, stack size

**Money**:
Coins of one denomination, such as gold or copper pieces. Each kind has a value in copper pieces and is split into a Carried part and a Banked part. Two entries are the same kind of coin when both their name and their value match, so a temple crown worth as much as a gold piece is still its own kind.
_Avoid_: Treasure (treasure includes things that are not coins)

**Carried**:
The part of a Money entry the character has on them. Only Carried coins add encumbrance.
_Avoid_: On hand, on person

**Banked**:
The part of a Money entry held at a bank or in storage, away from the character. It adds no encumbrance.
_Avoid_: Stored, saved

**Bundle**:
A ready-made package of Physical Items and Money with a Quantity for each, such as a starting kit. Dropping it on a character gives them its contents.
_Avoid_: Kit, pack

**Item Tag**:
A short label that sums up one fact about an item, such as its range or a special property. Most follow from the item's own data.
_Avoid_: Label, keyword

**Custom Tag** (Item Tag):
An Item Tag the user writes on a weapon. It has no effect on the rules.
_Avoid_: Manual tag
