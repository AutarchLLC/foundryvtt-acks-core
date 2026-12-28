export const ITEM_TYPE = Object.freeze({
  ITEM: "item",
  WEAPON: "weapon",
  ARMOR: "armor",
  SPELL: "spell",
  PROFICIENCY: "ability",
  LANGUAGE: "language",
  MONEY: "money",
  BUNDLE: "bundle",
});

/**
 * Item types that are Physical Items: things a character can own, carry and weigh, each with a Quantity.
 * Money is not a Physical Item (see GLOSSARY.md).
 * @type {ReadonlyArray<string>}
 */
export const PHYSICAL_ITEM_TYPES = Object.freeze([ITEM_TYPE.ITEM, ITEM_TYPE.WEAPON, ITEM_TYPE.ARMOR]);

/**
 * Item types that can be an attack in an Attack Routine, in the order the editor offers them.
 * @type {ReadonlyArray<string>}
 */
export const ATTACK_ROUTINE_ITEM_TYPES = Object.freeze([ITEM_TYPE.WEAPON, ITEM_TYPE.PROFICIENCY, ITEM_TYPE.SPELL]);

export const ACTOR_TYPE = Object.freeze({
  PC: "character",
  MONSTER: "monster",
});

export const CORE_PACK_NAME = Object.freeze({
  CLASS_ABILITIES: "acks.acks-class-abilities",
  PROFICIENCIES: "acks.acks-proficiencies",
  EQUIPMENT: "acks.acks-all-equipment",
  ARCANE_SPELLS: "acks.acks-arcane-spells",
  DIVINE_SPELLS: "acks.acks-divine-spells",
  ADVENTURING_EQUIPMENT: "acks.acks-adventuring-equipment",
  MONSTER_ABILITIES: "acks.acks-monster-abilities",
  LANGUAGES: "acks.acks-languages",
  MONSTERS: "acks.acks-monsters",
  TREASURE: "acks.acks-treasure",
  MAPS: "acks.acks-maps",
  CLOTHING: "acks.acks-clothing",
  JOURNALS: "acks.acks-journals",
});

export const DEFAULT_MONSTER_ITEM_OPTIONS = Object.freeze([
  { value: ITEM_TYPE.WEAPON, label: "TYPES.Item.weapon" },
  { value: ITEM_TYPE.ARMOR, label: "TYPES.Item.armor" },
  { value: ITEM_TYPE.PROFICIENCY, label: "TYPES.Item.ability" },
  { value: ITEM_TYPE.ITEM, label: "TYPES.Item.item" },
]);

/** Monster Saving Throw Key*/
export const MSS_KEY = Object.freeze({
  F0: "F0",
  F1: "F1",
  F2_3: "F2_3",
  F4: "F4",
  F5_6: "F5_6",
  F7: "F7",
  F8_9: "F8_9",
  F10: "F10",
  F11_12: "F11_12",
  F13: "F13",
  F14_15: "F14_15",
  F16: "F16",
  F17_18: "F17_18",
  F19: "F19",
  F20_21: "F20_21",
  F22: "F22",
  F23: "F23",
  C1_2: "C1_2",
  C3_4: "C3_4",
  C5_6: "C5_6",
  C7_8: "C7_8",
  C9_10: "C9_10",
  C11_12: "C11_12",
  C13_14: "C13_14",
  T1_2: "T1_2",
  T3_4: "T3_4",
  T5_6: "T5_6",
  T7_8: "T7_8",
  T9_10: "T9_10",
  T11_12: "T11_12",
  T13_14: "T13_14",
  M1_3: "M1_3",
  M4_6: "M4_6",
  M7_9: "M7_9",
  M10_12: "M10_12",
  M13_14: "M13_14",
  D1: "D1",
  D2_3: "D2_3",
  D4: "D4",
  D5_6: "D5_6",
  D7: "D7",
  D8_9: "D8_9",
  D10: "D10",
  D11_12: "D11_12",
  D13: "D13",
  E1: "E1",
  E2_3: "E2_3",
  E4: "E4",
  E5_6: "E5_6",
  E7: "E7",
  E8_9: "E8_9",
  E10: "E10",
});

