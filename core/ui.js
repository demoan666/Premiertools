/**
 * Premiere Tools — core/ui.js
 * Shared UI utilities used by the loader and all tools.
 */

"use strict";

const UI = (() => {

  // ─── INLINE CONFIRM BAR ─────────────────────────────────────────────────────
  // Used instead of confirm() which is blocked in UXP sandboxes.

  /**
   * Show an inline confirmation bar inside a container element.
   * @param {HTMLElement} container   element to inject the bar into (prepended)
   * @param {string}      message     short message to display
   * @param {Function}    onConfirm   called if user clicks Confirm
   * @param {Function}    onCancel    called if user clicks Cancel (optional)
   */
  function showConfirmBar(container, message, onConfirm, onCancel) {
    // Remove any existing confirm bar
    const existing = container.querySelector(".pt-confirm-bar");
    if (existing) existing.remove();

    const bar = document.createElement("div");
    bar.className = "pt-confirm-bar";
    bar.style.cssText = `
      background: #2a1a1a;
      border: 1px solid #5a2a2a;
      border-radius: 3px;
      padding: 7px 10px;
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 6px;
      animation: slideDown 0.15s ease;
    `;
    bar.innerHTML = `
      <span style="font-size:11px;color:#e08080;flex:1;">${message}</span>
      <button class="pt-confirm-yes" style="background:#c0392b;border:none;border-radius:3px;color:#fff;font-size:10px;font-weight:600;padding:3px 10px;cursor:pointer;">Confirm</button>
      <button class="pt-confirm-no" style="background:#353535;border:1px solid #4a4a4a;border-radius:3px;color:#888;font-size:10px;padding:3px 10px;cursor:pointer;">Cancel</button>
    `;

    bar.querySelector(".pt-confirm-yes").addEventListener("click", () => {
      bar.remove();
      if (onConfirm) onConfirm();
    });
    bar.querySelector(".pt-confirm-no").addEventListener("click", () => {
      bar.remove();
      if (onCancel) onCancel();
    });

    container.prepend(bar);
  }

  // ─── STATUS BAR ─────────────────────────────────────────────────────────────

  /**
   * Update a status bar element.
   * @param {string} dotId    element id of the dot
   * @param {string} textId   element id of the text span
   * @param {string} state    'ready' | 'working' | 'done' | 'error'
   * @param {string} message
   */
  function setStatus(dotId, textId, state, message) {
    const dot  = document.getElementById(dotId);
    const text = document.getElementById(textId);
    if (!dot || !text) return;
    const colors = {
      ready:   "#4caf82",
      working: "#e8a838",
      done:    "#4caf82",
      error:   "#e05050"
    };
    dot.style.background  = colors[state] || colors.ready;
    text.textContent      = message;
  }

  // ─── PROGRESS BAR ───────────────────────────────────────────────────────────

  /**
   * Set a progress bar fill percentage.
   * @param {string} barId   element id of .progf div
   * @param {number} pct     0–100
   */
  function setProgress(barId, pct) {
    const bar = document.getElementById(barId);
    if (bar) bar.style.width = Math.min(100, Math.max(0, pct)) + "%";
  }

  // ─── SLOT COUNT ─────────────────────────────────────────────────────────────

  function updateSlotCount() {
    const n = document.querySelectorAll(".slot").length;
    const el = document.getElementById("scnt");
    if (el) el.textContent = n + " tool" + (n !== 1 ? "s" : "");
  }

  return {
    showConfirmBar,
    setStatus,
    setProgress,
    updateSlotCount
  };

})();

module.exports = UI;
