/* global foundry */
import { HB_PARTIAL_NAME } from "./constants.mjs";

export const preloadHandlebarsTemplates = async function () {
  const templatePaths = [
    "systems/acks/templates/items/v2/details/details-item.hbs",
    "systems/acks/templates/items/v2/details/details-armor.hbs",
    "systems/acks/templates/items/v2/details/details-language.hbs",
    "systems/acks/templates/items/v2/details/details-money.hbs",
    "systems/acks/templates/items/v2/details/details-ability.hbs",
    "systems/acks/templates/items/v2/details/details-spell.hbs",
    "systems/acks/templates/items/v2/details/details-weapon.hbs",
    "systems/acks/templates/items/v2/details/details-bundle.hbs",
  ];
  await foundry.applications.handlebars.loadTemplates(templatePaths);

  // register and load named partials
  // you can use them like so:
  // {{>attributeScore}}
  await foundry.applications.handlebars.loadTemplates({
    attributeScore: "systems/acks/templates/actors/v2/partials/attribute-score.hbs",
    proficiencyItem: "systems/acks/templates/actors/v2/partials/proficiency-item.hbs",
    hirelingList: "systems/acks/templates/actors/v2/partials/hireling-list.hbs",
    bundleItemList: "systems/acks/templates/items/v2/partials/bundle-item-list.hbs",
    [HB_PARTIAL_NAME.CREATURE_TYPES]: "systems/acks/templates/actors/v2/partials/creature-types.hbs",
    [HB_PARTIAL_NAME.STONE_WEIGHT_INPUT]: "systems/acks/templates/actors/v2/partials/stone-weight-input.hbs",
    [HB_PARTIAL_NAME.HIT_DICE_INPUT]: "systems/acks/templates/actors/v2/partials/hit-dice-input.hbs",
    [HB_PARTIAL_NAME.BASE_HEALING_RATE_INPUT]: "systems/acks/templates/actors/v2/partials/base-healing-rate-input.hbs",
    [HB_PARTIAL_NAME.EMPLOYER_INPUTS]: "systems/acks/templates/actors/v2/partials/employer-inputs.hbs",
    [HB_PARTIAL_NAME.EXPERIENCE_INPUTS]: "systems/acks/templates/actors/v2/partials/experience-inputs.hbs",
    [HB_PARTIAL_NAME.INITIATIVE_INPUT]: "systems/acks/templates/actors/v2/partials/initiative-input.hbs",
    [HB_PARTIAL_NAME.BASE_TOTAL_INPUT]: "systems/acks/templates/actors/v2/partials/base-total-input.hbs",
    [HB_PARTIAL_NAME.SENSE_FAMILY]: "systems/acks/templates/actors/v2/partials/sense-family.hbs",
    [HB_PARTIAL_NAME.ATTACK_ROUTINES]: "systems/acks/templates/actors/v2/partials/attack-routines.hbs",
    [HB_PARTIAL_NAME.ENCOUNTER_NODE]: "systems/acks/templates/chat/partials/encounter-node.hbs",
    [HB_PARTIAL_NAME.ITEM_WEAPON_DESC]: "systems/acks/templates/items/v2/description/description-weapon.hbs",
  });
};
