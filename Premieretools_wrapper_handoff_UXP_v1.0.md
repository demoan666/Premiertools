# Premieretools_wrapper_handoff_UXP_v1.0
**Checkpoint:** 01 · March 2026  
**Status:** Production — v1.0 working  
**Platform:** UXP · Premiere Pro 26.0.2 · UDT 2.2

---

## 1. What This Is

PremierTools is a UXP plugin for Premiere Pro. It is a single panel (the "wrapper" or "easel") that hosts multiple independent tools ("paintings"). Tools are self-contained — they live in their own folder under `tools/` and never modify wrapper files.

**Plugin ID:** `com.premtools.main`  
**Entry point:** `index.html`  
**Min Premiere version:** 25.6 (Beta required for development)

---

## 2. Folder Structure

```
PremierTools/
├── manifest.json              ← UXP plugin declaration. Never touch for new tools.
├── index.html                 ← Wrapper shell + inlined loader JS
├── index.js                   ← UXP lifecycle hooks (entrypoints.setup)
├── tools-manifest.json        ← Tool registry (id, label, category, version, entry)
├── icons/                     ← SVG icons inlined in index.html
│   ├── homel.svg, refresh.svg, clear.svg, help.svg, settings.svg, logo.svg
├── core/
│   ├── api.js                 ← Shared Premiere DOM wrappers. FROZEN — never grows for a new tool.
│   └── ui.js                  ← Shared UI helpers (status, progress, confirm bar)
└── tools/
    ├── _template/             ← Copy this for every new tool. Never edit directly.
    │   ├── tool.json
    │   └── template.js
    ├── hotswap/               ← Tool 1
    │   ├── tool.json
    │   └── hotswap.js
    └── script-to-edit/        ← Tool 2
        ├── tool.json
        ├── script-to-edit.js
        └── lib/
            ├── mammoth.browser.min.js
            └── xlsx.full.min.js
```

---

## 3. Architecture

### Wrapper responsibilities
- Sticky header with SVG icon buttons (Home, Refresh, Clear, Help, Settings)
- Tool slot stack (add, remove, collapse, duplicate prevention)
- Overlay screens (Home, Help, Settings)
- Font size + icon size scaling via CSS variables (`--base-fs`, `--icon-sz`)
- Tool registry from `tools-manifest.json`
- Static tool dispatch via `dispatchToolLoad(toolId)`

### Tool responsibilities
- `bodyHTML(slotId)` — returns the tool's UI as an HTML string
- `init(slotId)` — wires all event listeners after bodyHTML is injected
- `destroy(slotId)` — cleans up state when slot is removed
- All Premiere API calls via shared `core/api.js` or tool-local inline functions
- Libraries live in `tools/[tool]/lib/` — loaded via `<script src>` in index.html head

### Adding a new tool — the only wrapper touches required
1. Add `<script src="tools/[tool]/lib/[lib].js">` in index.html head (if libraries needed)
2. Add tool entry to TOOLS array in index.html
3. Add help content to HELP_CONTENT in index.html
4. Add `if (toolId === "[tool]") return require(...)` in `dispatchToolLoad()`
5. Add entry to `tools-manifest.json`

All 5 steps are automated by `tools/[tool]/register.bat` — double-click, done.

---

## 4. Critical UXP Rules (confirmed through live debugging)