export const MONSTER_SAVES_OPTIONS = Object.freeze([
  { value: MSS_KEY.F0, label: "Fighter, F0" },
  { value: MSS_KEY.F1, label: "Fighter, F1" },
  { value: MSS_KEY.F2_3, label: "Fighter, F2 - F3" },
  { value: MSS_KEY.F4, label: "Fighter, F4" },
  { value: MSS_KEY.F5_6, label: "Fighter, F5 - F6" },
  { value: MSS_KEY.F7, label: "Fighter, F7" },
  { value: MSS_KEY.F8_9, label: "Fighter, F8 - F9" },
  { value: MSS_KEY.F10, label: "Fighter, F10" },
  { value: MSS_KEY.F11_12, label: "Fighter, F11 - F12" },
  { value: MSS_KEY.F13, label: "Fighter, F13" },
  { value: MSS_KEY.F14_15, label: "Fighter, F14 - F15" },
  { value: MSS_KEY.F16, label: "Fighter, F16" },
  { value: MSS_KEY.F17_18, label: "Fighter, F17 - F18" },
  { value: MSS_KEY.F19, label: "Fighter, F19" },
  { value: MSS_KEY.F20_21, label: "Fighter, F20 - F21" },
  { value: MSS_KEY.F22, label: "Fighter, F22" },
  { value: MSS_KEY.F23, label: "Fighter, F23+" },
  { value: MSS_KEY.C1_2, label: "Crusader, C1 - C2" },
  { value: MSS_KEY.C3_4, label: "Crusader, C3 - C4" },
  { value: MSS_KEY.C5_6, label: "Crusader, C5 - C6" },
  { value: MSS_KEY.C7_8, label: "Crusader, C7 - C8" },
  { value: MSS_KEY.C9_10, label: "Crusader, C9 - C10" },
  { value: MSS_KEY.C11_12, label: "Crusader, C11 - C12" },
  { value: MSS_KEY.C13_14, label: "Crusader, C13 - C14" },
  { value: MSS_KEY.T1_2, label: "Thief, T1 - T2" },
  { value: MSS_KEY.T3_4, label: "Thief, T3 - T4" },
  { value: MSS_KEY.T5_6, label: "Thief, T5 - T6" },
  { value: MSS_KEY.T7_8, label: "Thief, T7 - T8" },
  { value: MSS_KEY.T9_10, label: "Thief, T9 - T10" },
  { value: MSS_KEY.T11_12, label: "Thief, T11 - T12" },
  { value: MSS_KEY.T13_14, label: "Thief, T13 - T14" },
  { value: MSS_KEY.M1_3, label: "Mage, M1 - M3" },
  { value: MSS_KEY.M4_6, label: "Mage, M4 - M6" },
  { value: MSS_KEY.M7_9, label: "Mage, M7 - M9" },
  { value: MSS_KEY.M10_12, label: "Mage, M10 - M12" },
  { value: MSS_KEY.M13_14, label: "Mage, M13 - M14" },
  { value: MSS_KEY.D1, label: "Dwarven Vaultguard, D1" },
  { value: MSS_KEY.D2_3, label: "Dwarven Vaultguard, D2 - D3" },
  { value: MSS_KEY.D4, label: "Dwarven Vaultguard, D4" },
  { value: MSS_KEY.D5_6, label: "Dwarven Vaultguard, D5 - D6" },
  { value: MSS_KEY.D7, label: "Dwarven Vaultguard, D7" },
  { value: MSS_KEY.D8_9, label: "Dwarven Vaultguard, D8 - D9" },
  { value: MSS_KEY.D10, label: "Dwarven Vaultguard, D10" },
  { value: MSS_KEY.D11_12, label: "Dwarven Vaultguard, D11 - D12" },
  { value: MSS_KEY.D13, label: "Dwarven Vaultguard, D13" },
  { value: MSS_KEY.E1, label: "Elven Spellsword, E1" },
  { value: MSS_KEY.E2_3, label: "Elven Spellsword, E2 - E3" },
  { value: MSS_KEY.E4, label: "Elven Spellsword, E4" },
  { value: MSS_KEY.E5_6, label: "Elven Spellsword, E5 - E6" },
  { value: MSS_KEY.E7, label: "Elven Spellsword, E7" },
  { value: MSS_KEY.E8_9, label: "Elven Spellsword, E8 - E9" },
  { value: MSS_KEY.E10, label: "Elven Spellsword, E10" },
]);

