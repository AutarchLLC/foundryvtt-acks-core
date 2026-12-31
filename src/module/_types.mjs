/**
 * @typedef {Record<string, DataField>} DataSchema
 */

/**
 * @typedef {DataSchema} ItemDescriptionDataSchema
 * @property {HTMLField} description item description
 */

/**
 * @typedef {DataSchema} ItemPhysicalDataSchema
 * @property {NumberField} cost item cost (in GP?)
 * @property {NumberField} weight old weight handling?
 * @property {NumberField} weight6 weight in 1/6 stone
 */

/**
 * @typedef DragDropConfiguration
 * @property {string|null} [dragSelector=null]  The CSS selector used to target draggable elements.
 * @property {string|null} [dropSelector=null]  The CSS selector used to target viable drop targets.
 * @property {Record<"dragstart"|"drop", (selector: string) => boolean>} [permissions]
 *                                         Permission tests for each action
 * @property {Record<
 *  "dragstart"|"dragover"|"drop"|"dragenter"|"dragleave"|"dragend",
 *  (event: DragEvent) => void
 * >} [callbacks]                         Callback functions for each action
 */

/**
 * What the caller of a roll method can ask for. Shared by all roll methods of actors and items.
 * @typedef {Object} TRollOptions
 * @property {boolean} [skipDialog=false] - Roll without the dialog
 * @property {(TNumValueWithLabel|TStringValueWithLabel)[]} [modifiers] - Extra modifiers, listed in the breakdown
 * @property {number} [targetValue] - Replaces the Target Value; for Throws only
 * @property {string} [messageMode] - A key of CONFIG.ChatMessage.modes; the user's current mode by default
 * @property {boolean} [createMessage=true] - False rolls and returns the outcome without posting it to chat
 */

/**
 * A simple roll before it is made, as `describeRoll` prepares it.
 * @typedef {Object} TRollDescription
 * @property {string} title - Title of the dialog and the chat card
 * @property {ModifiedFormula} formula - Dice formula and the modifiers added to it
 * @property {TStringValueWithLabel[]} includedModifiers - Modifiers already in the base formula, only listed
 * @property {ROLL_TYPE} type - Success rule
 * @property {?number} targetValue - What the total is compared with
 * @property {?{success: string, failure: string}} outcomeLabels - Localisation keys that replace "Success" and "Failure"
 * @property {?Record<number, string>} table - Results by the lowest total that gives them
 * @property {?number} minimum - The outcome's total is at least this
 * @property {string} hint - Explains the roll in the dialog
 * @property {string} img - Image on the card
 * @property {object} data - Roll data for `@` references
 * @property {object} speaker - Who rolls, as `ChatMessage.getSpeaker` takes it
 * @property {string} messageMode - Chat message mode
 */

/**
 * What every roll method returns.
 * @typedef {Object} TRollOutcome
 * @property {Roll} roll - The evaluated roll
 * @property {number} total - The total that counts: the roll's own, unless a minimum raises it
 * @property {?number} targetValue - What the total was compared with; null for a roll that can't succeed or fail
 * @property {?boolean} isSuccess - Null for a roll that can't succeed or fail
 * @property {?string} [tableResult] - The matched table result; null for a roll without a table
 * @property {?ChatMessage} message - The posted message; null when none was posted
 */

/**
 * How a Throw resolved.
 * @typedef {Object} TThrowResolution
 * @property {?number} naturalRoll - Unmodified result of the first die
 * @property {boolean} isSuccess
 * @property {boolean} isAutomaticSuccess - Decided by an unmodified 20
 * @property {boolean} isAutomaticFailure - Decided by an unmodified 1
 */

/**
 * A chat message with rolls, as the shared message writer takes it.
 * @typedef {Object} TRollMessage
 * @property {string} template - Path of the card's template
 * @property {object} context - Template context
 * @property {Roll[]} rolls - Every evaluated roll on the card
 * @property {object} speaker - Who rolls, as `ChatMessage.getSpeaker` takes it
 * @property {string} messageMode - A key of CONFIG.ChatMessage.modes
 * @property {boolean} [isSecret=false] - Whether users who don't receive a whispered roll don't learn of it at all
 */

/**
 * @typedef {Object} TItemTag
 * @property {string} label
 * @property {string} [icon]
 */

