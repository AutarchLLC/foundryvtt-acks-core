/* global Handlebars, game */
import { ENCUMBRANCE_LEVEL_CHOICES } from "./constants.mjs";
import { AcksHtmlUtil } from "./util/html-util.mjs";

export const registerHelpers = async function () {
  Handlebars.registerHelper("readonly", function (value) {
    return value ? "readonly" : "";
  });

  Handlebars.registerHelper("attrIfHasValue", function (attrName, value) {
    if (value === null || value === undefined) {
      return "";
    }
    return new Handlebars.SafeString(`${attrName}="${value}"`);
  });

  Handlebars.registerHelper("mod", function (val) {
    if (val > 0) {
      return `+${val}`;
    } else if (val < 0) {
      return `${val}`;
    } else if (val === 0) {
      return "0";
    } else {
      return "N/A";
    }
  });

  // The value, or a dash when there is none. Zero is a value.
  Handlebars.registerHelper("orDash", function (value) {
    return value === null || value === undefined || value === "" ? "—" : value;
  });

  Handlebars.registerHelper("add", function (lh, rh) {
    return parseInt(lh) + parseInt(rh);
  });

  Handlebars.registerHelper("encumbranceLevelLabel", function (level) {
    return game.i18n.localize(ENCUMBRANCE_LEVEL_CHOICES[level] ?? "");
  });

  Handlebars.registerHelper("tagList", function (tags) {
    return new Handlebars.SafeString(AcksHtmlUtil.createTagListHtml(tags));
  });

  Handlebars.registerHelper("stoneWeight", function (sixths) {
    // Input: number of 1/6-stone units (e.g., 10 → 10/6 stones = 1 4/6)
    // Output: HTML string for nice display (e.g., "1 <sup>4</sup>&frasl;<sub>6</sub>")
    // Assumes non-negative; floors to integer sixths for safety

    sixths = Math.floor(Math.max(0, sixths)); // Handle negatives as 0

    if (sixths === 0) {
      return "0";
    }

    const whole = Math.floor(sixths / 6);
    const rem = sixths % 6;

    if (rem === 0) {
      return `${whole}`;
    }

    const fractionHTML = `<sup>${rem}</sup>&frasl;<sub>6</sub>`;

    return whole > 0 ? new Handlebars.SafeString(`${whole} ${fractionHTML}`) : new Handlebars.SafeString(fractionHTML);
  });
};