export const MONSTER_SAVING_THROW_LUT = Object.freeze({
  // Fighter Saving Throws
  [MSS_KEY.F0]: { p: 14, d: 15, b: 16, i: 17, s: 18 },
  [MSS_KEY.F1]: { p: 13, d: 14, b: 15, i: 16, s: 17 },
  [MSS_KEY.F2_3]: { p: 12, d: 13, b: 14, i: 15, s: 16 },
  [MSS_KEY.F4]: { p: 11, d: 12, b: 13, i: 14, s: 15 },
  [MSS_KEY.F5_6]: { p: 10, d: 11, b: 12, i: 13, s: 14 },
  [MSS_KEY.F7]: { p: 9, d: 10, b: 11, i: 12, s: 13 },
  [MSS_KEY.F8_9]: { p: 8, d: 9, b: 10, i: 11, s: 12 },
  [MSS_KEY.F10]: { p: 7, d: 8, b: 9, i: 10, s: 11 },
  [MSS_KEY.F11_12]: { p: 6, d: 7, b: 8, i: 9, s: 10 },
  [MSS_KEY.F13]: { p: 5, d: 6, b: 7, i: 8, s: 9 },
  [MSS_KEY.F14_15]: { p: 4, d: 5, b: 6, i: 7, s: 8 },
  [MSS_KEY.F16]: { p: 3, d: 4, b: 5, i: 6, s: 7 },
  [MSS_KEY.F17_18]: { p: 2, d: 3, b: 4, i: 5, s: 6 },
  [MSS_KEY.F19]: { p: 2, d: 2, b: 3, i: 4, s: 5 },
  [MSS_KEY.F20_21]: { p: 2, d: 2, b: 2, i: 3, s: 4 },
  [MSS_KEY.F22]: { p: 2, d: 2, b: 2, i: 2, s: 3 },
  [MSS_KEY.F23]: { p: 2, d: 2, b: 2, i: 2, s: 2 },
  // Crusader Saving Throws
  [MSS_KEY.C1_2]: { p: 13, d: 10, b: 16, i: 13, s: 15 },
  [MSS_KEY.C3_4]: { p: 12, d: 9, b: 15, i: 12, s: 14 },
  [MSS_KEY.C5_6]: { p: 11, d: 8, b: 14, i: 11, s: 13 },
  [MSS_KEY.C7_8]: { p: 10, d: 7, b: 13, i: 10, s: 12 },
  [MSS_KEY.C9_10]: { p: 9, d: 6, b: 12, i: 9, s: 11 },
  [MSS_KEY.C11_12]: { p: 8, d: 5, b: 11, i: 8, s: 10 },
  [MSS_KEY.C13_14]: { p: 7, d: 4, b: 10, i: 7, s: 9 },
  // Thief Saving Throws
  [MSS_KEY.T1_2]: { p: 13, d: 13, b: 13, i: 14, s: 15 },
  [MSS_KEY.T3_4]: { p: 12, d: 12, b: 12, i: 13, s: 14 },
  [MSS_KEY.T5_6]: { p: 11, d: 11, b: 11, i: 12, s: 13 },
  [MSS_KEY.T7_8]: { p: 10, d: 10, b: 10, i: 11, s: 12 },
  [MSS_KEY.T9_10]: { p: 9, d: 9, b: 9, i: 10, s: 11 },
  [MSS_KEY.T11_12]: { p: 8, d: 8, b: 8, i: 9, s: 10 },
  [MSS_KEY.T13_14]: { p: 7, d: 7, b: 7, i: 8, s: 9 },
  // Mage Saving Throws
  [MSS_KEY.M1_3]: { p: 13, d: 13, b: 15, i: 11, s: 12 },
  [MSS_KEY.M4_6]: { p: 12, d: 12, b: 14, i: 10, s: 11 },
  [MSS_KEY.M7_9]: { p: 11, d: 11, b: 13, i: 9, s: 10 },
  [MSS_KEY.M10_12]: { p: 10, d: 10, b: 12, i: 8, s: 9 },
  [MSS_KEY.M13_14]: { p: 9, d: 9, b: 11, i: 7, s: 8 },
  // Dwarven Vaultguard Saving Throws
  [MSS_KEY.D1]: { p: 9, d: 10, b: 12, i: 12, s: 13 },
  [MSS_KEY.D2_3]: { p: 8, d: 9, b: 11, i: 11, s: 12 },
  [MSS_KEY.D4]: { p: 7, d: 8, b: 10, i: 10, s: 11 },
  [MSS_KEY.D5_6]: { p: 6, d: 7, b: 9, i: 9, s: 10 },
  [MSS_KEY.D7]: { p: 5, d: 6, b: 8, i: 8, s: 9 },
  [MSS_KEY.D8_9]: { p: 4, d: 5, b: 7, i: 7, s: 8 },
  [MSS_KEY.D10]: { p: 3, d: 4, b: 6, i: 6, s: 7 },
  [MSS_KEY.D11_12]: { p: 2, d: 3, b: 5, i: 5, s: 6 },
  [MSS_KEY.D13]: { p: 1, d: 2, b: 4, i: 4, s: 5 },
  // Elven Spellsword Saving Throws
  [MSS_KEY.E1]: { p: 12, d: 14, b: 15, i: 16, s: 16 },
  [MSS_KEY.E2_3]: { p: 11, d: 13, b: 14, i: 15, s: 15 },
  [MSS_KEY.E4]: { p: 10, d: 12, b: 13, i: 14, s: 14 },
  [MSS_KEY.E5_6]: { p: 9, d: 11, b: 12, i: 13, s: 13 },
  [MSS_KEY.E7]: { p: 8, d: 10, b: 11, i: 12, s: 12 },
  [MSS_KEY.E8_9]: { p: 7, d: 9, b: 10, i: 11, s: 11 },
  [MSS_KEY.E10]: { p: 6, d: 8, b: 9, i: 10, s: 10 },
});

/** Keys of the six Attributes, in sheet order (docs/adr/0006: WIL keeps the key `wis`). */
export const ATTRIBUTE_KEYS = Object.freeze(["str", "int", "wis", "dex", "con", "cha"]);

/**
 * Attribute score modifiers, keyed by the lowest score that grants each modifier.
 * Scores below 3 get -3; scores above 25 get +10.
 * Use {@link ActorBaseData.getAttributeModifier} to look a score up.
 */
export const ATTRIBUTE_MODIFIERS = Object.freeze({
  3: -3,
  4: -2,
  6: -1,
  9: 0,
  13: +1,
  16: +2,
  18: +3,
  19: +4,
  20: +5,
  21: +6,
  22: +7,
  23: +8,
  24: +9,
  25: +10,
});

/**
 * Highest average damage of each column of the monster Strength table; attacks averaging more use the last column
 * (2 or less, 3–6, 7–12, 13–24, 25 or more).
 */
export const MONSTER_STRENGTH_DAMAGE_COLUMNS = Object.freeze([2, 6, 12, 24]);

/**
 * Monster Strength table: attack throw and damage modifier by STR score (rows 3 to 18) and the average damage of the
 * attack (columns, see {@link MONSTER_STRENGTH_DAMAGE_COLUMNS}). The 3–6 column equals {@link ATTRIBUTE_MODIFIERS}.
 * Scores outside the table use the 3 or 18 row (docs/adr/0007).
 */
export const MONSTER_STRENGTH_MODIFIERS = Object.freeze({
  3: [-2, -3, -6, -8, -12],
  4: [-1, -2, -5, -7, -10],
  5: [-1, -2, -4, -6, -8],
  6: [0, -1, -3, -4, -6],
  7: [0, -1, -2, -3, -4],
  8: [0, -1, -1, -2, -3],
  9: [0, 0, 0, -1, -2],
  10: [0, 0, 0, 0, 0],
  11: [0, 0, 0, 0, 0],
  12: [0, 0, 0, +1, +2],
  13: [0, +1, +1, +2, +3],
  14: [0, +1, +2, +3, +4],
  15: [0, +1, +3, +4, +6],
  16: [+1, +2, +4, +6, +8],
  17: [+1, +2, +5, +7, +10],
  18: [+2, +3, +6, +8, +12],
});