/**
 * @typedef {TRollOptions} TAttackThrowData
 * @property {?AcksItem} [item=null] - The item being used for the attack; without one no damage is rolled
 * @property {?ATTACK_TYPE} [attackType=null] - Initially selected attack type; the first available one if not set
 */

/**
 * A roll formula with its data, ready for `new Roll(spec.formula, spec.data)`.
 * @typedef {Object} TRollSpec
 * @property {string} formula - Full roll formula, e.g. "1d20 + 1 - 2"
 * @property {object} data - Roll data used to resolve `@` references in the formula
 * @property {TStringValueWithLabel[]} modifiers - Non-zero modifiers included in the formula, for display
 */

/**
 * @typedef {TRollSpec} TAttackThrowRollSpec
 * @property {number} targetValue - The roll must meet or beat this value to hit (attack throw + target's AC)
 */

/**
 * Choices the player makes in the Attack Throw dialog.
 * @typedef {Object} TAttackThrowChoices
 * @property {ATTACK_TYPE} attackType - Melee, missile or thrown
 * @property {?DAMAGE_MODE} damageMode - Base or alternate damage formula; null without a weapon
 * @property {?ATTACK_RANGE} range - Range band for missile and thrown attacks; null otherwise
 * @property {ATTACK_DIRECTION} direction - Direction the attack comes from (front, flank / rear, backstab / ambush)
 * @property {boolean} subjacent - Whether the target is subjacent (below the attacker)
 * @property {string} situational - Situational modifier formula, e.g. "+2" or "-1d4"
 * @property {string} messageMode - Chat message mode, a key of CONFIG.ChatMessage.modes
 */

/**
 * Options available to the attacker for a given attack type.
 * @typedef {Object} TAttackOptions
 * @property {ATTACK_TYPE[]} attackTypes
 * @property {DAMAGE_MODE[]} damageModes - Empty without a weapon
 * @property {ATTACK_RANGE[]} ranges - Empty for melee attacks
 * @property {ATTACK_DIRECTION[]} directions - Backstab / ambush only in melee or at short range
 */

/**
 * House rules for attack throws.
 * @typedef {Object} TAttackHouseRules
 * @property {boolean} [exploding20s=false] - An unmodified 20 rolls again, and is not an automatic hit (JJ 392)
 * @property {boolean} [criticalHits=false] - A hit by 10 or more doubles the damage dice (JJ 391)
 */

/**
 * @typedef {TRollOptions} TAttackThrowBuildOptions
 * @property {TAttackHouseRules} [houseRules={}] - None by default
 */

/**
 * An attack throw before any dice are rolled.
 * @typedef {TAttackThrowChoices} TAttackThrowDescription
 * @property {?TokenDocument} target - Token being attacked
 * @property {TAttackHouseRules} houseRules - House rules the attack is made with
 * @property {boolean} isTargetValueGiven - Whether the caller replaced the target value, so it doesn't include the AC
 * @property {TAttackThrowRollSpec} attack - Attack throw
 * @property {?TDamageRollSpec} damage - Damage roll; null without a weapon or damage formula
 */

/**
 * How an attack throw resolved.
 * @typedef {Object} TAttackThrowResolution
 * @property {?number} naturalRoll - Unmodified d20 result
 * @property {boolean} isHit - Whether the attack hit
 * @property {boolean} isCritical - Whether the hit is a critical hit (doubles damage dice)
 * @property {boolean} isAutomaticHit - Hit because of an unmodified 20 (not with Exploding 20s)
 * @property {boolean} isAutomaticMiss - Missed because of an unmodified 1
 */

/**
 * An attack throw with its rolls and resolution. `isSuccess` tells whether it hit.
 * @typedef {TRollOutcome} TAttackThrowOutcome
 * @property {TAttackThrowDescription} description - Attack throw details the rolls were made from
 * @property {TAttackThrowResolution} resolution - Hit, miss or critical hit
 * @property {?Roll} damageRoll - Evaluated damage roll; null on a miss, or without a weapon or damage formula
 * @property {?number} damageTotal - Damage dealt: the damage roll total, but at least 1; null without a damage roll
 */

/**
 * @typedef {Object} TTargetLabels
 * @property {string} target - e.g. "Target: Goblin (AC 4)" or "No target (AC 0)"
 * @property {string} targetValue - e.g. "Hits on 14+" or "Hits on 10 + AC"
 */

