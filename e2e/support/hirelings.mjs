/* global DataTransfer, DragEvent, game */
import { readStored } from "./stored-data.mjs";

/**
 * An actor's stored Hireling data.
 * @param {import("@playwright/test").Page} page
 * @param {string} actorId
 * @returns {Promise<object>}
 */
export const storedRetainer = async (page, actorId) => (await readStored(page, "Actor", actorId)).system.retainer;

/**
 * Hire one actor for another, and wait until it is done.
 * @param {import("@playwright/test").Page} page
 * @param {string} employerId
 * @param {string} hirelingId
 * @returns {Promise<void>}
 */
export const hire = (page, employerId, hirelingId) =>
  page.evaluate(
    ([employerId, hirelingId]) => game.actors.get(employerId).addHenchman(hirelingId),
    [employerId, hirelingId],
  );

/**
 * Start a hire that opens a dialog, without waiting for the answer.
 * @param {import("@playwright/test").Page} page
 * @param {string} employerId
 * @param {string} hirelingId
 * @returns {Promise<void>}
 */
export const startHire = (page, employerId, hirelingId) =>
  page.evaluate(
    ([employerId, hirelingId]) => {
      void game.actors.get(employerId).addHenchman(hirelingId);
    },
    [employerId, hirelingId],
  );

/**
 * Locator for the error notifications that contain a text.
 * @param {import("@playwright/test").Page} page
 * @param {string} text
 * @returns {import("@playwright/test").Locator}
 */
export const errorMessage = (page, text) =>
  page.locator("#notifications .notification.error").filter({ hasText: text });

/**
 * Drop an actor on another actor's open sheet, and wait until the sheet has received it. What the sheet then does,
 * such as asking or hiring, can still be running.
 * @param {import("@playwright/test").Page} page
 * @param {string} targetId  Id of the actor whose sheet is open
 * @param {string} uuid  UUID of the dropped actor
 * @returns {Promise<void>}
 */
export const dropActor = (page, targetId, uuid) =>
  page.evaluate(
    async ([targetId, uuid]) => {
      const { sheet } = game.actors.get(targetId);
      const dataTransfer = new DataTransfer();
      dataTransfer.setData("text/plain", JSON.stringify({ type: "Actor", uuid }));
      const received = new Promise((resolve) => {
        const original = sheet._onDropActor;
        sheet._onDropActor = function (...args) {
          delete sheet._onDropActor;
          const result = original.apply(this, args);
          resolve();
          return result;
        };
      });
      sheet.element.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer }));
      await received;
    },
    [targetId, uuid],
  );