export const INTERNAL_TABLES_PATH = "systems/acks/ruledata/internal_tables.json";

export const MORTAL_WOUNDS_TREATMENT_TIMING = Object.freeze({
  2: { label: "Treatment within 1 Round (+2)", value: 2 },
  "-3": { label: "Treatment within 1 Turn of Injury (-3)", value: -3 },
  "-5": { label: "Treatment within 1 Hour of Injury (-5)", value: -5 },
  "-8": { label: "Treatment within 1 Day of Injury (-8)", value: -8 },
  "-10": { label: "Treatment more than 1 day after Injury (-10)", value: -10 },
});

export const MORTAL_WOUNDS_SPELL_LEVELS = Object.freeze({
  0: "None (0)",
  1: "1",
  2: "2",
  3: "3",
  4: "4",
  5: "5",
  6: "6",
});

export const HIT_DICE_MODIFIERS = Object.freeze({
  d4: { value: 0, label: "d4 (0)" },
  d6: { value: 2, label: "d6 (2)" },
  d8: { value: 4, label: "d8 (4)" },
  d10: { value: 6, label: "d10 (6)" },
  d12: { value: 8, label: "d12 (8)" },
});

export const MORTAL_WOUNDS_CLASS_LEVELS = Object.freeze({
  0: "Not applicable",
  1: "1 (+0)",
  2: "2 (+1)",
  3: "3 (+2)",
  4: "4 (+2)",
  5: "5 (+2)",
  6: "6 (+3)",
  7: "7 (+4)",
  8: "8 (+4)",
  9: "9 (+4)",
  10: "10 (+5)",
  11: "11 (+6)",
  12: "12 (+6)",
  13: "13 (+6)",
  14: "14 (+7)",
});

export const MORTAL_WOUNDS_HEALING_PROF = Object.freeze({
  0: "None (0)",
  1: "1",
  2: "2",
  3: "3",
});

export const TAMPERING_LIFE_SPAN = Object.freeze({
  2: { label: "Youthful (+2)", value: 2 },
  0: { label: "Adult (0)", value: 0 },
  "-5": { label: "Middle Aged (-5)", value: -5 },
  "-10": { label: "Old (-10)", value: -10 },
  "-20": { label: "Ancient (-20)", value: -20 },
});

export const TAMPERING_SPINE = Object.freeze({
  0: { label: "None (0)", value: 0 },
  "-5": { label: "1 (-5)", value: -5 },
  "-10": { label: "2 (-10)", value: -10 },
});

export const TAMPERING_LIMBS = Object.freeze({
  0: { label: "None (0)", value: 0 },
  "-2": { label: "1 (-2)", value: -2 },
  "-4": { label: "2 (-4)", value: -4 },
  "-6": { label: "3 (-6)", value: -6 },
  "-8": { label: "4 (-8)", value: -8 },
  "-10": { label: "5 (-10)", value: -10 },
  "-12": { label: "6 (-12)", value: -12 },
  "-14": { label: "7 (-14)", value: -14 },
  "-16": { label: "8 (-16)", value: -16 },
});

/**
 * Represents the detection state of one side in an encounter.
 * - `forelos` - Both forewarned AND has line of sight
 * - `fore`    - Forewarned only (heard/smelled, but no direct sight)
 * - `los`     - Line of sight only (spotted, but not forewarned)
 * - `none`    - Neither forewarned nor line of sight
 * @typedef {'forelos' | 'fore' | 'los' | 'none'} SurpriseDetectionState
 */

/**
 * Surprise state for the monster side of an encounter.
 * @typedef {Object} SurpriseMonsterState
 * @property {boolean} canBeSurprised - Whether the monster can be surprised in this scenario
 * @property {number}  modifier       - Modifier applied to the monster's surprise roll
 */

/**
 * Surprise state for the adventurer side of an encounter.
 * @typedef {Object} SurpriseAdventurerState
 * @property {boolean} canBeSurprised - Whether the adventurer can be surprised in this scenario
 * @property {number}  modifier       - Modifier applied to the adventurer's surprise roll
 * @property {boolean} canEvade       - Whether the adventurer can attempt to evade the encounter
 */

/**
 * A single cell in the surprise matrix, describing the outcome for a specific
 * combination of adventurer and monster detection states.
 * @typedef {Object} SurpriseMatrixEntry
 * @property {boolean}               isEncounter  - Whether this combination results in an encounter
 * @property {SurpriseMonsterState}     monster      - Monster surprise data for this combination
 * @property {SurpriseAdventurerState}  adventurer   - Adventurer surprise data for this combination
 * @property {string}                description  - Localization key describing this scenario
 */

/**
 * One row of the surprise matrix, keyed by the monster's {@link SurpriseDetectionState}.
 * @typedef {Record<SurpriseDetectionState, SurpriseMatrixEntry>} SurpriseMatrixRow
 */

/**
 * @typedef {Readonly<Record<SurpriseDetectionState, SurpriseMatrixRow>>} SurpriseMatrixLUT
 */

/**
 * A two-dimensional lookup table for ACKS II surprise mechanics.
 *
 * Usage: `SURPRISE_MATRIX[adventurerDetection][monsterDetection]`
 *
 * The outer key is the **adventurer** party's detection state; the inner key
 * is the **monster** party's detection state. Each cell describes whether an
 * encounter occurs, whether each side can be surprised, applicable modifiers,
 * and whether the adventurers may evade.
 * @type {SurpriseMatrixLUT}
 */