/**
 * @typedef {TRollSpec} TDamageRollSpec
 * @property {DAMAGE_TYPE[]} types - Damage types dealt
 * @property {boolean} extraordinary - Whether the damage is extraordinary
 */

/**
 * @typedef {ApplicationConfiguration} TAttackThrowDialogConfiguration
 * @property {AcksActor} actor - Attacker
 * @property {?AcksItem} [item=null] - Item used to attack
 * @property {?TokenDocument} [target=null] - Token being attacked
 * @property {Partial<TAttackThrowChoices>} [choices={}] - Initially selected choices
 * @property {TAttackThrowBuildOptions} [rollOptions={}] - Extra modifiers, target value and house rules
 */

/**
 * @typedef {Object} TItemRollOptions
 * @property {boolean} [skipDialog=undefined] - Whether to skip the roll dialog and roll immediately
 */

/**
 * @typedef {Object} TChatSpeakerData
 * @property {string} [actor] - The _id of the Actor who generated this message
 * @property {string} [alias] - An overridden alias name used instead of the Actor or Token name
 * @property {string} [scene] - The _id of the Scene where this message was created
 * @property {string} [token] - The _id of the Token who generated this message
 */

/**
 * @typedef {Object} TChatMessageData
 * @property {boolean} [blind=false] - Is this message sent blindly where the creating User cannot see it?
 * @property {string} [content] - The HTML content of this chat message
 * @property {boolean} [emote=false] - Is this message styled as an emote?
 * @property {DocumentFlags} [flags] - An object of optional key/value flags
 * @property {string} [flavor=""] - An optional flavor text message which summarizes this message
 * @property {string[]} [rolls=[]] - Serialized content of any Roll instances attached to the ChatMessage
 * @property {string} [sound=""] - The URL of an audio file which plays when this message is received
 * @property {TChatSpeakerData} [speaker] - A ChatSpeakerData object which describes the origin of the ChatMessage
 * @property {ChatMessageStyle} [style] - The message style from CONST.CHAT_MESSAGE_STYLES
 * @property {Object} [system] - Data for a ChatMessage subtype, defined by a System or Module
 * @property {string} [title=""] - An optional title used if the message is popped-out
 * @property {string} [type="base"] - The type of this chat message, in BaseChatMessage.metadata.types
 * @property {string} [author] - The _id of the User document who generated this message
 * @property {string[]} [whisper] - An array of User _id values to whom this message is privately whispered
 */

/**
 * @typedef {Object} TChatMessageHookChatData
 * @property {ChatSpeakerData} speaker - The identified speaker data, see foundry.documents.ChatMessage.getSpeaker
 * @property {string} user - The id of the User sending the message
 * @see https://foundryvtt.com/api/classes/foundry.documents.ChatMessage.html#getspeaker
 * @see https://foundryvtt.com/api/functions/hookEvents.chatMessage.html
 */

/**
 * @callback ChatCommandCallback
 * Called in the context of a ChatLog instance.
 * @param {string} command - The matched command name.
 * @param {RegExpMatchArray|RegExpMatchArray[]|string[]} match - The regex match result.
 * @param {object} chatData - Chat message data.
 * @param {object} createOptions - Options passed to ChatMessage.create.
 * @returns {Promise<false|void>} - Return false to prevent message creation.
 */

/**
 * @typedef {Object} ChatCommandPattern
 * @property {RegExp} rgx - The regular expression pattern used to match this command.
 * @property {ChatCommandCallback} fn - The processing function invoked when this command is matched.
 * @property {keyof CONFIG.ChatMessage.modes} [mode] - A chat message mode to enforce for this command. Otherwise,
 * the default message mode is applied.
 * @property {boolean} [isRoll=false] - Is this command related to rolling dice?
 * @property {boolean} [isMultiline=false] - Can this command be processed over multiple lines?
 */

/**
 * @typedef {Object} TNumValueWithLabel
 * @property {string} label - The human-readable label for this value.
 * @property {number} value - The underlying value.
 */

/**
 * @typedef {Object} TStringValueWithLabel
 * @property {string} label - The human-readable label for this value.
 * @property {string} value - The underlying value.
 */

