/* global foundry */

/**
 * Experience: the experience points a creature has earned itself, not what defeating it is worth (its XP Value). See
 * GLOSSARY.md → Experience. Only the defaults differ between actor types.
 * @param {object} [defaults]
 * @param {number} [defaults.next]  Experience needed to reach the next level
 * @param {number} [defaults.share]  Experience Share, percent
 * @return {SchemaField}
 */
export function experienceField({ next = 2000, share = 100 } = {}) {
  const { NumberField, SchemaField } = foundry.data.fields;
  return new SchemaField({
    // Experience Share percentage, configured in Actor Tweaks
    share: new NumberField({ required: true, initial: share }),
    // XP needed to reach next level
    // TODO: can configure both in Tweaks and Sheet. maybe leave only 1 place?
    next: new NumberField({ required: true, initial: next }),
    // current Experience
    value: new NumberField({ required: true, initial: 0 }),
    // Bonus Experience, percentage, configured in Actor Tweaks
    bonus: new NumberField({ required: true, initial: 0 }),
  });
}