export const SURPRISE_MATRIX = Object.freeze({
  forelos: {
    forelos: {
      isEncounter: true,
      monster: {
        canBeSurprised: false,
        modifier: 0,
      },
      adventurer: {
        canBeSurprised: false,
        modifier: 0,
        canEvade: false,
      },
      description: "ACKS.surprise.forelos.forelos",
    },
    fore: {
      isEncounter: true,
      monster: {
        canBeSurprised: true,
        modifier: 1,
      },
      adventurer: {
        canBeSurprised: false,
        modifier: 0,
        canEvade: true,
      },
      description: "ACKS.surprise.forelos.fore",
    },
    los: {
      isEncounter: true,
      monster: {
        canBeSurprised: true,
        modifier: 0,
      },
      adventurer: {
        canBeSurprised: false,
        modifier: 0,
        canEvade: true,
      },
      description: "ACKS.surprise.forelos.los",
    },
    none: {
      isEncounter: true,
      monster: {
        canBeSurprised: true,
        modifier: -1,
      },
      adventurer: {
        canBeSurprised: false,
        modifier: 0,
        canEvade: true,
      },
      description: "ACKS.surprise.forelos.none",
    },
  },
  fore: {
    forelos: {
      isEncounter: true,
      monster: {
        canBeSurprised: false,
        modifier: 0,
      },
      adventurer: {
        canBeSurprised: true,
        modifier: 1,
        canEvade: false,
      },
      description: "ACKS.surprise.fore.forelos",
    },
    fore: {
      isEncounter: true,
      monster: {
        canBeSurprised: true,
        modifier: 1,
      },
      adventurer: {
        canBeSurprised: true,
        modifier: 1,
        canEvade: true,
      },
      description: "ACKS.surprise.fore.fore",
    },
    los: {
      isEncounter: true,
      monster: {
        canBeSurprised: true,
        modifier: 0,
      },
      adventurer: {
        canBeSurprised: true,
        modifier: 1,
        canEvade: true,
      },
      description: "ACKS.surprise.fore.los",
    },
    none: {
      isEncounter: true,
      monster: {
        canBeSurprised: true,
        modifier: -1,
      },
      adventurer: {
        canBeSurprised: true,
        modifier: 1,
        canEvade: true,
      },
      description: "ACKS.surprise.fore.none",
    },
  },
  los: {
    forelos: {
      isEncounter: true,
      monster: {
        canBeSurprised: false,
        modifier: 0,
      },
      adventurer: {
        canBeSurprised: true,
        modifier: 0,
        canEvade: false,
      },
      description: "ACKS.surprise.los.forelos",
    },
    fore: {
      isEncounter: true,
      monster: {
        canBeSurprised: true,
        modifier: 1,
      },
      adventurer: {
        canBeSurprised: true,
        modifier: 0,
        canEvade: true,
      },
      description: "ACKS.surprise.los.fore",
    },
    los: {
      isEncounter: true,
      monster: {
        canBeSurprised: true,
        modifier: 0,
      },
      adventurer: {
        canBeSurprised: true,
        modifier: 0,
        canEvade: true,
      },
      description: "ACKS.surprise.los.los",
    },
    none: {
      isEncounter: true,
      monster: {
        canBeSurprised: true,
        modifier: -1,
      },
      adventurer: {
        canBeSurprised: true,
        modifier: 0,
        canEvade: true,
      },
      description: "ACKS.surprise.los.none",
    },
  },
  none: {
    forelos: {
      isEncounter: true,
      monster: {
        canBeSurprised: false,
        modifier: 0,
      },
      adventurer: {
        canBeSurprised: true,
        modifier: -1,
        canEvade: false,
      },
      description: "ACKS.surprise.none.forelos",
    },
    fore: {
      isEncounter: true,
      monster: {
        canBeSurprised: true,
        modifier: 1,
      },
      adventurer: {
        canBeSurprised: true,
        modifier: -1,
        canEvade: false,
      },
      description: "ACKS.surprise.none.fore",
    },
    los: {
      isEncounter: true,
      monster: {
        canBeSurprised: true,
        modifier: 0,
      },
      adventurer: {
        canBeSurprised: true,
        modifier: -1,
        canEvade: false,
      },
      description: "ACKS.surprise.none.los",
    },
    none: {
      isEncounter: false,
      monster: {
        canBeSurprised: false,
        modifier: 0,
      },
      adventurer: {
        canBeSurprised: false,
        modifier: 0,
        canEvade: false,
      },
      description: "ACKS.surprise.none.none",
    },
  },
});

export const ROLL_TYPE = Object.freeze({
  // we just want the result of the roll
  RESULT: "result",
  // we try to roll equal or higher than target number
  ABOVE: "above",
  // try to roll less or equal to target number
  BELOW: "below",
  // we try to roll less or equal to target number and less than 20. why?
  CHECK: "check",
  // result of the roll will not be less than 1
  HIT_DICE: "hitdice",
  // result will not be less than 2 and contain details from provided table
  TABLE: "table",
});

export const WEAPON_SIZE = Object.freeze({
  NA: "na",
  TINY: "tiny",
  SMALL: "small",
  MEDIUM: "medium",
  LARGE: "large",
});

export const WEAPON_SIZE_CHOICES = Object.freeze({
  [WEAPON_SIZE.NA]: "ACKS.weapon.size.na",
  [WEAPON_SIZE.TINY]: "ACKS.weapon.size.tiny",
  [WEAPON_SIZE.SMALL]: "ACKS.weapon.size.small",
  [WEAPON_SIZE.MEDIUM]: "ACKS.weapon.size.medium",
  [WEAPON_SIZE.LARGE]: "ACKS.weapon.size.large",
});