/**
 * @callback TDialogV2ButtonCallback
 * @param {PointerEvent | SubmitEvent} event - The button click event, or a form submission event if the dialog
 * was submitted via keyboard.
 * @param {HTMLButtonElement} button - If the form was submitted via keyboard, this will be the default button,
 * otherwise the button that was clicked.
 * @param {foundry.applications.api.DialogV2} dialog - The DialogV2 instance.
 * @returns {Promise<any>}
 */

/**
 * @typedef {Object} TDialogV2Button
 * @property {string} action - The button action identifier.
 * @property {TDialogV2ButtonCallback} [callback] - A function to invoke when the button is clicked. The value returned
 * from this function will be used as the dialog's submitted value. Otherwise, the button's identifier is used.
 * @property {string} [class] - CSS classes to apply to the button.
 * @property {boolean} [default=false] - Whether this button is autofocused.
 * @property {boolean} [disabled=false] - Whether the button is disabled.
 * @property {string} [icon] - FontAwesome icon classes.
 * @property {string} label - The button label. Will be localized.
 * @property {Record<string, string>} [style] - CSS style to apply to the button.
 * @property {string} [tooltip] - The tooltip of the button.
 * @property {string} [type] - The button type.
 */

/**
 * An actor's encumbrance (`system.encumbrance`): the Normal Load plus the values derived from it.
 * @typedef {Object} TEncumbrance
 * @property {number} normalLoad6 - Normal Load in 1/6 stone: a character's is 5 stone unless an Active Effect
 *   changes it; a monster's is stored
 * @property {ENCUMBRANCE_LEVEL} level - Encumbrance Level reached by the Encumbrance
 * @property {number} value - Encumbrance in stone, rounded
 * @property {number} value6 - Encumbrance in 1/6 stone
 * @property {number} max - Maximum Load in stone: 4 × (Humanoid) or 2 × Normal Load, adjusted by STR
 * @property {number} max6 - Maximum Load in 1/6 stone
 * @property {number} pct - Encumbrance as a percentage of the Maximum Load, 0–100
 * @property {boolean} encumbered - Whether the actor is Overburdened (above the Maximum Load)
 * @property {{low: number|null, mid: number|null, high: number|null}} breakpoints - Where Low, Medium and High
 *   Encumbrance begin, as percentages of the Maximum Load; null for a level the actor skips (a non-Humanoid
 *   monster has no Low or High Encumbrance) or that begins at or above its Maximum Load
 */

/**
 * One Creature Type of an actor (`system.creatureTypes[]`), such as "Monstrosity (bestial)".
 * @typedef {Object} TCreatureType
 * @property {CREATURE_TYPE} type - Creature Type key
 * @property {string} subtype - Free-text subtype shown in parentheses, case kept; blank when there is none
 */

/**
 * Attribute modifiers that adjust a creature's speeds; both 0 for a Humanoid.
 * @typedef {Object} TMovementModifiers
 * @property {number} speed - The DEX modifier, which adjusts the Speed in every Movement Mode
 * @property {number} expedition - The lower of the DEX and CON modifiers, which adjusts Expedition Speed
 */

/**
 * One Encounter Entry of a monster (`system.encounter.<setting>.<place>`). It exists only when `number` is filled in.
 * @typedef {Object} TEncounterEntry
 * @property {string} collectiveNoun - What the entry's creatures are called together, such as "Warband"; may be blank
 * @property {string} number - Number Encountered: a dice formula or a plain number; blank when the entry is absent
 * @property {string} entryRef - Key of another entry ("wilderness.outside", …) whose copies `number` counts, or
 *   blank to count creatures
 */

/**
 * A monster's Lair Chance, its XP Value and its Dungeon and Wilderness Encounters (`system.encounter`).
 * @typedef {Object} TEncounter
 * @property {?number} lairChance - Percent chance to be met in the Lair, 0–100; null is "None" (0%)
 * @property {?number} xpValue - What defeating one such creature is worth; null is "—", none
 * @property {{outside: TEncounterEntry, lair: TEncounterEntry}} dungeon
 * @property {{outside: TEncounterEntry, lair: TEncounterEntry}} wilderness
 */

