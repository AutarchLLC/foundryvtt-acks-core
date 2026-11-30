/* global foundry */
import { INTELLIGENCE, INTELLIGENCE_CHOICES } from "../../../constants.mjs";

/**
 * A non-negative number that may be null, the stat block's dash. Decimals allowed.
 * @param {number|null} [initial=null]
 * @return {NumberField}
 */
function dashableNumber(initial = null) {
  const { NumberField } = foundry.data.fields;
  return new NumberField({ required: true, nullable: true, min: 0, initial });
}

/**
 * Secondary characteristics of a monster, stored as the stat block prints them. Nothing is derived from them.
 * A null in a nullable field is the stat block's dash (or "None").
 * @return {{intelligence, carnivore, supplyCost, battleRating, training, lifespan, untrainedValue, trainedValues}}
 */
export function secondaryCharacteristicsFields() {
  const { ArrayField, BooleanField, NumberField, SchemaField, StringField } = foundry.data.fields;

  return {
    intelligence: new StringField({
      required: true,
      blank: false,
      choices: INTELLIGENCE_CHOICES,
      initial: INTELLIGENCE.BESTIAL,
    }),
    carnivore: new BooleanField({ required: true, initial: false }),
    // gp per week of a military campaign
    supplyCost: new NumberField({ required: true, nullable: false, min: 0, initial: 0 }),
    battleRating: new NumberField({ required: true, nullable: false, min: 0, initial: 0 }),
    training: new SchemaField({
      // whole months; null = untrainable, and then the modifier is ignored
      period: new NumberField({ required: true, nullable: true, integer: true, min: 1, initial: 1 }),
      // tricks beyond or below the usual four; null = none (Sapient creatures)
      modifier: new NumberField({ required: true, nullable: true, integer: true, initial: 0 }),
    }),
    // Ages in years at which each Age Category starts. Baby always starts at 0, so it is not stored.
    lifespan: new SchemaField({
      // does not age at all; the stored ages are kept but ignored
      indefinite: new BooleanField({ required: true, initial: false }),
      // spends its Baby category as an egg: the stat block shows E instead of 0
      oviparous: new BooleanField({ required: true, initial: false }),
      juvenile: dashableNumber(),
      adolescent: dashableNumber(),
      adult: dashableNumber(),
      middleAged: dashableNumber(),
      old: dashableNumber(),
      ancient: dashableNumber(),
      maximum: dashableNumber(),
    }),
    // gp; null = worthless or cannot be bought at that age
    untrainedValue: new SchemaField({
      baby: dashableNumber(),
      juvenile: dashableNumber(),
      adult: dashableNumber(),
    }),
    trainedValues: new ArrayField(
      new SchemaField({
        // gp; null = worthless or cannot be bought trained
        value: dashableNumber(),
        role: new StringField({ required: true, nullable: true, blank: true, initial: null }),
      }),
      { required: true, initial: [] },
    ),
  };
}