export const WEAPON_CATEGORY = Object.freeze({
  BOWS_CROSSBOWS: "bowsCrossbows",
  AXES: "axes",
  BLUDGEONS: "bludgeons",
  SWORDS_DAGGERS: "swordsDaggers",
  SPEARS_POLEARMS: "spearsPolearms",
  NATURAL: "natural",
  OTHER: "other",
});

export const WEAPON_CATEGORY_CHOICES = Object.freeze({
  [WEAPON_CATEGORY.BOWS_CROSSBOWS]: "ACKS.weapon.category.bowsCrossbows",
  [WEAPON_CATEGORY.AXES]: "ACKS.weapon.category.axes",
  [WEAPON_CATEGORY.BLUDGEONS]: "ACKS.weapon.category.bludgeons",
  [WEAPON_CATEGORY.SWORDS_DAGGERS]: "ACKS.weapon.category.swordsDaggers",
  [WEAPON_CATEGORY.SPEARS_POLEARMS]: "ACKS.weapon.category.spearsPolearms",
  [WEAPON_CATEGORY.NATURAL]: "ACKS.weapon.category.natural",
  [WEAPON_CATEGORY.OTHER]: "ACKS.weapon.category.other",
});

export const SAVING_THROW = Object.freeze({
  DEATH: "death",
  IMPLEMENTS: "implements",
  PARALYSIS: "paralysis",
  BLAST: "blast",
  SPELL: "spell",
});

export const SAVING_THROW_CHOICES = Object.freeze({
  [SAVING_THROW.DEATH]: "ACKS.saves.death.long",
  [SAVING_THROW.IMPLEMENTS]: "ACKS.saves.implements.long",
  [SAVING_THROW.PARALYSIS]: "ACKS.saves.paralysis.long",
  [SAVING_THROW.BLAST]: "ACKS.saves.blast.long",
  [SAVING_THROW.SPELL]: "ACKS.saves.spell.long",
});

export const DAMAGE_TYPE = Object.freeze({
  // physical
  ACIDIC: "acidic",
  ARCANE: "arcane",
  BLUDGEONING: "bludgeoning",
  PIERCING: "piercing",
  POISONOUS: "poisonous",
  SLASHING: "slashing",
  // energy
  COLD: "cold",
  ELECTRICAL: "electrical",
  FIRE: "fire",
  LUMINOUS: "luminous",
  NECROTIC: "necrotic",
  SEISMIC: "seismic",

  VARIES_BY_WEAPON: "variesByWeapon",
});

export const DAMAGE_TYPE_CHOICES = Object.freeze({
  [DAMAGE_TYPE.ACIDIC]: "ACKS.damage.type.acidic",
  [DAMAGE_TYPE.ARCANE]: "ACKS.damage.type.arcane",
  [DAMAGE_TYPE.BLUDGEONING]: "ACKS.damage.type.bludgeoning",
  [DAMAGE_TYPE.COLD]: "ACKS.damage.type.cold",
  [DAMAGE_TYPE.ELECTRICAL]: "ACKS.damage.type.electrical",
  [DAMAGE_TYPE.FIRE]: "ACKS.damage.type.fire",
  [DAMAGE_TYPE.LUMINOUS]: "ACKS.damage.type.luminous",
  [DAMAGE_TYPE.NECROTIC]: "ACKS.damage.type.necrotic",
  [DAMAGE_TYPE.PIERCING]: "ACKS.damage.type.piercing",
  [DAMAGE_TYPE.POISONOUS]: "ACKS.damage.type.poisonous",
  [DAMAGE_TYPE.SEISMIC]: "ACKS.damage.type.seismic",
  [DAMAGE_TYPE.SLASHING]: "ACKS.damage.type.slashing",
  [DAMAGE_TYPE.VARIES_BY_WEAPON]: "ACKS.damage.type.variesByWeapon",
});

// CSS classes for the AcksSymbols icon font (see src/styles/icons.css), keyed by damage type.
export const DAMAGE_TYPE_ICON = Object.freeze({
  [DAMAGE_TYPE.ACIDIC]: "acks-icon acks-icon-acidic",
  [DAMAGE_TYPE.ARCANE]: "acks-icon acks-icon-arcane",
  [DAMAGE_TYPE.BLUDGEONING]: "acks-icon acks-icon-bludgeoning",
  [DAMAGE_TYPE.COLD]: "acks-icon acks-icon-cold",
  [DAMAGE_TYPE.ELECTRICAL]: "acks-icon acks-icon-electrical",
  [DAMAGE_TYPE.FIRE]: "acks-icon acks-icon-fire",
  [DAMAGE_TYPE.LUMINOUS]: "acks-icon acks-icon-luminous",
  [DAMAGE_TYPE.NECROTIC]: "acks-icon acks-icon-necrotic",
  [DAMAGE_TYPE.PIERCING]: "acks-icon acks-icon-piercing",
  [DAMAGE_TYPE.POISONOUS]: "acks-icon acks-icon-poisonous",
  [DAMAGE_TYPE.SEISMIC]: "acks-icon acks-icon-seismic",
  [DAMAGE_TYPE.SLASHING]: "acks-icon acks-icon-slashing",
  [DAMAGE_TYPE.VARIES_BY_WEAPON]: "acks-icon acks-icon-varies-by-weapon",
});

/**
 * ACKS II Creature Types. An actor can have several, each at most once.
 * @readonly
 * @enum {string}
 */