/**
 * One rolled Encounter Entry, with every copy of the entry it counts.
 * @typedef {Object} TEncounterRollNode
 * @property {string} key - Entry key, such as "wilderness.lair"
 * @property {string} name - Collective Noun, or the entry's own name
 * @property {string} formula - The formula rolled
 * @property {number} total - The roll's total: creatures, or copies of the counted entry
 * @property {boolean} countsEntry - Whether the roll counted copies of another entry
 * @property {string} countedName - Name of the counted entry; blank when it counted creatures
 * @property {number} creatures - Creatures in this entry, every copy added up
 * @property {TEncounterRollNode[]} children - One node per rolled copy of the counted entry
 * @property {Roll[]} rolls - This roll and every roll below it
 */

/**
 * An encounter roll before it is made.
 * @typedef {Object} TEncounterRollDescription
 * @property {string} title
 * @property {string} key - Entry to roll, unless the Lair Chance picks the in-Lair one
 * @property {string} [lairKey] - In-Lair entry of the same setting
 * @property {number} [lairChance] - Percent chance to roll the in-Lair entry; without one, the Lair is not checked
 * @property {string} messageMode - Chat message mode
 */

/**
 * A rolled encounter. `roll` is the entry's own roll, and `total` the creatures it comes to.
 * @typedef {TRollOutcome} TEncounterOutcome
 * @property {TEncounterRollNode} node - The rolled entry
 * @property {?{roll: Roll, chance: number, inLair: boolean}} lair - The Lair Chance roll, if one was made
 */

/**
 * A combatant's surprise roll.
 * @typedef {Object} TSurpriseResult
 * @property {AcksActor} actor
 * @property {TRollDescription} description
 * @property {TRollOutcome} outcome - A success is not being surprised
 * @property {boolean} isHidden - Whether players must not learn of the combatant
 * @property {boolean} isSurprised
 */

/**
 * A creature's Hit Dice (`system.hitDice`).
 * @typedef {Object} THitDice
 * @property {number} count - How many Hit Dice, at least 1; 1 for a fractional count
 * @property {number} divisor - N of a fractional count 1/N; 1 for a whole count. Above 1 only with a count of 1
 * @property {string} [countText] - Derived: the count as the rules write it, "3" or "1/2"
 * @property {number} die - Sides of the Hit Die, at least 2; 8 by default
 * @property {number} modifier - Added once to the rolled total
 */

/**
 * A score on an actor sheet that adds modifiers to an editable base: Initiative, Morale or Loyalty.
 * @typedef {Object} TBaseTotalControl
 * @property {string} key - Short name, for element ids and the `data-control` hook
 * @property {string} label - Localisation key of the label
 * @property {string} [labelHint] - Localisation key of the label's tooltip, for a short label
 * @property {string} [action] - Sheet action that rolls with the total, for a label that can roll
 * @property {boolean} rollable - Whether the label rolls
 * @property {boolean} grow - Whether the control takes a share of the free width of its row
 * @property {string} name - Path of the stored base, which the input edits
 * @property {?number} base - The stored base, without what Active Effects change
 * @property {string} placeholder - Shown in an empty base; blank where an empty base means something
 * @property {string} baseHint - Localisation key of the base's tooltip
 * @property {boolean} disabled - Whether the base can't be edited
 * @property {string} total - The signed total; blank when there is none
 * @property {string} totalLabel - Localisation key that names the total
 * @property {string} tooltip - What makes up the total
 */

/**
 * @typedef {Object} TAttackRoutineEntry
 * @property {string|null} itemId - One of the actor's own items, or null for the weapon slot
 * @property {number} count - How many times the routine makes this attack
 */

/**
 * @typedef {Object} TAttackRoutine
 * @property {string} id
 * @property {string} name - Optional name, may be empty
 * @property {TAttackRoutineEntry[]} entries
 */

/**
 * Carried coins of one kind.
 * @typedef {Object} TCoins
 * @property {string} id - Id of the Money entry
 * @property {number} value - What one coin is worth, in copper pieces
 * @property {number} quantity
 */

/**
 * How to pay an exact amount.
 * @typedef {Object} TCoinPayment
 * @property {Map<string, number>} remaining - How many coins of each Money entry are left, by its id
 * @property {string|null} broken - Id of the Money entry one coin of which is broken into change, if any
 * @property {{id: string, quantity: number}[]} change - The coins returned for the broken one, the largest first
 */
