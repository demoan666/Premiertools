/**
 * Premiere Tools — tools/_template/template.js
 * ─────────────────────────────────────────────
 * COPY THIS FOLDER to start a new tool.
 * Steps:
 *   1. Duplicate the _template folder, rename it to your tool name
 *   2. Rename template.js to yourtool.js
 *   3. Fill in the init(), destroy(), and your tool's logic below
 *   4. Add a tool.json alongside this file
 *   5. Register it in /PremierTools/tools-manifest.json
 */

"use strict";

const API = require("../../core/api.js");
const UI  = require("../../core/ui.js");

const TemplateTool = (() => {

  // Per-slot state
  const state = {};

  function getState(slotId) {
    if (!state[slotId]) {
      state[slotId] = {
        // add your tool's state properties here
      };
    }
    return state[slotId];
  }

  /**
   * init() is called once when the tool is loaded into a slot.
   * Wire up all event listeners here.
   * @param {string} slotId
   */
  function init(slotId) {
    // Example: wire a button
    // const myBtn = document.getElementById(`mybutton-${slotId}`);
    // if (myBtn) myBtn.addEventListener("click", () => doSomething(slotId));

    UI.setStatus(`dot-${slotId}`, `st-${slotId}`, "ready", "Ready");
  }

  /**
   * destroy() is called when the slot is removed.
   * Clean up state and any intervals/listeners.
   * @param {string} slotId
   */
  function destroy(slotId) {
    delete state[slotId];
  }

  // Add your tool functions here:
  // function doSomething(slotId) { ... }

  return { init, destroy };

})();

module.exports = TemplateTool;