export const CREATURE_TYPE = Object.freeze({
  ANIMAL: "animal",
  BEASTMAN: "beastman",
  CONSTRUCT: "construct",
  ENCHANTED_CREATURE: "enchantedCreature",
  GIANT: "giant",
  HUMANOID: "humanoid",
  INCARNATION: "incarnation",
  MONSTROSITY: "monstrosity",
  OOZE: "ooze",
  PLANT: "plant",
  UNDEAD: "undead",
  VERMIN: "vermin",
});

export const CREATURE_TYPE_CHOICES = Object.freeze(
  Object.fromEntries(Object.values(CREATURE_TYPE).map((type) => [type, `ACKS.creatureType.${type}`])),
);

/**
 * Size of a creature, smallest to largest. Separate from {@link WEAPON_SIZE}.
 * @readonly
 * @enum {string}
 */
export const CREATURE_SIZE = Object.freeze({
  SMALL: "small",
  MAN_SIZED: "manSized",
  LARGE: "large",
  HUGE: "huge",
  GIGANTIC: "gigantic",
  COLOSSAL: "colossal",
});

export const CREATURE_SIZE_CHOICES = Object.freeze(
  Object.fromEntries(Object.values(CREATURE_SIZE).map((size) => [size, `ACKS.creatureSize.${size}`])),
);

/**
 * Intelligence of a creature, least to most capable of thought. Not the Intellect Attribute.
 * @readonly
 * @enum {string}
 */
export const INTELLIGENCE = Object.freeze({
  MINDLESS: "mindless",
  BESTIAL: "bestial",
  SEMI_SAPIENT: "semiSapient",
  SAPIENT: "sapient",
});

export const INTELLIGENCE_CHOICES = Object.freeze(
  Object.fromEntries(Object.values(INTELLIGENCE).map((value) => [value, `ACKS.intelligence.${value}`])),
);

/**
 * Alignment: which side of the struggle between civilisation and chaos a creature stands on.
 * @readonly
 * @enum {string}
 */
export const ALIGNMENT = Object.freeze({
  LAWFUL: "lawful",
  NEUTRAL: "neutral",
  CHAOTIC: "chaotic",
});

export const ALIGNMENT_CHOICES = Object.freeze(
  Object.fromEntries(Object.values(ALIGNMENT).map((value) => [value, `ACKS.alignment.${value}`])),
);

/**
 * Hireling Category: what kind of Hireling a creature is. Every Hireling has exactly one.
 * @readonly
 * @enum {string}
 */
export const HIRELING_CATEGORY = Object.freeze({
  HENCHMAN: "henchman",
  FOLLOWER: "follower",
  MERCENARY: "mercenary",
  SPECIALIST: "specialist",
});

export const HIRELING_CATEGORY_CHOICES = Object.freeze(
  Object.fromEntries(Object.values(HIRELING_CATEGORY).map((category) => [category, `ACKS.hireling.${category}`])),
);

/**
 * Where a creature can be encountered: the setting of a Dungeon or Wilderness Encounter.
 * @readonly
 * @enum {string}
 */
export const ENCOUNTER_SETTING = Object.freeze({
  DUNGEON: "dungeon",
  WILDERNESS: "wilderness",
});

/**
 * Whether an Encounter Entry is for creatures met away from their Lair or inside it.
 * @readonly
 * @enum {string}
 */
export const ENCOUNTER_PLACE = Object.freeze({
  OUTSIDE: "outside",
  LAIR: "lair",
});

/**
 * Keys of the four Encounter Entries, `<setting>.<place>`, relative to `system.encounter`.
 * An Encounter Entry's `entryRef` holds one of them.
 * @type {ReadonlyArray<string>}
 */
export const ENCOUNTER_ENTRY_KEYS = Object.freeze(
  Object.values(ENCOUNTER_SETTING).flatMap((setting) =>
    Object.values(ENCOUNTER_PLACE).map((place) => `${setting}.${place}`),
  ),
);

/**
 * Encumbrance Level: how weighed down a creature is, lightest to heaviest. The values are ordered, so rules can
 * compare them: `level >= ENCUMBRANCE_LEVEL.MEDIUM`.
 * @readonly
 * @enum {number}
 */
export const ENCUMBRANCE_LEVEL = Object.freeze({
  UNENCUMBERED: 0,
  LOW: 1,
  MEDIUM: 2,
  HIGH: 3,
  OVERBURDENED: 4,
});

export const ENCUMBRANCE_LEVEL_CHOICES = Object.freeze({
  [ENCUMBRANCE_LEVEL.UNENCUMBERED]: "ACKS.EncumbranceTitle.Unencumbered",
  [ENCUMBRANCE_LEVEL.LOW]: "ACKS.EncumbranceTitle.Low",
  [ENCUMBRANCE_LEVEL.MEDIUM]: "ACKS.EncumbranceTitle.Medium",
  [ENCUMBRANCE_LEVEL.HIGH]: "ACKS.EncumbranceTitle.High",
  [ENCUMBRANCE_LEVEL.OVERBURDENED]: "ACKS.EncumbranceTitle.Overburdened",
});

/**
 * Share of its full speed a creature keeps at each Encumbrance Level.
 * @type {Readonly<Record<ENCUMBRANCE_LEVEL, number>>}
 */
export const ENCUMBRANCE_LEVEL_SPEED = Object.freeze({
  [ENCUMBRANCE_LEVEL.UNENCUMBERED]: 1,
  [ENCUMBRANCE_LEVEL.LOW]: 0.75,
  [ENCUMBRANCE_LEVEL.MEDIUM]: 0.5,
  [ENCUMBRANCE_LEVEL.HIGH]: 0.25,
  [ENCUMBRANCE_LEVEL.OVERBURDENED]: 0,
});

