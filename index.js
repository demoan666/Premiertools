/**
 * Premiere Tools — index.js
 * UXP panel lifecycle entry point.
 * Loaded by index.html via <script src="index.js">.
 * entrypoints.setup() wires UXP panel lifecycle hooks.
 */

"use strict";

const { entrypoints } = require("uxp");

entrypoints.setup({

  plugin: {
    create() {
      console.log("Premiere Tools plugin created");
    }
  },

  panels: {

    mainPanel: {

      create(rootNode) {
        console.log("Premiere Tools panel created", rootNode);
      },

      show(rootNode, data) {
        console.log("Premiere Tools panel shown");
        try {
          const autoScan = document.getElementById("pref-autoscan");
          if (autoScan && autoScan.checked) {
            console.log("Auto-scan on show: enabled");
          }
        } catch(e) {
          console.warn("show() init error:", e);
        }
      },

      hide(rootNode, data) {
        console.log("Premiere Tools panel hidden — suspending polling");
      },

      destroy(rootNode) {
        console.log("Premiere Tools panel destroyed");
      }
    }
  }

});