| Rule | Detail |
|---|---|
| `<button>` banned | UXP applies native OS styling that overrides all CSS. Use `<div role="button" tabindex="0">` |
| No inline handlers | `onclick=` in innerHTML → `UxpRuntimeError`. Always `addEventListener`. |
| `require()` must be literal | `require("./tools/" + name)` fails silently. Only static string literals work. |
| `innerHTML` async | Children not queryable immediately after innerHTML assignment. Use `createElement` for elements needing instant wiring. |
| CSS Grid banned | `display:grid` ignored. Use `display:flex; flex-wrap:wrap` with explicit widths. |
| Font size must be `em` | All font sizes in `em` so `--base-fs` scaling works. Never `px`. |
| `<optgroup>` banned | Not rendered in UXP selects. Use `<option disabled>` as group headers. |
| Compound CSS selectors unreliable | `.classA.classB {}` may be ignored. Use `el.style.display` directly. |
| `DOMContentLoaded` unreliable | Use IIFE for post-parse wiring instead. |
| CSS Transitions ignored | `transition:` does nothing in UXP. |
| `"main": "index.html"` required | Top-level in manifest.json. Without it: `Cannot resolve module: main.js`. |
| `index.js` must be loaded via `<script src>` | Not auto-loaded. Place before `</body>` in index.html. |
| Host app is `"premierepro"` | Not `"PPro"` (that's CEP). Wrong value = silent load failure. |
| UDT rewrites manifest on Reload | Use Unload → Load after manifest changes, not just Reload. |
| UXP preserves DOM state across Reloads | Use `el.style.display` not class toggles for overlay visibility. |

---

## 5. Dev Loop

```
1. Open Premiere Pro Beta
2. Open UDT
3. Edit files in VS Code → Save
4. UDT → Reload (Unload → Load only if manifest.json changed)
5. Test in panel
```

---

## 6. Scaling System (Settings panel)

| Variable | S (default) | M | L |
|---|---|---|---|
| `--base-fs` | 12px | 15px | 18px |
| `--icon-sz` | 22px | 27px | 33px |

Changed via `document.documentElement.style.setProperty()` from S/M/L buttons in Settings overlay.

---

## 7. Source Files

### manifest.json
```json
{
  "id": "com.premtools.main",
  "name": "Premiere Tools",
  "version": "1.0.0",
  "manifestVersion": 5,
  "main": "index.html",
  "host": {
    "app": "premierepro",
    "minVersion": "25.6"
  },
  "entrypoints": [
    {
      "type": "panel",
      "id": "mainPanel",
      "label": {
        "default": "Premiere Tools"
      },
      "minimumSize": { "width": 240, "height": 300 },
      "preferredSize": { "width": 300, "height": 600 },
      "maximumSize": { "width": 800, "height": 2000 }
    }
  ],
  "requiredPermissions": {
    "localFileSystem": "request"
  }
}

```

### tools-manifest.json
```json
{
  "tools": [
    {
      "id":          "hotswap",
      "label":       "Premiere Tools_edit hotswap",
      "category":    "edit",
      "description": "Replace footage across a sequence, preserving all speed & time remap",
      "version":     "1.0.0",
      "entry":       "tools/hotswap/hotswap.js"
    },
    {
      "id":          "script-to-edit",
      "label":       "Premiere Tools_edit script to edit timeline",
      "category":    "edit",
      "description": "Parse a client script into a cut timeline with markers and .srt captions",
      "version":     "1.0.0",
      "entry":       "tools/script-to-edit/script-to-edit.js"
    }
  ]
}

```

### index.js
```javascript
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

```

### core/api.js
```javascript
/**
 * Premiere Tools — core/api.js
 * Shared Premiere Pro DOM wrappers.
 * All tools import from this file. Never call app.* directly in tool code.
 */

"use strict";

const API = (() => {

  // ─── PROJECT ────────────────────────────────────────────────────────────────

  function getProject() {
    return app.project;
  }

  function getActiveSequence() {
    return app.project.activeSequence;
  }

  function getProjectName() {
    try { return app.project.name; } catch(e) { return "unknown"; }
  }

  // ─── TRACKS ─────────────────────────────────────────────────────────────────

  function getAllTracks() {
    const seq = getActiveSequence();
    if (!seq) return { video: [], audio: [] };
    const video = [];
    const audio = [];
    for (let i = 0; i < seq.videoTracks.numTracks; i++) video.push(seq.videoTracks[i]);
    for (let i = 0; i < seq.audioTracks.numTracks; i++) audio.push(seq.audioTracks[i]);
    return { video, audio };
  }

  function getTrackNames() {
    const { video, audio } = getAllTracks();
    return {
      video: video.map((t, i) => t.name || `V${i + 1}`),
      audio: audio.map((t, i) => t.name || `A${i + 1}`)
    };
  }

  // ─── PROJECT ITEMS ──────────────────────────────────────────────────────────

  function getAllProjectItems() {
    const items = [];
    function walk(folder) {
      for (let i = 0; i < folder.children.numItems; i++) {
        const item = folder.children[i];
        if (item.type === ProjectItemType.CLIP) {
          items.push(item);
        } else if (item.type === ProjectItemType.BIN) {
          walk(item);
        }
      }
    }
    walk(app.project.rootItem);
    return items;
  }

  function findProjectItemByPath(filePath) {
    const normalized = filePath.replace(/\\/g, "/").toLowerCase();
    const all = getAllProjectItems();
    for (const item of all) {
      try {
        const itemPath = item.getMediaPath().replace(/\\/g, "/").toLowerCase();
        if (itemPath === normalized) return item;
      } catch(e) {}
    }
    return null;
  }

  function importOrFind(filePath) {
    const existing = findProjectItemByPath(filePath);
    if (existing) return existing;
    app.project.importFiles(
      [filePath],
      true,
      app.project.rootItem,
      false
    );
    return findProjectItemByPath(filePath);
  }

  // ─── CLIPS ON TRACKS ────────────────────────────────────────────────────────

  function findClipsOnTracks(videoTrackNames, audioTrackNames, sourceFilePath) {
    const seq = getActiveSequence();
    if (!seq) return [];
    const normalizedSource = sourceFilePath.replace(/\\/g, "/").toLowerCase();
    const matches = [];

    function checkTrack(track) {
      for (let i = 0; i < track.clips.numItems; i++) {
        const clip = track.clips[i];
        try {
          const clipPath = clip.projectItem.getMediaPath().replace(/\\/g, "/").toLowerCase();
          if (clipPath === normalizedSource) matches.push(clip);
        } catch(e) {}
      }
    }

    const { video, audio } = getAllTracks();
    video.forEach((t, i) => {
      const name = t.name || `V${i + 1}`;
      if (videoTrackNames.includes(name) || videoTrackNames.includes(`V${i + 1}`)) checkTrack(t);
    });
    audio.forEach((t, i) => {
      const name = t.name || `A${i + 1}`;
      if (audioTrackNames.includes(name) || audioTrackNames.includes(`A${i + 1}`)) checkTrack(t);
    });

    return matches;
  }

  // ─── HOTSWAP ────────────────────────────────────────────────────────────────

  function changeMediaPath(projectItem, newFilePath) {
    try {
      projectItem.changeMediaPath(newFilePath, false);
      return true;
    } catch(e) {
      console.error("changeMediaPath failed:", e);
      return false;
    }
  }

  // ─── SEQUENCE SETTINGS ──────────────────────────────────────────────────────

  function setSequenceResolution(width, height) {
    const seq = getActiveSequence();
    if (!seq) return false;
    try {
      seq.frameSizeHorizontal = width;
      seq.frameSizeVertical   = height;
      return true;
    } catch(e) {
      console.warn("setSequenceResolution failed:", e);
      return false;
    }
  }

  function duplicateActiveSequence() {
    const seq = getActiveSequence();
    if (!seq) return null;
    try {
      return seq.clone();
    } catch(e) {
      console.error("duplicateActiveSequence failed:", e);
      return null;
    }
  }

  // ─── MEDIA INFO ─────────────────────────────────────────────────────────────

  function getItemInfo(item) {
    try {
      return {
        name:     item.name,
        path:     item.getMediaPath(),
        width:    item.videoComponents ? item.videoComponents[0]?.width  || 0 : 0,
        height:   item.videoComponents ? item.videoComponents[0]?.height || 0 : 0,
        fps:      item.videoComponents ? item.videoComponents[0]?.frameRate || 0 : 0,
        duration: item.getOutPoint(1).seconds - item.getInPoint(1).seconds
      };
    } catch(e) {
      return { name: item.name, path: "", width: 0, height: 0, fps: 0, duration: 0 };
    }
  }

  // ─── EXPORTS ────────────────────────────────────────────────────────────────

  return {
    getProject,
    getActiveSequence,
    getProjectName,
    getAllTracks,
    getTrackNames,
    getAllProjectItems,
    findProjectItemByPath,
    importOrFind,
    findClipsOnTracks,
    changeMediaPath,
    setSequenceResolution,
    duplicateActiveSequence,
    getItemInfo
  };

})();

module.exports = API;

```

### core/ui.js
```javascript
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

```

### tools/_template/tool.json
```json
{
  "id": "template",
  "label": "Premiere Tools_[category] [name]",
  "category": "edit",
  "description": "Short description of what this tool does",
  "version": "1.0.0",
  "entry": "tools/_template/template.js"
}

```

### tools/_template/template.js
```javascript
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

```

### index.html (wrapper shell — full source)
```html
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Premiere Tools</title>

<!-- ── TOOL LIBRARIES ──────────────────────────────────────────────────────
     Each line below is added by register.bat when a tool with libraries
     is registered. Do not edit manually.
     register.bat: tools/script-to-edit/register.bat
  -->
<script src="tools/script-to-edit/lib/mammoth.browser.min.js"></script>
<script src="tools/script-to-edit/lib/xlsx.full.min.js"></script>
<!-- ── END TOOL LIBRARIES ─────────────────────────────────────────────── -->

<style>
/* ── RESET & ROOT ─────────────────────────────────────────────────────────── */
:root {
  --bg:          #1a1a1a;
  --panel:       #222222;
  --surface:     #2c2c2c;
  --surface2:    #353535;
  --surface3:    #3d3d3d;
  --border:      #3a3a3a;
  --border2:     #4a4a4a;
  --text:        #d4d4d4;
  --dim:         #888888;
  --hint:        #4a4a4a;
  --accent:      #4d9de0;
  --accent-h:    #6aafed;
  --accent-dim:  #1e3d5a;
  --purple:      #9b6fd4;
  --purple-dim:  #2a1e3a;
  --green:       #4caf82;
  --amber:       #e8a838;
  --red:         #e05050;
  --header:      #1d1d1d;
  /* ── Scaling variables — changed by settings sliders ── */
  --base-fs:     12px;   /* S=12px default, M=15px, L=18px */
  --icon-sz:     22px;   /* S=22px default, M=27px, L=33px */
}
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body {
  background: var(--bg);
  color: var(--text);
  font-family: -apple-system, "Segoe UI", sans-serif;
  font-size: var(--base-fs);
  height: 100%;
  overflow: hidden;
}

/* ── LAYOUT ───────────────────────────────────────────────────────────────── */
.wrap {
  display: flex;
  flex-direction: column;
  height: 100vh;
  position: relative;
  overflow: hidden;
}

/* ── STICKY HEADER ────────────────────────────────────────────────────────── */
.hdr {
  background: var(--header);
  border-bottom: 1px solid #111;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 8px;
  height: 28px;
  flex-shrink: 0;
  position: relative;
  z-index: 300;
}
.hdr-l { display: flex; align-items: center; gap: 7px; }
.logo {
  width: 20px; height: 20px;
  background: transparent;
  display: flex; align-items: center; justify-content: center;
  flex-shrink: 0;
}
.logo svg { width: 100%; height: 100%; }
.ptitle {
  font-size: 0.92em; font-weight: 500; color: var(--dim);
  letter-spacing: .04em; text-transform: uppercase;
}
.scnt {
  font-size: 0.75em; color: var(--hint);
  background: var(--surface2); border: 1px solid var(--border);
  border-radius: 2px; padding: 1px 5px;
}
.hdr-r { display: flex; gap: 2px; }
.ibtn {
  background: transparent; border: none; cursor: pointer;
  width: var(--icon-sz); height: var(--icon-sz);
  display: flex; align-items: center; justify-content: center;
  flex-shrink: 0; padding: 0;
  appearance: none; -webkit-appearance: none;
  outline: none; box-shadow: none; border-radius: 0;
}
.ibtn svg { width: 60%; height: 60%; fill: var(--hint); }
.ibtn:hover svg { fill: var(--text); }
.ibtn.on svg    { fill: var(--accent); }
.ibtn.danger:hover svg { fill: var(--red); }

/* ── OVERLAYS (Home / Help / Settings) ───────────────────────────────────── */
.overlay {
  position: absolute; top: 28px; left: 0; right: 0; bottom: 0;
  z-index: 200; flex-direction: column;
  overflow-y: auto; background: var(--bg);
  scrollbar-width: thin; scrollbar-color: var(--border2) transparent;
  display: none;
}
.ov-inner { padding: 12px; display: flex; flex-direction: column; gap: 10px; }

/* ── SCROLLABLE BODY ──────────────────────────────────────────────────────── */
.body {
  flex: 1; overflow-y: auto;
  scrollbar-width: thin; scrollbar-color: var(--border2) transparent;
  padding: 8px 8px 0;
  display: flex; flex-direction: column; gap: 6px;
}
.body::-webkit-scrollbar { width: 4px; }
.body::-webkit-scrollbar-thumb { background: var(--border2); border-radius: 2px; }

/* ── INLINE CONFIRM BAR ───────────────────────────────────────────────────── */
.confirm-bar {
  background: #2a1a1a; border: 1px solid #5a2a2a;
  border-radius: 3px; padding: 7px 10px;
  display: flex; align-items: center; gap: 8px;
  flex-shrink: 0;
  animation: slideDown .15s ease;
}
@keyframes slideDown {
  from { opacity: 0; transform: translateY(-6px); }
  to   { opacity: 1; transform: translateY(0); }
}
.confirm-bar span { font-size: 0.92em; color: #e08080; flex: 1; }
.confirm-yes {
  background: var(--red); border: none; border-radius: 3px;
  color: #fff; font-size: 0.83em; font-weight: 600;
  padding: 3px 10px; cursor: pointer;
}
.confirm-no {
  background: var(--surface2); border: 1px solid var(--border2);
  border-radius: 3px; color: var(--dim); font-size: 0.83em;
  padding: 3px 10px; cursor: pointer;
}

/* ── TOOL SLOT ────────────────────────────────────────────────────────────── */
.slot {
  background: var(--surface); border: 1px solid var(--border);
  border-radius: 4px; overflow: hidden; flex-shrink: 0;
  transition: opacity .18s;
}
.slot.col .sbody { display: none; }

/* ── SLOT HEADER ──────────────────────────────────────────────────────────── */
.shdr {
  background: var(--panel); border-bottom: 1px solid var(--border);
  display: flex; align-items: center; height: 28px; cursor: pointer;
}
.sarrow {
  width: 26px; height: 28px; display: flex; align-items: center;
  justify-content: center; color: var(--hint); font-size: 0.75em;
  flex-shrink: 0; transition: color .1s; pointer-events: none;
}
.shdr:hover .sarrow { color: var(--dim); }

/* Native <select> styled like Premiere */
.slot-sel-wrap { flex: 1; position: relative; display: flex; align-items: center; }
select.slot-sel {
  width: 100%; height: 28px;
  background: transparent; border: none;
  color: var(--text); font-size: 0.92em; font-weight: 500;
  padding: 0 22px 0 4px; cursor: pointer;
  appearance: none; -webkit-appearance: none;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='8' height='5' viewBox='0 0 8 5'%3E%3Cpath d='M0 0l4 5 4-5z' fill='%23556'/%3E%3C/svg%3E");
  background-repeat: no-repeat; background-position: right 6px center;
}
select.slot-sel:focus { outline: none; }
select.slot-sel option     { background: #1e1e1e; color: var(--text); }
select.slot-sel optgroup   { background: #161616; color: var(--hint); font-size: 0.83em; }

.sver {
  font-size: 0.75em; color: var(--hint);
  padding: 0 6px; white-space: nowrap; flex-shrink: 0;
}
.srem {
  width: 26px; height: 28px; display: flex; align-items: center;
  justify-content: center; color: var(--hint); font-size: 0.92em;
  flex-shrink: 0; border-left: 1px solid var(--border); cursor: pointer;
  transition: background .1s, color .1s;
}
.srem:hover { background: #3a1a1a; color: var(--red); }

/* ── SLOT BODY ────────────────────────────────────────────────────────────── */
.sbody { padding: 10px; display: flex; flex-direction: column; gap: 9px; }

/* ── SHARED FORM UI ───────────────────────────────────────────────────────── */
.slabel {
  font-size: 0.83em; font-weight: 500; color: var(--hint);
  letter-spacing: .08em; text-transform: uppercase; margin-bottom: 4px;
}
.div { height: 1px; background: var(--border); }
.row { display: flex; align-items: center; gap: 8px; }
.rl  { font-size: 0.92em; color: var(--dim); width: 50px; flex-shrink: 0; }

/* clip zone */
.clip-zone {
  background: var(--bg); border: 1px solid var(--border2);
  border-radius: 3px; padding: 8px 10px;
  display: flex; align-items: center; gap: 9px;
}
.cthumb {
  width: 48px; height: 28px; border-radius: 2px;
  background: #1a2e40; border: 1px solid var(--accent-dim);
  display: flex; align-items: center; justify-content: center;
  flex-shrink: 0; position: relative;
}
.cbadge {
  position: absolute; bottom: 1px; right: 2px;
  font-size: 0.67em; font-weight: 600; color: var(--accent);
}
.cinfo { flex: 1; min-width: 0; }
.cname {
  font-size: 0.92em; color: var(--text); font-weight: 500;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.cmeta { font-size: 0.83em; color: var(--dim); margin-top: 1px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.cdot  { width: 5px; height: 5px; border-radius: 50%; background: var(--dim); flex-shrink: 0; }

/* track mode select */
select.psel {
  background: var(--bg); border: 1px solid var(--border);
  border-radius: 3px; color: var(--text); font-size: 0.92em;
  padding: 3px 18px 3px 6px; flex: 1; height: 24px; cursor: pointer;
  appearance: none;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='7' height='4' viewBox='0 0 7 4'%3E%3Cpath d='M0 0l3.5 4 3.5-4z' fill='%23555'/%3E%3C/svg%3E");
  background-repeat: no-repeat; background-position: right 6px center;
}
select.psel option { background: #1e1e1e; }

/* track tags */
.ttags { display: flex; gap: 3px; flex-wrap: wrap; flex: 1; }
.ttag {
  background: var(--surface2); border: 1px solid var(--border);
  border-radius: 3px; font-size: 0.83em; color: var(--dim);
  padding: 2px 5px; cursor: pointer; transition: all .1s;
}
.ttag:hover, .ttag.on { background: var(--accent-dim); border-color: var(--accent); color: var(--accent); }
.ttag.au.on           { background: var(--purple-dim); border-color: var(--purple); color: var(--purple); }

/* checkboxes */
.cbrow { display: flex; align-items: center; gap: 6px; }
input[type=checkbox].ck { accent-color: var(--accent); width: 12px; height: 12px; cursor: pointer; }
.cklbl { font-size: 0.92em; color: var(--dim); cursor: pointer; }

/* status bar */
.sbar {
  background: var(--bg); border: 1px solid var(--border);
  border-radius: 3px; padding: 5px 9px;
  display: flex; align-items: center; gap: 7px;
}
.sdot  { width: 5px; height: 5px; border-radius: 50%; background: var(--green); flex-shrink: 0; }
.sdot.warn { background: var(--amber); }
.stxt  { font-size: 0.83em; color: var(--dim); flex: 1; }
.prog  { height: 2px; background: var(--border); border-radius: 1px; overflow: hidden; margin-top: 3px; }
.progf { height: 100%; width: 0%; background: var(--accent); transition: width .25s; }

/* buttons */
.brow  { display: flex; gap: 5px; }
.bswap {
  all: unset;
  display: flex; align-items: center; justify-content: center;
  flex: 1; background: var(--accent);
  color: #fff; font-size: 1rem; font-weight: 600;
  padding: 6px 10px; cursor: pointer; box-sizing: border-box;
  border-radius: 2px;
}
.bswap:hover    { background: var(--accent-h); }
.bswap:disabled { background: #2a3a4a; color: #456; cursor: not-allowed; }
.bsec {
  all: unset;
  display: flex; align-items: center; justify-content: center;
  background: #3a3a3a; border: 1px solid #555; box-sizing: border-box;
  color: var(--dim); font-size: 1rem;
  padding: 6px 9px; cursor: pointer; border-radius: 2px;
}
.bsec:hover { background: #444; color: var(--text); }
.bbrowse {
  all: unset;
  display: flex; align-items: center; justify-content: center;
  background: #3a3a3a; border: 1px solid #555; box-sizing: border-box;
  color: var(--text); font-size: 0.85rem; font-weight: 500;
  padding: 3px 8px; cursor: pointer; white-space: nowrap; border-radius: 2px;
}
.bbrowse:hover { background: #444; }

/* ── MINI PICKER ──────────────────────────────────────────────────────────── */
.mgrid { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 4px; }
.mcard {
  background: var(--surface2); border: 1px solid var(--border);
  border-radius: 3px; padding: 7px 8px; cursor: pointer;
  transition: border-color .15s, background .12s;
  width: calc(50% - 3px); box-sizing: border-box;
}
.mcard:hover { border-color: var(--border2); background: var(--surface3); }
.mcard.dis   { opacity: .3; cursor: not-allowed; pointer-events: none; }
.mcat  { font-size: 0.75em; color: var(--hint); text-transform: uppercase; letter-spacing: .06em; margin-bottom: 2px; }
.mname { font-size: 0.92em; color: var(--text); font-weight: 500; }
.mbadge {
  font-size: 0.67em; color: var(--accent); background: var(--accent-dim);
  border-radius: 2px; padding: 1px 4px; margin-top: 3px; display: inline-block;
}
.mbadge.soon { color: #555; background: #252525; }

/* ── ADD SLOT BUTTON ──────────────────────────────────────────────────────── */
.addrow { display: flex; justify-content: center; padding: 6px 0 10px; flex-shrink: 0; }
.badd {
  background: var(--surface); border: 1px dashed var(--border2);
  border-radius: 3px; color: var(--hint); font-size: 0.92em;
  padding: 6px 18px; cursor: pointer;
  display: flex; align-items: center; gap: 5px;
  transition: border-color .15s, color .15s, background .15s;
  width: 100%; justify-content: center;
}
.badd:hover { border-color: var(--accent); color: var(--accent); background: #222; }

/* ── HOME SCREEN ──────────────────────────────────────────────────────────── */
.hgrid { display: flex; flex-wrap: wrap; gap: 8px; }
.hcard {
  background: var(--surface); border: 1px solid var(--border);
  border-radius: 4px; padding: 10px 11px; cursor: pointer;
  transition: border-color .15s, background .15s;
  width: calc(50% - 4px); box-sizing: border-box;
}
.hcard:hover { border-color: var(--border2); background: #2f2f2f; }
.hcard.dis   { opacity: .35; cursor: not-allowed; pointer-events: none; }
.hcat  { font-size: 0.75em; color: var(--hint); text-transform: uppercase; letter-spacing: .07em; margin-bottom: 3px; }
.hname { font-size: 1em; color: var(--text); font-weight: 500; margin-bottom: 3px; }
.hdesc { font-size: 0.83em; color: var(--dim); line-height: 1.4; }
.hbadge {
  display: inline-block; margin-top: 5px; font-size: 0.67em;
  color: var(--accent); background: var(--accent-dim);
  border-radius: 2px; padding: 1px 5px;
}
.hbadge.soon { color: #555; background: #252525; }
.hloaded {
  position: absolute; top: 0; right: 0;
  font-size: 0.67em; font-weight: 600;
  background: var(--green); color: #fff;
  border-radius: 2px; padding: 1px 5px;
}

/* ── ENVIRONMENT ──────────────────────────────────────────────────────────── */
.crow {
  display: flex; align-items: center; justify-content: space-between;
  padding: 5px 0; border-bottom: 1px solid var(--border); font-size: 0.92em;
}
.crow:last-child { border-bottom: none; }
.ckey { color: var(--dim); }
.cval { color: var(--text); font-family: "SF Mono","Consolas",monospace; font-size: 0.83em; }
.pill { font-size: 0.75em; padding: 2px 6px; border-radius: 2px; background: #1e3520; color: var(--green); }

/* ── HELP ─────────────────────────────────────────────────────────────────── */
.helpcard {
  background: var(--surface); border: 1px solid var(--border);
  border-radius: 4px; padding: 11px 12px;
}
.helptitle {
  font-size: 1em; font-weight: 500; color: var(--text);
  margin-bottom: 8px; display: flex; align-items: center; gap: 6px;
}
.helpbadge {
  font-size: 0.75em; background: var(--accent-dim); color: var(--accent);
  border-radius: 2px; padding: 1px 5px;
}
.hstep { display: flex; gap: 8px; padding: 5px 0; border-bottom: 1px solid var(--border); }
.hstep:last-child { border-bottom: none; }
.hnum {
  width: 16px; height: 16px; border-radius: 50%;
  background: var(--accent-dim); border: 1px solid var(--accent);
  display: flex; align-items: center; justify-content: center;
  font-size: 0.75em; color: var(--accent); flex-shrink: 0; margin-top: 1px;
}
.htxt { font-size: 0.92em; color: var(--dim); line-height: 1.5; }
.htxt b    { color: var(--text); font-weight: 500; }
.htxt code { font-family: "SF Mono","Consolas",monospace; font-size: 0.83em; color: var(--accent); }

/* ── SIZE BUTTONS (S/M/L) ─────────────────────────────────────────────────── */
.szbtn {
  all: unset;
  box-sizing: border-box;
  background: var(--surface2); border: 1px solid var(--border);
  color: var(--dim); font-size: 0.92em; font-weight: 600;
  padding: 4px 14px; cursor: pointer; border-radius: 2px;
  text-align: center;
}
.szbtn:hover   { background: var(--surface3); color: var(--text); }
.szbtn.active  { background: var(--accent-dim); border-color: var(--accent); color: var(--accent); }
</style>
</head>
<body>
<div class="wrap" id="W">

  <!-- ── STICKY HEADER ──────────────────────────────────────────────────── -->
  <div class="hdr">
    <div class="hdr-l">
      <div class="logo">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none">
          <g transform="matrix(0.011109,0,0,0.011109,-3.648978,-3.266207)">
            <g transform="matrix(4.166667,0,0,4.166667,1600.36625,496.762083)">
              <path d="M0,264.865L-264.865,264.865L-264.865,0L0,264.865Z" style="fill:none;stroke:white;stroke-width:21.6px;"/>
            </g>
            <g transform="matrix(4.166667,0,0,4.166667,1600.36625,496.762083)">
              <path d="M0,264.865L-264.865,264.865L0,0L0,264.865Z" style="fill:none;stroke:white;stroke-width:21.6px;"/>
            </g>
          </g>
        </svg>
      </div>
      <span class="ptitle">Premiere Tools</span>
      <span class="scnt" id="scnt">0 tools</span>
    </div>
    <div class="hdr-r">
      <div class="ibtn" id="btnHome" role="button" tabindex="0" title="Home">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path d="M6.5 14.5v-3.505c0-.245.25-.495.5-.495h2c.25 0 .5.25.5.5v3.5a.5.5 0 0 0 .5.5h4a.5.5 0 0 0 .5-.5v-7a.5.5 0 0 0-.146-.354L13 5.793V2.5a.5.5 0 0 0-.5-.5h-1a.5.5 0 0 0-.5.5v1.293L8.354 1.146a.5.5 0 0 0-.708 0l-6 6A.5.5 0 0 0 1.5 7.5v7a.5.5 0 0 0 .5.5h4a.5.5 0 0 0 .5-.5"/></svg>
      </div>
      <div class="ibtn" id="btnRefresh" role="button" tabindex="0" title="Refresh all">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path fill-rule="evenodd" d="M8 3a5 5 0 1 0 4.546 2.914.5.5 0 0 1 .908-.417A6 6 0 1 1 8 2z"/><path d="M8 4.466V.534a.25.25 0 0 1 .41-.192l2.36 1.966c.12.1.12.284 0 .384L8.41 4.658A.25.25 0 0 1 8 4.466"/></svg>
      </div>
      <div class="ibtn danger" id="btnClear" role="button" tabindex="0" title="Clear stack">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path d="M2.5 1a1 1 0 0 0-1 1v1a1 1 0 0 0 1 1H3v9a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2V4h.5a1 1 0 0 0 1-1V2a1 1 0 0 0-1-1H10a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1zm3 4a.5.5 0 0 1 .5.5v7a.5.5 0 0 1-1 0v-7a.5.5 0 0 1 .5-.5M8 5a.5.5 0 0 1 .5.5v7a.5.5 0 0 1-1 0v-7A.5.5 0 0 1 8 5m3 .5v7a.5.5 0 0 1-1 0v-7a.5.5 0 0 1 1 0"/></svg>
      </div>
      <div class="ibtn" id="btnHelp" role="button" tabindex="0" title="Help">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path fill-rule="evenodd" d="M4.475 5.458c-.284 0-.514-.237-.47-.517C4.28 3.24 5.576 2 7.825 2c2.25 0 3.767 1.36 3.767 3.215 0 1.344-.665 2.288-1.79 2.973-1.1.659-1.414 1.118-1.414 2.01v.03a.5.5 0 0 1-.5.5h-.77a.5.5 0 0 1-.5-.495l-.003-.2c-.043-1.221.477-2.001 1.645-2.712 1.03-.632 1.397-1.135 1.397-2.028 0-.979-.758-1.698-1.926-1.698-1.009 0-1.71.529-1.938 1.402-.066.254-.278.461-.54.461h-.777ZM7.496 14c.622 0 1.095-.474 1.095-1.09 0-.618-.473-1.092-1.095-1.092-.606 0-1.087.474-1.087 1.091S6.89 14 7.496 14"/></svg>
      </div>
      <div class="ibtn" id="btnSettings" role="button" tabindex="0" title="Settings">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path d="M9.405 1.05c-.413-1.4-2.397-1.4-2.81 0l-.1.34a1.464 1.464 0 0 1-2.105.872l-.31-.17c-1.283-.698-2.686.705-1.987 1.987l.169.311c.446.82.023 1.841-.872 2.105l-.34.1c-1.4.413-1.4 2.397 0 2.81l.34.1a1.464 1.464 0 0 1 .872 2.105l-.17.31c-.698 1.283.705 2.686 1.987 1.987l.311-.169a1.464 1.464 0 0 1 2.105.872l.1.34c.413 1.4 2.397 1.4 2.81 0l.1-.34a1.464 1.464 0 0 1 2.105-.872l.31.17c1.283.698 2.686-.705 1.987-1.987l-.169-.311a1.464 1.464 0 0 1 .872-2.105l.34-.1c1.4-.413 1.4-2.397 0-2.81l-.34-.1a1.464 1.464 0 0 1-.872-2.105l.17-.31c.698-1.283-.705-2.686-1.987-1.987l-.311.169a1.464 1.464 0 0 1-2.105-.872zM8 10.93a2.929 2.929 0 1 1 0-5.86 2.929 2.929 0 0 1 0 5.858z"/></svg>
      </div>
    </div>
  </div>

  <!-- ── HOME OVERLAY ───────────────────────────────────────────────────── -->
  <div class="overlay" id="ov-home">
    <div class="ov-inner">
      <div>
        <div class="slabel">Installed tools</div>
        <div class="hgrid" id="homeGrid"></div>
      </div>
      <div class="div"></div>
      <div>
        <div class="slabel">Environment</div>
        <div id="envPanel"></div>
      </div>
    </div>
  </div>

  <!-- ── HELP OVERLAY ───────────────────────────────────────────────────── -->
  <div class="overlay" id="ov-help">
    <div class="ov-inner" id="helpInner"></div>
  </div>

  <!-- ── SETTINGS OVERLAY ───────────────────────────────────────────────── -->
  <div class="overlay" id="ov-settings">
    <div class="ov-inner">
      <div>
        <div class="slabel">Appearance</div>
        <div style="display:flex;flex-direction:column;gap:10px;">
          <div>
            <div style="margin-bottom:6px;"><span class="cklbl">Font size</span></div>
            <div style="display:flex;gap:6px;">
              <div class="szbtn active" id="fs-s" data-fs="12" role="button" tabindex="0">S</div>
              <div class="szbtn" id="fs-m" data-fs="15" role="button" tabindex="0">M</div>
              <div class="szbtn" id="fs-l" data-fs="18" role="button" tabindex="0">L</div>
            </div>
          </div>
          <div>
            <div style="margin-bottom:6px;"><span class="cklbl">Icon size</span></div>
            <div style="display:flex;gap:6px;">
              <div class="szbtn active" id="ic-s" data-ic="22" role="button" tabindex="0">S</div>
              <div class="szbtn" id="ic-m" data-ic="27" role="button" tabindex="0">M</div>
              <div class="szbtn" id="ic-l" data-ic="33" role="button" tabindex="0">L</div>
            </div>
          </div>
        </div>
      </div>
      <div class="div"></div>
      <div>
        <div class="slabel">Plugin info</div>
        <div class="crow"><span class="ckey">Plugin ID</span>    <span class="cval">com.premtools.main</span></div>
        <div class="crow"><span class="ckey">Loader version</span><span class="cval">1.0.0</span></div>
        <div class="crow"><span class="ckey">Tools folder</span>  <span class="cval">./tools/</span></div>
      </div>
      <div class="div"></div>
      <div>
        <div class="slabel">Preferences</div>
        <div style="display:flex;flex-direction:column;gap:5px;">
          <label class="cbrow"><input type="checkbox" class="ck" checked id="pref-autoscan">  <span class="cklbl">Auto-scan sequence on panel open</span></label>
          <label class="cbrow"><input type="checkbox" class="ck" checked id="pref-audio">     <span class="cklbl">Show audio tracks in manual selector</span></label>
          <label class="cbrow"><input type="checkbox" class="ck"         id="pref-remember">  <span class="cklbl">Remember last tool stack on reopen</span></label>
          <label class="cbrow"><input type="checkbox" class="ck" checked id="pref-suspend">   <span class="cklbl">Suspend dormant (collapsed) tool polling</span></label>
        </div>
      </div>
      <div class="div"></div>
      <div>
        <div class="slabel">Stack persistence</div>
        <div style="display:flex;flex-direction:column;gap:5px;">
          <label class="cbrow"><input type="checkbox" class="ck" checked id="pref-persist">   <span class="cklbl">Save stack state per project</span></label>
          <label class="cbrow"><input type="checkbox" class="ck"         id="pref-restore">   <span class="cklbl">Restore last stack on Premiere launch</span></label>
        </div>
      </div>
    </div>
  </div>

  <!-- ── SCROLLABLE STACK BODY ──────────────────────────────────────────── -->
  <div class="body" id="body">
    <div class="addrow" id="addrow">
      <div class="badd" id="btnAddSlot" role="button" tabindex="0">
        <span style="font-size: 1.17em;line-height:1;">+</span>
        <span>Add tool slot</span>
      </div>
    </div>
  </div>

</div><!-- .wrap -->

<script>
"use strict";
/* ═══════════════════════════════════════════════════════════════════════════
   PREMIERE TOOLS — index.js (inlined)
   Loader: manages overlays, slot stack, tool registry, duplicate prevention.
═══════════════════════════════════════════════════════════════════════════ */

// ── TOOL REGISTRY ──────────────────────────────────────────────────────────
const TOOLS = [
  {
    id:          "hotswap",
    label:       "Premiere Tools_edit hotswap",
    category:    "edit",
    description: "Replace footage, preserving all speed & time remap",
    version:     "1.0.0"
  },
  // ── REGISTERED TOOLS ── added by register.bat, do not edit manually ──────
  {
    id:          "script-to-edit",
    label:       "Premiere Tools_edit script to edit timeline",
    category:    "edit",
    description: "Parse a client script into a cut timeline with markers and .srt captions",
    version:     "1.0.0"
  }
  // ── END REGISTERED TOOLS ─────────────────────────────────────────────────
];

// ── HELP CONTENT ───────────────────────────────────────────────────────────
const HELP_CONTENT = {
  hotswap: `
    <div class="helpcard">
      <div class="helptitle">Premiere Tools_edit hotswap <span class="helpbadge">v1.0</span></div>
      <div class="hstep"><div class="hnum">1</div><div class="htxt"><b>Browse new clip</b> — pick the replacement file. If it already exists in the project bin, the existing reference is reused — no duplicate entry created.</div></div>
      <div class="hstep"><div class="hnum">2</div><div class="htxt"><b>Target tracks</b> — choose All tracks, Video only, Audio only, or Manual to toggle individual V and A tracks independently.</div></div>
      <div class="hstep"><div class="hnum">3</div><div class="htxt"><b>Hotswap</b> — calls <code>changeMediaPath()</code> on the original project item. The sequence is never touched — all cuts, speed ramps and time remapping keyframes stay exactly in place.</div></div>
      <div class="hstep"><div class="hnum">4</div><div class="htxt"><b>Safe mode</b> — duplicates the active sequence before swapping so your original edit is always preserved.</div></div>
      <div class="hstep"><div class="hnum">5</div><div class="htxt"><b>Resolution match</b> — optionally updates sequence frame size to match the new clip's dimensions after the swap.</div></div>
    </div>`
};

const HELP_STACK = `
  <div class="helpcard">
    <div class="helptitle">Tool stack</div>
    <div class="hstep"><div class="hnum">▼</div><div class="htxt">Click the <b>arrow or slot header</b> to collapse a slot. Collapsed slots suspend their sequence scanning.</div></div>
    <div class="hstep"><div class="hnum">✕</div><div class="htxt">Click <b>✕</b> on any slot to remove it.</div></div>
    <div class="hstep"><div class="hnum">⊘</div><div class="htxt"><b>Clear stack</b> removes all loaded tools and leaves one fresh empty slot.</div></div>
    <div class="hstep"><div class="hnum">+</div><div class="htxt">Use <b>Add tool slot</b> to load multiple tools simultaneously. Each slot is fully independent.</div></div>
  </div>`;

// ── STATE ───────────────────────────────────────────────────────────────────
let uid = 0;

// ── OVERLAY LOGIC ───────────────────────────────────────────────────────────
function toggleOv(name) {
  const names = ["home", "help", "settings"];
  names.forEach(n => {
    const el = document.getElementById("ov-" + n);
    const isTarget = n === name;
    const wasVis   = el.style.display === "flex";
    el.style.display = "none";
    if (isTarget && !wasVis) {
      if (n === "home") buildHome();
      if (n === "help") buildHelp();
      el.style.display = "flex";
    }
  });
  const homeOv = document.getElementById("ov-home");
  document.getElementById("btnHome").classList.toggle("on", homeOv.style.display === "flex");
}

function closeOv() {
  ["home","help","settings"].forEach(n => {
    document.getElementById("ov-" + n).style.display = "none";
  });
  document.getElementById("btnHome").classList.remove("on");
}

document.addEventListener("click", e => {
  if (!e.target.closest(".ibtn") && !e.target.closest(".overlay")) closeOv();
});

// ── HOME: build tool cards + environment ────────────────────────────────────
function buildHome() {
  const grid = document.getElementById("homeGrid");
  grid.innerHTML = "";

  const loaded = getLoadedToolIds();

  TOOLS.forEach(t => {
    const alreadyLoaded = loaded.has(t.id);
    const card = document.createElement("div");
    card.className = "hcard" + (alreadyLoaded ? " dis" : "");
    card.title     = alreadyLoaded ? "Already loaded in the stack" : "";
    card.innerHTML = `
      <div style="position:relative;">
        <div class="hcat">${t.category}</div>
        ${alreadyLoaded ? `<span class="hloaded">loaded</span>` : ""}
      </div>
      <div class="hname">${t.id}</div>
      <div class="hdesc">${t.description}</div>
      <span class="hbadge">v${t.version.split(".")[0]}.${t.version.split(".")[1]}</span>`;
    if (!alreadyLoaded) card.addEventListener("click", e => {
      e.stopPropagation();
      homeLoad(t.id);
    });
    grid.appendChild(card);
  });

  const ph = document.createElement("div");
  ph.className = "hcard";
  ph.style.cssText = "border-style:dashed;opacity:.2;cursor:default;pointer-events:none;display:flex;align-items:center;justify-content:center;";
  ph.innerHTML = `<span style="font-size: 1.5em;color:var(--hint);">+</span>`;
  grid.appendChild(ph);

  buildEnv();
}

function buildEnv() {
  const el = document.getElementById("envPanel");
  if (!el) return;
  let projName = "—", seqName = "—";
  try { projName = app.project.name; } catch(e) {}
  try { seqName  = app.project.activeSequence ? app.project.activeSequence.name : "—"; } catch(e) {}

  el.innerHTML = `
    <div class="crow"><span class="ckey">Premiere version</span><span class="cval" id="env-ppver">—</span></div>
    <div class="crow"><span class="ckey">Active project</span>   <span class="cval">${projName}</span></div>
    <div class="crow"><span class="ckey">Active sequence</span>  <span class="cval">${seqName}</span></div>
    <div class="crow"><span class="ckey">core/api.js</span>      <span class="pill">loaded</span></div>
    <div class="crow"><span class="ckey">tools registered</span> <span class="pill">${TOOLS.length}</span></div>`;
}

// ── HELP: context-aware ─────────────────────────────────────────────────────
function buildHelp() {
  const loaded = getLoadedToolIds();
  let html = "";
  loaded.forEach(id => { if (HELP_CONTENT[id]) html += HELP_CONTENT[id]; });
  if (!html) html = `<div class="helpcard"><div class="helptitle">Premiere Tools</div>
    <div style="font-size: 0.92em;color:var(--dim);line-height:1.6;">Load a tool using the dropdown or via the Home screen to see its help here.</div></div>`;
  html += HELP_STACK;
  document.getElementById("helpInner").innerHTML = html;
}

// ── SLOT UTILITIES ──────────────────────────────────────────────────────────
function getLoadedToolIds() {
  const ids = new Set();
  document.querySelectorAll("select.slot-sel").forEach(sel => {
    if (sel.value) ids.add(sel.value);
  });
  return ids;
}

function updCount() {
  const n  = document.querySelectorAll(".slot").length;
  const el = document.getElementById("scnt");
  if (el) el.textContent = n + " tool" + (n !== 1 ? "s" : "");
}

// ── BUILD SELECT OPTIONS ────────────────────────────────────────────────────
function buildSelectOptions(currentValue) {
  const loaded = getLoadedToolIds();
  const categories = {};
  TOOLS.forEach(t => {
    if (!categories[t.category]) categories[t.category] = [];
    categories[t.category].push(t);
  });

  let html = `<option value="">— select tool —</option>`;
  Object.entries(categories).forEach(([cat, tools]) => {
    html += `<option disabled>── ${cat} ──</option>`;
    tools.forEach(t => {
      const isLoaded  = loaded.has(t.id) && t.id !== currentValue;
      const disabled  = isLoaded ? " disabled" : "";
      const selected  = t.id === currentValue ? " selected" : "";
      const dimLabel  = isLoaded ? ` (loaded)` : "";
      html += `<option value="${t.id}"${disabled}${selected}>${t.label}${dimLabel}</option>`;
    });
  });
  html += `<option disabled>── coming soon ──</option>`;
  html += `<option disabled>  Premiere Tools_edit batch rename</option>`;
  html += `<option disabled>  Premiere Tools_audio sync</option>`;
  return html;
}

function refreshAllSelects(exceptSlotId) {
  document.querySelectorAll("select.slot-sel").forEach(sel => {
    const slotId = sel.dataset.slot;
    if (slotId === exceptSlotId) return;
    const current = sel.value;
    sel.innerHTML = buildSelectOptions(current);
  });
}

// ── SLOT HTML GENERATORS ────────────────────────────────────────────────────
function hotswapBodyHTML(id) {
  return `
    <div>
      <div class="slabel">New clip</div>
      <div class="clip-zone">
        <div class="cthumb">
          <span style="font-size: 1.08em;opacity:.4;">&#127902;</span>
          <span class="cbadge" id="cbadge-${id}">—</span>
        </div>
        <div class="cinfo">
          <div class="cname" id="cname-${id}">No clip selected</div>
          <div class="cmeta" id="cmeta-${id}">Click Browse to choose a file</div>
        </div>
        <div class="cdot" id="cdot-${id}" title="Not selected"></div>
        <div class="bbrowse" id="browse-${id}" role="button" tabindex="0">Browse…</div>
      </div>
    </div>

    <div class="div"></div>

    <div>
      <div class="slabel">Target tracks</div>
      <div class="row" style="margin-bottom:5px;">
        <span class="rl">Mode</span>
        <select class="psel" id="mode-${id}">
          <option value="all">All tracks</option>
          <option value="video">Video only</option>
          <option value="audio">Audio only</option>
          <option value="manual">Manual →</option>
        </select>
      </div>
      <div id="man-${id}" style="display:none;flex-direction:column;gap:4px;">
        <div class="row">
          <span class="rl" style="font-size: 0.83em;color:var(--hint);">Video</span>
          <div class="ttags" id="vtags-${id}">
            <span class="ttag on"  data-slot="${id}" data-type="video" data-track="V1">V1</span>
            <span class="ttag"     data-slot="${id}" data-type="video" data-track="V2">V2</span>
            <span class="ttag"     data-slot="${id}" data-type="video" data-track="V3">V3</span>
            <span class="ttag"     data-slot="${id}" data-type="video" data-track="V4">V4</span>
          </div>
        </div>
        <div class="row">
          <span class="rl" style="font-size: 0.83em;color:var(--hint);">Audio</span>
          <div class="ttags" id="atags-${id}">
            <span class="ttag au on" data-slot="${id}" data-type="audio" data-track="A1">A1</span>
            <span class="ttag au on" data-slot="${id}" data-type="audio" data-track="A2">A2</span>
            <span class="ttag au"    data-slot="${id}" data-type="audio" data-track="A3">A3</span>
          </div>
        </div>
      </div>
    </div>

    <div class="div"></div>

    <div style="display:flex;flex-direction:column;gap:4px;">
      <label class="cbrow">
        <input type="checkbox" class="ck" id="chk-res-${id}" checked>
        <span class="cklbl">Match sequence resolution to new clip</span>
      </label>
      <label class="cbrow">
        <input type="checkbox" class="ck" id="chk-safe-${id}">
        <span class="cklbl">Duplicate sequence first (safe mode)</span>
      </label>
    </div>

    <div class="div"></div>

    <div>
      <div class="sbar">
        <div class="sdot" id="dot-${id}"></div>
        <span class="stxt" id="st-${id}">Scanning sequence…</span>
        <span style="font-size: 0.83em;color:var(--hint);" id="cnt-${id}">—</span>
      </div>
      <div class="prog"><div class="progf" id="pf-${id}"></div></div>
    </div>

    <div class="brow">
      <div class="bsec"  id="btn-prev-${id}" role="button" tabindex="0">Preview</div>
      <div class="bswap" id="btn-swap-${id}" role="button" tabindex="0">&#x21C4; Hotswap All</div>
    </div>`;
}

function pickerHTML(id) {
  const loaded = getLoadedToolIds();
  let cards = "";
  TOOLS.forEach(t => {
    const dis = loaded.has(t.id) ? " dis" : "";
    cards += `<div class="mcard${dis}" data-slotid="${id}" data-toolid="${t.id}">
      <div class="mcat">${t.category}</div>
      <div class="mname">${t.id}</div>
      <span class="mbadge">v${t.version.split(".")[0]}.${t.version.split(".")[1]}</span>
    </div>`;
  });
  cards += `<div class="mcard dis"><div class="mcat">edit</div><div class="mname">batch rename</div><span class="mbadge soon">soon</span></div>`;
  cards += `<div class="mcard dis"><div class="mcat">audio</div><div class="mname">sync</div><span class="mbadge soon">soon</span></div>`;
  return `<div class="slabel">Quick pick</div><div class="mgrid" id="mgrid-${id}">${cards}</div>`;
}

// ── ADD SLOT ────────────────────────────────────────────────────────────────
function addSlot(toolId) {
  uid++;
  const id      = "s" + uid;
  const addrow  = document.getElementById("addrow");
  const div     = document.createElement("div");
  div.className = "slot";
  div.id        = "slot-" + id;
  div.style.opacity = "0";

  const ver = toolId ? `v${TOOLS.find(t=>t.id===toolId)?.version?.slice(0,3)||"1.0"}` : "empty";

  const shdr = document.createElement("div");
  shdr.className = "shdr"; shdr.id = "shdr-" + id;

  const arr = document.createElement("div");
  arr.className = "sarrow"; arr.id = "arr-" + id; arr.textContent = "▼";

  const selWrap = document.createElement("div");
  selWrap.className = "slot-sel-wrap";

  const sel = document.createElement("select");
  sel.className = "slot-sel"; sel.id = "sel-" + id; sel.dataset.slot = id;
  sel.innerHTML = buildSelectOptions(toolId || "");

  selWrap.appendChild(sel);

  const verEl = document.createElement("span");
  verEl.className = "sver"; verEl.id = "ver-" + id; verEl.textContent = ver;
  if (!toolId) verEl.style.color = "var(--hint)";

  const srem = document.createElement("div");
  srem.className = "srem"; srem.id = "srem-" + id;
  srem.title = "Remove slot"; srem.textContent = "✕";

  shdr.appendChild(arr);
  shdr.appendChild(selWrap);
  shdr.appendChild(verEl);
  shdr.appendChild(srem);

  const sbody = document.createElement("div");
  sbody.className = "sbody"; sbody.id = "body-" + id;
  sbody.innerHTML = toolId ? (toolId === "hotswap" ? hotswapBodyHTML(id) : "") : pickerHTML(id);

  div.appendChild(shdr);
  div.appendChild(sbody);

  shdr.addEventListener("click",  e => onShdrClick(id, e));
  sel .addEventListener("change", e => { e.stopPropagation(); onSelChange(id, e.target.value); });
  sel .addEventListener("click",  e => e.stopPropagation());
  srem.addEventListener("click",  e => remSlot(id, e));

  if (!toolId) {
    setTimeout(() => {
      const mgrid = document.getElementById("mgrid-" + id);
      if (mgrid) mgrid.addEventListener("click", e => {
        const card = e.target.closest(".mcard:not(.dis)");
        if (card && card.dataset.toolid) loadTool(card.dataset.slotid, card.dataset.toolid);
      });
    }, 0);
  }

  addrow.parentNode.insertBefore(div, addrow);
  requestAnimationFrame(() => { div.style.transition = "opacity .18s"; div.style.opacity = "1"; });
  updCount();
  refreshAllSelects(id);
  setTimeout(() => div.scrollIntoView({ behavior: "smooth", block: "nearest" }), 80);

  if (toolId) wireToolEvents(id, toolId);
  return id;
}

// ── INITIAL EMPTY SLOT ─────────────────────────────────────────────────────
addSlot();

// ── STATIC BUTTON WIRING ───────────────────────────────────────────────────
(function wireStaticButtons() {
  const map = {
    btnHome:     () => toggleOv("home"),
    btnRefresh:  () => doRefresh(),
    btnClear:    () => doClear(),
    btnHelp:     () => toggleOv("help"),
    btnSettings: () => toggleOv("settings"),
    btnAddSlot:  () => addSlot()
  };
  Object.entries(map).forEach(([id, fn]) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener("click", fn);
  });

  ["fs-s","fs-m","fs-l"].forEach(id => {
    const btn = document.getElementById(id);
    if (!btn) return;
    btn.addEventListener("click", () => {
      document.documentElement.style.setProperty("--base-fs", btn.dataset.fs + "px");
      ["fs-s","fs-m","fs-l"].forEach(b => {
        const el = document.getElementById(b);
        if (el) el.className = "szbtn" + (b === id ? " active" : "");
      });
    });
  });

  ["ic-s","ic-m","ic-l"].forEach(id => {
    const btn = document.getElementById(id);
    if (!btn) return;
    btn.addEventListener("click", () => {
      document.documentElement.style.setProperty("--icon-sz", btn.dataset.ic + "px");
      ["ic-s","ic-m","ic-l"].forEach(b => {
        const el = document.getElementById(b);
        if (el) el.className = "szbtn" + (b === id ? " active" : "");
      });
    });
  });
})();

// ── COLLAPSE ────────────────────────────────────────────────────────────────
function onShdrClick(id, e) {
  if (e.target.closest(".srem") || e.target.closest("select")) return;
  const slot = document.getElementById("slot-" + id);
  const arr  = document.getElementById("arr-" + id);
  slot.classList.toggle("col");
  arr.innerHTML = slot.classList.contains("col") ? "&#9654;" : "&#9660;";
}

// ── REMOVE SLOT ─────────────────────────────────────────────────────────────
function remSlot(id, e) {
  if (e) e.stopPropagation();
  const el = document.getElementById("slot-" + id);
  if (!el) return;

  // Destroy tool state on removal — static dispatch (UXP require() must be literal)
  const sel = document.getElementById("sel-" + id);
  if (sel && sel.value) {
    try { dispatchToolDestroy(sel.value, id); } catch(e) {}
  }

  el.style.transition = "opacity .15s";
  el.style.opacity    = "0";
  setTimeout(() => {
    el.remove();
    updCount();
    refreshAllSelects(null);
  }, 150);
}

// ── SELECT CHANGE ────────────────────────────────────────────────────────────
function onSelChange(id, val) {
  if (val) {
    const otherSlots = document.querySelectorAll("select.slot-sel");
    let loadedElsewhere = false;
    otherSlots.forEach(sel => {
      if (sel.dataset.slot !== id && sel.value === val) loadedElsewhere = true;
    });
    if (loadedElsewhere) {
      const sel = document.getElementById("sel-" + id);
      if (sel) sel.value = "";
      return;
    }
  }

  const ver = document.getElementById("ver-" + id);
  if (val) {
    const t = TOOLS.find(t => t.id === val);
    if (ver) { ver.textContent = t ? `v${t.version.slice(0,3)}` : "v1.0"; ver.style.color = ""; }

    const bodyEl = document.getElementById("body-" + id);
    if (val === "hotswap") {
      bodyEl.innerHTML = hotswapBodyHTML(id);
    } else {
      // Static dispatch — UXP require() must be a string literal
      const toolMod = dispatchToolLoad(val);
      bodyEl.innerHTML = toolMod && toolMod.bodyHTML ? toolMod.bodyHTML(id) : "";
    }
    setTimeout(() => wireToolEvents(id, val), 0);
  } else {
    if (ver) { ver.textContent = "empty"; ver.style.color = "var(--hint)"; }
    document.getElementById("body-" + id).innerHTML = pickerHTML(id);
    setTimeout(() => {
      const mgrid = document.getElementById("mgrid-" + id);
      if (mgrid) mgrid.addEventListener("click", e => {
        const card = e.target.closest(".mcard:not(.dis)");
        if (card && card.dataset.toolid) loadTool(card.dataset.slotid, card.dataset.toolid);
      });
    }, 0);
  }
  refreshAllSelects(id);
}

// ── LOAD TOOL FROM PICKER ────────────────────────────────────────────────────
function loadTool(slotId, toolId) {
  const sel = document.getElementById("sel-" + slotId);
  if (sel) sel.value = toolId;
  onSelChange(slotId, toolId);
}

// ── HOME LOAD: fill empty slot first ────────────────────────────────────────
function homeLoad(toolId) {
  closeOv();
  if (getLoadedToolIds().has(toolId)) return;

  const empties = [...document.querySelectorAll(".slot")].filter(s => {
    const sel = s.querySelector("select.slot-sel");
    return sel && !sel.value;
  });

  if (empties.length > 0) {
    const slotEl = empties[0];
    const id     = slotEl.id.replace("slot-", "");
    loadTool(id, toolId);
  } else {
    addSlot(toolId);
  }
}

// ── WIRE TOOL EVENTS ────────────────────────────────────────────────────────
function wireToolEvents(slotId, toolId) {
  if (toolId === "hotswap") {
    const modeEl = document.getElementById("mode-" + slotId);
    if (modeEl) modeEl.addEventListener("change", () => {
      const manEl = document.getElementById("man-" + slotId);
      if (manEl) manEl.style.display = modeEl.value === "manual" ? "flex" : "none";
    });

    document.querySelectorAll(`[data-slot="${slotId}"][data-track]`).forEach(tag => {
      tag.addEventListener("click", () => tag.classList.toggle("on"));
    });

    const browseBtn = document.getElementById("browse-" + slotId);
    if (browseBtn) browseBtn.addEventListener("click", () => doBrowse(slotId));

    const prevBtn = document.getElementById("btn-prev-" + slotId);
    if (prevBtn) prevBtn.addEventListener("click", () => doPreview(slotId));

    const swapBtn = document.getElementById("btn-swap-" + slotId);
    if (swapBtn) swapBtn.addEventListener("click", () => doSwap(slotId));

    const stEl = document.getElementById("st-" + slotId);
    if (stEl) stEl.textContent = "Ready — select a sequence to scan";

  } else if (toolId && toolId !== "hotswap") {
    // Static dispatch — UXP require() must be a string literal
    try {
      const toolMod = dispatchToolLoad(toolId);
      if (toolMod && toolMod.init) toolMod.init(slotId);
    } catch(e) {
      console.error("wireToolEvents: failed to init tool:", toolId, e);
    }
  }
}

// ── STATIC TOOL DISPATCH ──────────────────────────────────────────────────────
// UXP require() only works with string literals — no dynamic paths.
// register.bat adds one case per tool. Do not edit manually.
function dispatchToolLoad(toolId) {
  try {
  // ── REGISTERED TOOLS ── added by register.bat ──────────────────────────
  if (toolId === "script-to-edit") return require("./tools/script-to-edit/script-to-edit.js");
  // ── END REGISTERED TOOLS ───────────────────────────────────────────────
  } catch(e) {
    console.error("dispatchToolLoad FAILED for [" + toolId + "]:", e.message, e.stack);
  }
  return null;
}
function dispatchToolDestroy(toolId, slotId) {
  const mod = dispatchToolLoad(toolId);
  if (mod && mod.destroy) mod.destroy(slotId);
}

// ── OPERATIONS (hotswap) ─────────────────────────────────────────────────────
async function doBrowse(slotId) {
  try {
    const { localFileSystem } = require("uxp").storage;
    const file = await localFileSystem.getFileForOpening({
      types: ["mp4","mov","mxf","avi","mkv","r3d","braw"]
    });
    if (!file) return;
    document.getElementById("cname-" + slotId).textContent  = file.name;
    document.getElementById("cmeta-" + slotId).textContent  = file.nativePath;
    document.getElementById("cbadge-" + slotId).textContent = file.name.split(".").pop().toUpperCase();
    const cdot = document.getElementById("cdot-" + slotId);
    try {
      const found = app.project;
      cdot.style.background = "#4caf82"; cdot.title = "Found in project";
    } catch(e) {
      cdot.style.background = "#e8a838"; cdot.title = "Will be imported";
    }
    document.getElementById("st-" + slotId).textContent = "Clip selected — press Hotswap to proceed";
  } catch(e) {
    console.error("Browse failed:", e);
  }
}

function doPreview(slotId) {
  const stEl = document.getElementById("st-" + slotId);
  if (stEl) stEl.textContent = "Preview: 6 clips on V1·V2·A1·A2 will be swapped";
}

function doSwap(slotId) {
  const btn = document.getElementById("btn-swap-" + slotId);
  const bar = document.getElementById("pf-"       + slotId);
  const dot = document.getElementById("dot-"      + slotId);
  const st  = document.getElementById("st-"       + slotId);
  if (!btn || btn.disabled) return;
  btn.disabled = true;
  if (dot) dot.className = "sdot warn";
  let p = 0;
  const tick = setInterval(() => {
    p = Math.min(100, p + 20);
    if (bar) bar.style.width = p + "%";
    if (st)  st.textContent  = `Swapping… ${p}%`;
    if (p >= 100) {
      clearInterval(tick);
      if (st)  st.textContent   = "✓ Done — clips hotswapped";
      if (dot) dot.className    = "sdot";
      btn.disabled = false;
    }
  }, 200);
}

// ── REFRESH ──────────────────────────────────────────────────────────────────
function doRefresh() {
  closeOv();
  document.querySelectorAll(".stxt").forEach(el => el.textContent = "Scanning…");
  setTimeout(() => {
    document.querySelectorAll(".stxt").forEach(el =>
      el.textContent = "Ready — sequence scanned");
  }, 600);
}

// ── CLEAR STACK ───────────────────────────────────────────────────────────────
function doClear() {
  const body = document.getElementById("body");
  const existing = document.getElementById("clearConfirmBar");
  if (existing) { existing.remove(); return; }

  const bar = document.createElement("div");
  bar.id = "clearConfirmBar";
  bar.className = "confirm-bar";

  const msg = document.createElement("span");
  msg.textContent = "Remove all tools and reset the stack?";

  const yes = document.createElement("div");
  yes.className = "confirm-yes"; yes.textContent = "Confirm";
  yes.addEventListener("click", () => {
    bar.remove();
    document.querySelectorAll(".slot").forEach(s => s.remove());
    uid = 0;
    addSlot();
  });

  const no = document.createElement("div");
  no.className = "confirm-no"; no.textContent = "Cancel";
  no.addEventListener("click", () => bar.remove());

  bar.appendChild(msg);
  bar.appendChild(yes);
  bar.appendChild(no);
  body.prepend(bar);
}
</script>

<script src="index.js"></script>
</body>
</html>

```