/**
 * Movement Mode: a way a creature can move. A creature has a Speed in each; 0 means it cannot move that way.
 * The keys are in the order sheets list them.
 * @readonly
 * @enum {string}
 */
export const MOVEMENT_MODE = Object.freeze({
  WALKING: "walking",
  BURROWING: "burrowing",
  CLIMBING: "climbing",
  FLYING: "flying",
  HOVERING: "hovering",
  SWIMMING: "swimming",
  WEBCRAWLING: "webcrawling",
});

export const MOVEMENT_MODE_CHOICES = Object.freeze(
  Object.fromEntries(Object.values(MOVEMENT_MODE).map((mode) => [mode, `ACKS.movement.mode.${mode}`])),
);

/** A new creature's Walking Speed, in feet per turn. */
export const DEFAULT_WALKING_SPEED = 120;

/**
 * How Attribute modifiers adjust a non-Humanoid's speeds: per point, the Speed changes by `speedFeet` and the
 * Expedition Speed by `expeditionMiles`, for every `perSpeed` feet of Speed.
 */
export const MOVEMENT_ADJUSTMENT = Object.freeze({ perSpeed: 120, speedFeet: 10, expeditionMiles: 2 });

/** Visual Senses (`system.senses.vision`), in sheet order. */
export const VISUAL_SENSE = Object.freeze({
  STANDARD: "standard",
  ACUTE_VISION: "acuteVision",
  BLIND: "blind",
  LIGHTLESS_VISION: "lightlessVision",
  NIGHT_VISION: "nightVision",
  SHADOWY_SENSES: "shadowySenses",
});

export const VISUAL_SENSE_CHOICES = Object.freeze(
  Object.fromEntries(Object.values(VISUAL_SENSE).map((sense) => [sense, `ACKS.senses.vision.${sense}`])),
);

/** Other Senses (`system.senses.other`), in sheet order. A new creature has none. */
export const OTHER_SENSE = Object.freeze({
  ACUTE_HEARING: "acuteHearing",
  ACUTE_OLFACTION: "acuteOlfaction",
  ECHOLOCATION: "echolocation",
  AERIAL_MECHANORECEPTION: "aerialMechanoreception",
  AQUATIC_MECHANORECEPTION: "aquaticMechanoreception",
  TERRESTRIAL_MECHANORECEPTION: "terrestrialMechanoreception",
  WEBBED_MECHANORECEPTION: "webbedMechanoreception",
});

export const OTHER_SENSE_CHOICES = Object.freeze(
  Object.fromEntries(Object.values(OTHER_SENSE).map((sense) => [sense, `ACKS.senses.other.${sense}`])),
);

// Handlebars partial names.
export const HB_PARTIAL_NAME = Object.freeze({
  ITEM_WEAPON_DESC: "descriptionWeapon",
  CREATURE_TYPES: "creatureTypes",
  STONE_WEIGHT_INPUT: "stoneWeightInput",
  HIT_DICE_INPUT: "hitDiceInput",
  BASE_HEALING_RATE_INPUT: "baseHealingRateInput",
  EMPLOYER_INPUTS: "employerInputs",
  EXPERIENCE_INPUTS: "experienceInputs",
  INITIATIVE_INPUT: "initiativeInput",
  BASE_TOTAL_INPUT: "baseTotalInput",
  ENCOUNTER_NODE: "encounterNode",
  SENSE_FAMILY: "senseFamily",
  ATTACK_ROUTINES: "attackRoutines",
});

/**
 * @readonly
 * @enum {string}
 */
export const ATTACK_TYPE = Object.freeze({
  MELEE: "melee",
  MISSILE: "missile",
  THROWN: "thrown",
});

/**
 * Range band of a missile or thrown attack.
 * @readonly
 * @enum {string}
 */
export const ATTACK_RANGE = Object.freeze({
  SHORT: "short",
  MEDIUM: "medium",
  LONG: "long",
});

/**
 * Attack throw modifier for each range band.
 * @type {Readonly<Record<ATTACK_RANGE, number>>}
 */
export const ATTACK_RANGE_PENALTY = Object.freeze({
  [ATTACK_RANGE.SHORT]: 0,
  [ATTACK_RANGE.MEDIUM]: -2,
  [ATTACK_RANGE.LONG]: -5,
});

/**
 * Direction an attack comes from, relative to the target's facing.
 * @readonly
 * @enum {string}
 */
export const ATTACK_DIRECTION = Object.freeze({
  FRONT: "front",
  FLANK: "flank",
  BACKSTAB: "backstab",
});

/**
 * Attack throw modifier for each attack direction.
 * @type {Readonly<Record<ATTACK_DIRECTION, number>>}
 */
export const ATTACK_DIRECTION_MODIFIER = Object.freeze({
  [ATTACK_DIRECTION.FRONT]: 0,
  [ATTACK_DIRECTION.FLANK]: 2,
  [ATTACK_DIRECTION.BACKSTAB]: 4,
});

/** Attack throw modifier against a subjacent target (one below the attacker). */
export const SUBJACENT_TARGET_MODIFIER = 1;

/**
 * Which weapon damage formula an attack uses: base, or alternate (e.g. two-handed grip).
 * @readonly
 * @enum {string}
 */
export const DAMAGE_MODE = Object.freeze({
  BASE: "base",
  ALTERNATE: "alternate",
});
