/* global foundry, game */
import { OTHER_SENSE_CHOICES, VISUAL_SENSE, VISUAL_SENSE_CHOICES } from "../../../constants.mjs";
import SenseRangeField from "../fields/sense-range-field.mjs";

/**
 * Build the schema of one family of Senses: for every Sense, whether the creature has it and its range.
 * Active Effects can change both, e.g. `system.senses.vision.nightVision.enabled`.
 * @param {Record<string, string>} choices  Localisation key of each Sense, by key, in sheet order
 * @param {string[]} [enabled=[]]  Keys of the Senses a new creature has
 * @return {foundry.data.fields.SchemaField}
 */
function senseFamilyField(choices, enabled = []) {
  const { BooleanField, SchemaField } = foundry.data.fields;
  return new SchemaField(
    Object.fromEntries(
      Object.entries(choices).map(([key, label]) => [
        key,
        new SchemaField(
          {
            enabled: new BooleanField({ required: true, initial: enabled.includes(key) }),
            range: new SenseRangeField(),
          },
          { label },
        ),
      ]),
    ),
  );
}

/**
 * Build the `senses` field: the creature's Visual Senses (`senses.vision`), Standard only by default, and its Other
 * Senses (`senses.other`), none by default.
 * @return {{senses: foundry.data.fields.SchemaField}}
 */
export function sensesField() {
  const { SchemaField } = foundry.data.fields;
  return {
    senses: new SchemaField({
      vision: senseFamilyField(VISUAL_SENSE_CHOICES, [VISUAL_SENSE.STANDARD]),
      other: senseFamilyField(OTHER_SENSE_CHOICES),
    }),
  };
}

/**
 * Display label of one Sense: "Lightless Vision" when unlimited, "Lightless Vision (60')" with a range.
 * @param {string} labelKey  Localisation key of the Sense
 * @param {number|null} range  Range in feet, `null` for unlimited
 * @return {string}
 */
export function senseLabel(labelKey, range) {
  const label = game.i18n.localize(labelKey);
  return range ? `${label} (${range}')` : label;
}
