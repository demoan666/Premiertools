/**
 * Premiere Tools — tools/hotswap/hotswap.js
 * Tool logic for the hotswap feature.
 * Called by the loader when this tool slot is active.
 */

"use strict";

const API = require("../../core/api.js");
const UI  = require("../../core/ui.js");

const Hotswap = (() => {

  // Per-slot state keyed by slot ID
  const state = {};

  function getState(slotId) {
    if (!state[slotId]) {
      state[slotId] = {
        newFilePath:    null,
        newProjectItem: null,
        originalPath:   null,
        trackMode:      "all",   // 'all' | 'video' | 'audio' | 'manual'
        manualVideo:    [],      // e.g. ["V1","V2"]
        manualAudio:    [],      // e.g. ["A1","A2"]
        matchCount:     0,
        running:        false
      };
    }
    return state[slotId];
  }

  // ─── BROWSE ────────────────────────────────────────────────────────────────

  /**
   * Open a native file picker, import or find the chosen clip,
   * update the UI clip zone.
   * @param {string} slotId
   */
  async function browse(slotId) {
    try {
      const fs     = require("uxp").storage.localFileSystem;
      const file   = await fs.getFileForOpening({
        types: ["mp4","mov","mxf","avi","mkv","r3d","braw","mts","m2ts","mpg","wmv"]
      });
      if (!file) return;

      const filePath = file.nativePath;
      const s        = getState(slotId);
      s.newFilePath  = filePath;

      // Check if already in project
      const existing      = API.findProjectItemByPath(filePath);
      s.newProjectItem    = existing || null;
      const inProject     = !!existing;

      // Update UI
      updateClipZone(slotId, {
        name:      file.name,
        path:      filePath,
        inProject
      });

      // Scan for original clip & count matches
      await scan(slotId);

    } catch(e) {
      console.error("Hotswap browse error:", e);
      UI.setStatus(`dot-${slotId}`, `st-${slotId}`, "error", "Browse failed: " + e.message);
    }
  }

  // ─── SCAN ──────────────────────────────────────────────────────────────────

  /**
   * Scan the active sequence for clips matching the original source.
   * Populates matchCount and updates the status bar.
   * @param {string} slotId
   */
  async function scan(slotId) {
    const s = getState(slotId);
    UI.setStatus(`dot-${slotId}`, `st-${slotId}`, "working", "Scanning sequence…");

    try {
      const seq = API.getActiveSequence();
      if (!seq) {
        UI.setStatus(`dot-${slotId}`, `st-${slotId}`, "error", "No active sequence");
        return;
      }

      // Detect the original clip — first clip on targeted tracks
      const { video, audio } = API.getAllTracks();
      const { vNames, aNames } = getTargetTrackNames(slotId);

      let originalPath = null;
      let count        = 0;

      // Walk targeted video tracks
      for (const track of video) {
        const tName = track.name || `V${video.indexOf(track) + 1}`;
        if (!vNames.includes(tName)) continue;
        for (let i = 0; i < track.clips.numItems; i++) {
          const clip = track.clips[i];
          try {
            const p = clip.projectItem.getMediaPath();
            if (!originalPath) originalPath = p;
            if (p === originalPath) count++;
          } catch(e) {}
        }
      }
      // Walk targeted audio tracks
      for (const track of audio) {
        const tName = track.name || `A${audio.indexOf(track) + 1}`;
        if (!aNames.includes(tName)) continue;
        for (let i = 0; i < track.clips.numItems; i++) {
          const clip = track.clips[i];
          try {
            const p = clip.projectItem.getMediaPath();
            if (originalPath && p === originalPath) count++;
          } catch(e) {}
        }
      }

      s.originalPath = originalPath;
      s.matchCount   = count;

      const trackSummary = [...vNames, ...aNames].join(" · ") || "no tracks";
      UI.setStatus(`dot-${slotId}`, `st-${slotId}`, "ready",
        `Ready — ${count} clip${count !== 1 ? "s" : ""} found on ${trackSummary}`);

      // Update count badge
      const badge = document.getElementById(`cnt-${slotId}`);
      if (badge) badge.textContent = count;

    } catch(e) {
      console.error("Hotswap scan error:", e);
      UI.setStatus(`dot-${slotId}`, `st-${slotId}`, "error", "Scan failed: " + e.message);
    }
  }

  // ─── TRACK HELPERS ─────────────────────────────────────────────────────────

  function getTargetTrackNames(slotId) {
    const s         = getState(slotId);
    const { video, audio } = API.getAllTracks();

    if (s.trackMode === "all") {
      return {
        vNames: video.map((t, i) => t.name || `V${i + 1}`),
        aNames: audio.map((t, i) => t.name || `A${i + 1}`)
      };
    }
    if (s.trackMode === "video") {
      return {
        vNames: video.map((t, i) => t.name || `V${i + 1}`),
        aNames: []
      };
    }
    if (s.trackMode === "audio") {
      return {
        vNames: [],
        aNames: audio.map((t, i) => t.name || `A${i + 1}`)
      };
    }
    // manual
    return { vNames: s.manualVideo, aNames: s.manualAudio };
  }

  // ─── HOTSWAP ───────────────────────────────────────────────────────────────

  /**
   * Run the full hotswap operation for a slot.
   * @param {string}  slotId
   * @param {boolean} matchResolution
   * @param {boolean} safeMode
   */
  async function run(slotId, matchResolution, safeMode) {
    const s = getState(slotId);
    if (s.running)  return;
    if (!s.newFilePath) {
      UI.setStatus(`dot-${slotId}`, `st-${slotId}`, "error", "No new clip selected");
      return;
    }
    if (!s.originalPath) {
      UI.setStatus(`dot-${slotId}`, `st-${slotId}`, "error", "No source clips found on target tracks");
      return;
    }

    s.running = true;
    const btn = document.getElementById(`btn-swap-${slotId}`);
    if (btn) btn.disabled = true;

    try {
      // 1. Safe mode — duplicate sequence first
      if (safeMode) {
        UI.setStatus(`dot-${slotId}`, `st-${slotId}`, "working", "Duplicating sequence…");
        UI.setProgress(`pf-${slotId}`, 5);
        const duped = API.duplicateActiveSequence();
        if (!duped) {
          UI.setStatus(`dot-${slotId}`, `st-${slotId}`, "error", "Could not duplicate sequence");
          s.running = false;
          if (btn) btn.disabled = false;
          return;
        }
      }

      // 2. Import / find the new clip in project
      UI.setStatus(`dot-${slotId}`, `st-${slotId}`, "working", "Importing new clip…");
      UI.setProgress(`pf-${slotId}`, 10);
      const newItem = API.importOrFind(s.newFilePath);
      if (!newItem) {
        UI.setStatus(`dot-${slotId}`, `st-${slotId}`, "error", "Could not import clip");
        s.running = false;
        if (btn) btn.disabled = false;
        return;
      }
      s.newProjectItem = newItem;

      // 3. Find the ORIGINAL project item
      const origItem = API.findProjectItemByPath(s.originalPath);
      if (!origItem) {
        UI.setStatus(`dot-${slotId}`, `st-${slotId}`, "error", "Original clip not found in project");
        s.running = false;
        if (btn) btn.disabled = false;
        return;
      }

      // 4. THE CORE SWAP — redirect original project item → new file
      //    Because this operates at project-item level, every sequence that
      //    references this item (all clips, all cuts, all speed ramps) updates
      //    automatically. We do NOT touch the timeline at all.
      UI.setStatus(`dot-${slotId}`, `st-${slotId}`, "working", "Swapping media path…");
      UI.setProgress(`pf-${slotId}`, 50);

      const success = API.changeMediaPath(origItem, s.newFilePath);
      if (!success) {
        UI.setStatus(`dot-${slotId}`, `st-${slotId}`, "error", "changeMediaPath failed");
        s.running = false;
        if (btn) btn.disabled = false;
        return;
      }

      UI.setProgress(`pf-${slotId}`, 80);

      // 5. Optional — match sequence resolution
      if (matchResolution) {
        UI.setStatus(`dot-${slotId}`, `st-${slotId}`, "working", "Updating sequence resolution…");
        const info = API.getItemInfo(newItem);
        if (info.width && info.height) {
          API.setSequenceResolution(info.width, info.height);
        }
      }

      UI.setProgress(`pf-${slotId}`, 100);
      UI.setStatus(`dot-${slotId}`, `st-${slotId}`, "done",
        `✓ Done — ${s.matchCount} clip${s.matchCount !== 1 ? "s" : ""} hotswapped`);

    } catch(e) {
      console.error("Hotswap run error:", e);
      UI.setStatus(`dot-${slotId}`, `st-${slotId}`, "error", "Error: " + e.message);
    }

    s.running = false;
    if (btn) btn.disabled = false;
  }

  // ─── UI UPDATES ────────────────────────────────────────────────────────────

  function updateClipZone(slotId, { name, path, inProject }) {
    const nameEl = document.getElementById(`cname-${slotId}`);
    const metaEl = document.getElementById(`cmeta-${slotId}`);
    const dotEl  = document.getElementById(`cdot-${slotId}`);

    if (nameEl) nameEl.textContent = name;
    if (metaEl) metaEl.textContent = path;
    if (dotEl)  {
      dotEl.style.background = inProject ? "#4caf82" : "#e8a838";
      dotEl.title            = inProject ? "Already in project" : "Will be imported";
    }
  }

  // ─── TRACK MODE CHANGE ─────────────────────────────────────────────────────

  function setTrackMode(slotId, mode) {
    getState(slotId).trackMode = mode;
    const manEl = document.getElementById(`man-${slotId}`);
    if (manEl) manEl.style.display = mode === "manual" ? "flex" : "none";
  }

  function toggleManualTrack(slotId, type, trackName) {
    const s    = getState(slotId);
    const list = type === "video" ? s.manualVideo : s.manualAudio;
    const idx  = list.indexOf(trackName);
    if (idx === -1) list.push(trackName);
    else            list.splice(idx, 1);
  }

  // ─── INIT (called when slot is created) ───────────────────────────────────

  /**
   * Called once per slot when the hotswap tool is loaded into it.
   * Sets up all event listeners on the slot's DOM elements.
   * @param {string} slotId
   */
  function init(slotId) {
    // Browse button
    const browseBtn = document.getElementById(`browse-${slotId}`);
    if (browseBtn) browseBtn.addEventListener("click", () => browse(slotId));

    // Track mode select
    const modeSelect = document.getElementById(`mode-${slotId}`);
    if (modeSelect) {
      modeSelect.addEventListener("change", () => {
        setTrackMode(slotId, modeSelect.value);
        scan(slotId);
      });
    }

    // Manual track tags
    document.querySelectorAll(`[data-slot="${slotId}"][data-track]`).forEach(tag => {
      tag.addEventListener("click", () => {
        tag.classList.toggle("on");
        const type  = tag.dataset.type;   // 'video' | 'audio'
        const name  = tag.dataset.track;
        toggleManualTrack(slotId, type, name);
        scan(slotId);
      });
    });

    // Swap button
    const swapBtn = document.getElementById(`btn-swap-${slotId}`);
    if (swapBtn) {
      swapBtn.addEventListener("click", () => {
        const matchRes = document.getElementById(`chk-res-${slotId}`)?.checked || false;
        const safe     = document.getElementById(`chk-safe-${slotId}`)?.checked || false;
        run(slotId, matchRes, safe);
      });
    }

    // Initial scan
    scan(slotId);
  }

  // ─── DESTROY (called when slot is removed) ─────────────────────────────────

  function destroy(slotId) {
    delete state[slotId];
  }

  return { init, destroy, browse, scan, run, setTrackMode, toggleManualTrack };

})();

module.exports = Hotswap;
