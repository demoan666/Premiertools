# Premieretools_script_to_edit_handoff_UXP_v1.0
**Checkpoint:** 01 · March 2026  
**Status:** Production — v1.0 working (minor: home card click inconsistent draw)  
**Migrated from:** ProEdit Direct Builder (CEP)  
**Tool ID:** `script-to-edit`  
**Label:** `Premiere Tools_edit script to edit timeline`

---

## 1. What This Tool Does

Parses a client script (Excel, CSV, Word, plain text) containing timecodes and builds a fully cut Premiere sequence — with timeline markers and an `.srt` caption file.

**Workflow:** Choose video → Load script → Review editable preview → Build timeline

---

## 2. Files

```
tools/script-to-edit/
├── tool.json              ← Tool metadata
├── script-to-edit.js      ← All logic (self-contained)
└── lib/
    ├── mammoth.browser.min.js   ← Word .docx parser
    └── xlsx.full.min.js         ← Excel/CSV parser
```

**Libraries** are loaded in `index.html` head via `<script src>` — they become globals (`mammoth`, `XLSX`).  
**No separate api.js** — all tool-specific Premiere calls are inlined in `script-to-edit.js` as `LocalAPI`.

---

## 3. API Calls

### Shared (via `core/api.js`)
| Call | Purpose |
|---|---|
| `API.importOrFind(path)` | Import clip or return existing project item |
| `API.getItemInfo(item)` | Get name, fps, duration from project item |
| `API.getActiveSequence()` | Get active sequence for overlays-only mode |

### Tool-local (inlined as `LocalAPI` in script-to-edit.js)
| Call | Purpose |
|---|---|
| `LocalAPI.createSequenceFromClip(name, clip)` | `createNewSequenceFromClips()` with fallback to `createNewSequence()` |
| `LocalAPI.createSequenceEmpty(name)` | `createNewSequence()` for preset mode |
| `LocalAPI.overwriteClipToTrack(seq, clip, in, out, rec)` | Place clip on V1 via `overwriteClip()` |
| `LocalAPI.resetClipInOut(clip)` | Restore clip in/out points after build |
| `LocalAPI.addSequenceMarker(seq, t, dur, name, comment)` | Add marker at timeline position |
| `LocalAPI.writeSRT(content, filename)` | Write .srt to project folder (falls back to temp) |

---

## 4. Key Logic

### File parsing pipeline
1. `FileReader.readAsArrayBuffer()` → pass to `mammoth` (docx) or `XLSX` (xlsx/csv) or `TextDecoder` (txt)
2. Word tables → structured grid via `mammoth.convertToHtml()` → DOM parse
3. Grid → `parseStoryboard()` → timecode regex engine → `parsedCuts[]` array
4. `parsedCuts[]` → `renderPreview()` → editable row list

### Timecode regex (`parseTC`)
Accepts: `HH:MM:SS:FF`, `HH:MM:SS`, `MM:SS`, `MM.SS`, `Xh Ym Zs`, raw seconds. Ignores SMPTE frames.

### Exclusion/extraction keywords
- Exclusion: lines containing any keyword are skipped
- Extraction: finds column header or inline keyword to pull overlay/caption text

### Build sequence flow (`executeBuild`)
1. Write SRT file to project folder via `localFileSystem`
2. `createSequenceFromClips()` with first cut → fallback `createNewSequence()`
3. Loop remaining cuts → `overwriteClip()` on V1
4. Reset clip in/out points
5. Add sequence markers
6. Import SRT into project bin

### Overlays-only flow (`executeOverlaysOnly`)
Skips sequence creation — adds markers + SRT to active open sequence.

---

## 5. Known Issues

| Issue | Status |
|---|---|
| Home card click sometimes doesn't draw tool body | Intermittent — likely `setTimeout(0)` race on innerHTML parse in UXP. Not reproducible consistently. |
| `LocalAPI.writeSRT` falls back to temp folder if project unsaved | By design — shows temp path in status bar |
| Clip markers not implemented | CEP had clip markers option — not ported to UXP v1.0 |

---

## 6. CEP → UXP Migration Notes

| CEP mechanism | UXP replacement |
|---|---|
| `cs.evalScript(jsxString)` | Direct `app.*` calls — no bridge |
| `require('fs').writeFileSync()` | `localFileSystem.createFile().write()` |
| `require('path').dirname()` | String operations on `app.project.path` |
| `File.openDialog()` | `localFileSystem.getFileForOpening()` |
| `confirm()` dialog | `UI.showConfirmBar()` inline pattern |
| Node.js module bypass hack | Not needed — UXP has no Node.js injection |

---

## 7. Source

### tools/script-to-edit/tool.json
```json
{
  "id":          "script-to-edit",
  "label":       "Premiere Tools_edit script to edit timeline",
  "category":    "edit",
  "description": "Parse a client script into a cut timeline with markers and .srt captions",
  "version":     "1.0.0",
  "entry":       "tools/script-to-edit/script-to-edit.js"
}
```

### tools/script-to-edit/script-to-edit.js
```javascript
/**
 * Premiere Tools — tools/script-to-edit/script-to-edit.js
 * Script To Edit Timeline v1.0
 * Self-contained tool. All tool-specific API calls go through ./api.js
 * Shared API calls (importOrFind, getActiveSequence etc) via ../../core/api.js
 */

"use strict";

const API = require("../../core/api.js");
const UI  = require("../../core/ui.js");

// ── TOOL-LOCAL API (inlined to avoid UXP path resolution issues) ─────────────

async function writeSRT(srtContent, filename) {
  const { localFileSystem } = require("uxp").storage;
  try {
    let folder;
    try {
      const projPath = app.project.path;
      if (projPath) {
        const projFile = await localFileSystem.getEntryWithUrl("file://" + projPath);
        folder = await projFile.getParent();
      }
    } catch(e) {}
    if (!folder) folder = await localFileSystem.getTemporaryFolder();
    const file = await folder.createFile(filename, { overwrite: true });
    await file.write(srtContent, { format: localFileSystem.formats.utf8 });
    return file.nativePath;
  } catch(e) { console.error("writeSRT failed:", e); return null; }
}

function createSequenceFromClip(name, clip) {
  try {
    const seq = app.project.createNewSequenceFromClips(name, [clip], app.project.rootItem);
    if (seq) return seq;
  } catch(e) {}
  try { return app.project.createNewSequence(name, ""); } catch(e) { return null; }
}

function createSequenceEmpty(name) {
  try { return app.project.createNewSequence(name, ""); } catch(e) { return null; }
}

function overwriteClipToTrack(seq, clip, inSecs, outSecs, recordSecs) {
  try {
    const tIn  = new Time(); tIn.seconds  = inSecs;
    const tOut = new Time(); tOut.seconds = outSecs;
    const tRec = new Time(); tRec.seconds = recordSecs;
    clip.setInPoint(tIn, 1); clip.setOutPoint(tOut, 1);
    seq.videoTracks[0].overwriteClip(clip, tRec);
    return true;
  } catch(e) { return false; }
}

function resetClipInOut(clip) {
  try {
    const zero = new Time(); zero.seconds = 0;
    const full = new Time(); full.seconds = clip.getOutPoint(1).seconds;
    clip.setInPoint(zero, 1); clip.setOutPoint(full, 1);
  } catch(e) {}
}

function addSequenceMarker(seq, timeSecs, durationSecs, name, comment) {
  try {
    const m = seq.markers.createMarker(timeSecs);
    m.name = name || ""; m.comments = comment || "";
    m.end  = timeSecs + durationSecs;
    return m;
  } catch(e) { return null; }
}

const LocalAPI = { writeSRT, createSequenceFromClip, createSequenceEmpty,
                   overwriteClipToTrack, resetClipInOut, addSequenceMarker };

const ScriptToEdit = (() => {

  // ─── TOOL-LOCAL API (inlined — no separate require needed) ──────────────────

  function createSequenceFromClip(name, clip) {
    try {
      const seq = app.project.createNewSequenceFromClips(name, [clip], app.project.rootItem);
      if (seq) return seq;
    } catch(e) { console.warn("createSequenceFromClips failed, falling back:", e.message); }
    try { return app.project.createNewSequence(name, ""); }
    catch(e) { console.error("createSequence fallback failed:", e); return null; }
  }

  function createSequenceEmpty(name) {
    try { return app.project.createNewSequence(name, ""); }
    catch(e) { console.error("createSequenceEmpty failed:", e); return null; }
  }

  function overwriteClipToTrack(seq, clip, inSecs, outSecs, recordSecs) {
    try {
      const tIn = new Time(); tIn.seconds = inSecs;
      const tOut = new Time(); tOut.seconds = outSecs;
      const tRec = new Time(); tRec.seconds = recordSecs;
      clip.setInPoint(tIn, 1); clip.setOutPoint(tOut, 1);
      seq.videoTracks[0].overwriteClip(clip, tRec);
      return true;
    } catch(e) { console.error("overwriteClipToTrack failed:", e); return false; }
  }

  function resetClipInOut(clip) {
    try {
      const zero = new Time(); zero.seconds = 0;
      const full = new Time(); full.seconds = clip.getOutPoint(1).seconds;
      clip.setInPoint(zero, 1); clip.setOutPoint(full, 1);
    } catch(e) { console.warn("resetClipInOut failed:", e.message); }
  }

  function addSequenceMarker(seq, timeSecs, durationSecs, name, comment) {
    try {
      const m = seq.markers.createMarker(timeSecs);
      m.name = name || ""; m.comments = comment || "";
      m.end = timeSecs + durationSecs; return m;
    } catch(e) { console.error("addSequenceMarker failed:", e); return null; }
  }

  async function writeSRT(srtContent, filename) {
    const { localFileSystem } = require("uxp").storage;
    try {
      let folder;
      try {
        const projPath = app.project.path;
        if (projPath) {
          const projFile = await localFileSystem.getEntryWithUrl("file://" + projPath);
          folder = await projFile.getParent();
        }
      } catch(e) {}
      if (!folder) folder = await localFileSystem.getTemporaryFolder();
      const file = await folder.createFile(filename, { overwrite: true });
      await file.write(srtContent, { format: localFileSystem.formats.utf8 });
      return file.nativePath;
    } catch(e) { console.error("writeSRT failed:", e); return null; }
  }


  const state = {};

  function getState(slotId) {
    if (!state[slotId]) {
      state[slotId] = {
        clip:         null,
        clipName:     "",
        clipFps:      29.97,
        clipDuration: 0,
        clipPath:     "",
        parsedCuts:   [],
        nativeGrid:   null,
        building:     false
      };
    }
    return state[slotId];
  }

  function bodyHTML(slotId) {
    const id = slotId;
    return `
    <div class="slabel">1 — Source clip</div>
    <div class="bbrowse" id="ste-browse-${id}" role="button" tabindex="0">Choose video</div>
    <div class="clip-zone" id="ste-clipzone-${id}">
      <div class="cthumb"><span class="cbadge" id="ste-cbadge-${id}"></span></div>
      <div class="cinfo">
        <div class="cname" id="ste-cname-${id}">No clip linked</div>
        <div class="cmeta" id="ste-cmeta-${id}">Click Choose video to select your file</div>
      </div>
      <div class="cdot" id="ste-cdot-${id}"></div>
    </div>

    <div class="div"></div>

    <div class="slabel">2 — Script</div>
    <div style="display:flex;gap:6px;align-items:center;margin-bottom:6px">
      <div class="bbrowse" id="ste-filebtn-${id}" role="button" tabindex="0">Choose file</div>
      <span style="font-size:0.83em;color:var(--dim);flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" id="ste-filename-${id}">No file chosen (.xlsx .docx .csv .txt)</span>
    </div>
    <input type="file" id="ste-fileinput-${id}" accept=".docx,.xlsx,.csv,.txt" style="display:none">
    <textarea id="ste-scriptin-${id}" rows="5" style="width:100%;background:var(--bg);border:1px solid var(--border);color:var(--text);font-size:0.83em;font-family:monospace;padding:8px;border-radius:3px;resize:vertical;line-height:1.5" placeholder="Or paste timecodes directly here…&#10;e.g.  0:00 – 0:13   New Hire Onboarding&#10;      0:14 – 0:22   Employee Profile"></textarea>

    <div class="div"></div>

    <div class="slabel">3 — Build options</div>
    <div style="display:flex;flex-direction:column;gap:7px">

      <div style="display:flex;gap:8px">
        <div style="flex:1">
          <div style="font-size:0.75em;color:var(--dim);margin-bottom:3px;text-transform:uppercase;letter-spacing:.04em">Sequence name</div>
          <input type="text" id="ste-seqname-${id}" placeholder="Auto from clip name"
            style="width:100%;background:var(--bg);border:1px solid var(--border);color:var(--text);font-size:0.83em;padding:4px 6px;border-radius:3px">
        </div>
        <div style="width:90px">
          <div style="font-size:0.75em;color:var(--dim);margin-bottom:3px;text-transform:uppercase;letter-spacing:.04em">Handle (frames)</div>
          <input type="number" id="ste-handles-${id}" value="0" min="0" max="60"
            style="width:100%;background:var(--bg);border:1px solid var(--border);color:var(--text);font-size:0.83em;padding:4px 6px;border-radius:3px">
        </div>
      </div>

      <div>
        <div style="font-size:0.75em;color:var(--dim);margin-bottom:3px;text-transform:uppercase;letter-spacing:.04em">Exclusion keywords</div>
        <input type="text" id="ste-exclude-${id}" value="Delete, Skip, Omit, N/A"
          style="width:100%;background:var(--bg);border:1px solid var(--border);color:var(--text);font-size:0.83em;padding:4px 6px;border-radius:3px">
      </div>

      <div>
        <div style="font-size:0.75em;color:var(--dim);margin-bottom:3px;text-transform:uppercase;letter-spacing:.04em">Caption column / keyword</div>
        <input type="text" id="ste-extract-${id}" value="Copy"
          style="width:100%;background:var(--bg);border:1px solid var(--border);color:var(--text);font-size:0.83em;padding:4px 6px;border-radius:3px">
      </div>

      <div style="display:flex;flex-direction:column;gap:4px">
        <label class="cbrow"><input type="checkbox" class="ck" id="ste-chkseq-${id}" checked>     <span class="cklbl">Build new sequence</span></label>
        <label class="cbrow"><input type="checkbox" class="ck" id="ste-chkmarkers-${id}" checked>  <span class="cklbl">Create timeline markers</span></label>
        <label class="cbrow"><input type="checkbox" class="ck" id="ste-chksrt-${id}" checked>      <span class="cklbl">Generate .srt caption file</span></label>
      </div>
    </div>

    <div class="div"></div>

    <div id="ste-previewwrap-${id}" style="display:none">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px">
        <div style="font-size:0.75em;color:var(--dim);text-transform:uppercase;letter-spacing:.04em">Preview — editable</div>
        <span style="font-size:0.75em;color:var(--dim)" id="ste-cutsummary-${id}"></span>
      </div>
      <div style="display:flex;font-size:0.75em;color:var(--hint);border-bottom:1px solid var(--border);padding-bottom:3px;margin-bottom:2px">
        <span style="width:28px;text-align:center;flex-shrink:0">#</span>
        <span style="width:52px;text-align:center;flex-shrink:0">In</span>
        <span style="width:52px;text-align:center;flex-shrink:0">Out</span>
        <span style="width:44px;text-align:center;flex-shrink:0">Dur</span>
        <span style="flex:1;padding-left:8px">Caption text</span>
      </div>
      <div id="ste-cutslist-${id}" style="max-height:180px;overflow-y:auto;scrollbar-width:thin"></div>
    </div>

    <div class="div"></div>

    <div class="sbar">
      <div class="sdot" id="ste-dot-${id}"></div>
      <span class="stxt" id="ste-st-${id}">Select a clip to begin</span>
    </div>
    <div class="prog"><div class="progf" id="ste-pf-${id}"></div></div>

    <div class="brow">
      <div class="bsec"  id="ste-btnpreset-${id}" role="button" tabindex="0">Choose preset</div>
      <div class="bswap" id="ste-btnbuild-${id}"  role="button" tabindex="0" style="opacity:.4;pointer-events:none">Build timeline</div>
    </div>`;
  }

  function init(slotId) {
    const s = getState(slotId);

    document.getElementById(`ste-browse-${slotId}`)
      .addEventListener("click", () => browseClip(slotId));

    const fileBtn   = document.getElementById(`ste-filebtn-${slotId}`);
    const fileInput = document.getElementById(`ste-fileinput-${slotId}`);
    fileBtn.addEventListener("click", () => fileInput.click());
    fileInput.addEventListener("change", () => handleFile(slotId, fileInput));

    document.getElementById(`ste-scriptin-${slotId}`)
      .addEventListener("input", () => { s.nativeGrid = null; checkReady(slotId); });

    [`ste-exclude-${slotId}`, `ste-extract-${slotId}`].forEach(elId => {
      document.getElementById(elId).addEventListener("input", () => reparseGuarded(slotId));
    });

    document.getElementById(`ste-btnbuild-${slotId}`)
      .addEventListener("click", () => onBuildClick(slotId, false));

    document.getElementById(`ste-btnpreset-${slotId}`)
      .addEventListener("click", () => onBuildClick(slotId, true));

    UI.setStatus(`ste-dot-${slotId}`, `ste-st-${slotId}`, "ready", "Select a clip to begin");
  }

  function destroy(slotId) {
    delete state[slotId];
  }

  async function browseClip(slotId) {
    const s = getState(slotId);
    UI.setStatus(`ste-dot-${slotId}`, `ste-st-${slotId}`, "working", "Waiting for file selection…");
    try {
      const { localFileSystem } = require("uxp").storage;
      const file = await localFileSystem.getFileForOpening({
        types: ["mp4","mov","mxf","avi","mkv","r3d","braw","prores"]
      });
      if (!file) {
        UI.setStatus(`ste-dot-${slotId}`, `ste-st-${slotId}`, "ready", "Browse cancelled");
        return;
      }

      const nativePath = file.nativePath;
      const item = await API.importOrFind(nativePath);
      if (!item) {
        UI.setStatus(`ste-dot-${slotId}`, `ste-st-${slotId}`, "error", "Import failed — unsupported format");
        return;
      }

      const info = API.getItemInfo(item);
      s.clip         = item;
      s.clipName     = info.name;
      s.clipFps      = info.fps || 29.97;
      s.clipDuration = info.duration || 0;
      s.clipPath     = nativePath;

      const baseName = info.name.replace(/\.[^.]+$/, "");
      const seqEl = document.getElementById(`ste-seqname-${slotId}`);
      if (seqEl && !seqEl.value) seqEl.value = baseName + "_Edit";

      document.getElementById(`ste-cname-${slotId}`).textContent  = info.name;
      document.getElementById(`ste-cmeta-${slotId}`).textContent  =
        s.clipFps.toFixed(3) + " fps" + (s.clipDuration > 0 ? "  ·  " + fmtDur(s.clipDuration) : "");
      document.getElementById(`ste-cbadge-${slotId}`).textContent = info.name.split(".").pop().toUpperCase();
      document.getElementById(`ste-cdot-${slotId}`).style.background = "var(--green)";

      UI.setStatus(`ste-dot-${slotId}`, `ste-st-${slotId}`, "done", "✓ Clip linked — " + info.name);
      checkReady(slotId);
    } catch(e) {
      UI.setStatus(`ste-dot-${slotId}`, `ste-st-${slotId}`, "error", "Browse error: " + e.message);
    }
  }

  function handleFile(slotId, input) {
    const s    = getState(slotId);
    const file = input.files[0];
    if (!file) return;
    const ext  = file.name.split(".").pop().toLowerCase();

    const bodyEl = document.getElementById(`body-${slotId}`);

    if (ext === "pdf") {
      UI.showConfirmBar(bodyEl,
        "PDF not supported — copy text from your PDF and paste it into the text box.",
        () => {}, null);
      input.value = ""; return;
    }
    if (!["docx","xlsx","csv","txt"].includes(ext)) {
      UI.showConfirmBar(bodyEl,
        "Unsupported file type. Use .xlsx, .docx, .csv, or .txt.",
        () => {}, null);
      input.value = ""; return;
    }

    document.getElementById(`ste-filename-${slotId}`).textContent = file.name;
    s.nativeGrid = null;

    const reader = new FileReader();
    reader.onload = function(e) {
      if (ext === "docx") {
        const buf = e.target.result.slice(0);
        mammoth.convertToHtml({ arrayBuffer: e.target.result }).then(function(r) {
          if (r.value.indexOf("<table") !== -1) {
            const tmp = document.createElement("div"); tmp.innerHTML = r.value;
            const grid = [];
            tmp.querySelectorAll("tr").forEach(function(tr) {
              const row = [];
              tr.querySelectorAll("td,th").forEach(function(td) {
                let h = td.innerHTML
                  .replace(/<p[^>]*>/gi, " ").replace(/<\/p>/gi, " ")
                  .replace(/<br\s*\/?>/gi, "\n");
                const d = document.createElement("div"); d.innerHTML = h;
                row.push((d.textContent || "").trim());
              });
              grid.push(row);
            });
            s.nativeGrid = grid;
            document.getElementById(`ste-scriptin-${slotId}`).value =
              "Word table loaded (" + grid.length + " rows)";
          } else {
            mammoth.extractRawText({ arrayBuffer: buf }).then(function(rt) {
              document.getElementById(`ste-scriptin-${slotId}`).value = rt.value;
            });
          }
          checkReady(slotId);
        }).catch(function() {
          mammoth.extractRawText({ arrayBuffer: buf }).then(function(rt) {
            document.getElementById(`ste-scriptin-${slotId}`).value = rt.value;
            checkReady(slotId);
          });
        });
      } else if (ext === "xlsx" || ext === "csv") {
        try {
          const wb  = XLSX.read(new Uint8Array(e.target.result), { type: "array" });
          const ws  = wb.Sheets[wb.SheetNames[0]];
          s.nativeGrid = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "", blankrows: false });
          document.getElementById(`ste-scriptin-${slotId}`).value =
            XLSX.utils.sheet_to_csv(ws, { FS: "\t", blankrows: false })
              .replace(/^\uFEFF/, "").trim();
          checkReady(slotId);
        } catch(err) {
          const dec = new TextDecoder("utf-8");
          document.getElementById(`ste-scriptin-${slotId}`).value =
            dec.decode(e.target.result).replace(/^\uFEFF/, "").trim();
          checkReady(slotId);
        }
      } else {
        document.getElementById(`ste-scriptin-${slotId}`).value =
          new TextDecoder("utf-8").decode(e.target.result).replace(/^\uFEFF/, "").trim();
        checkReady(slotId);
      }
    };
    reader.readAsArrayBuffer(file);
  }

  function parseTC(raw) {
    if (!raw) return null;
    const s = raw.trim(); let m;
    m = s.match(/^(\d{1,2}):(\d{2}):(\d{2}):(\d{2})$/);         if (m) return +m[1]*3600+ +m[2]*60+ +m[3];
    m = s.match(/^(\d{1,2}):(\d{2}):(\d{2}(?:\.\d+)?)$/);        if (m) return +m[1]*3600+ +m[2]*60+parseFloat(m[3]);
    m = s.match(/^(\d{1,2}):(\d{2}(?:\.\d+)?)$/);                 if (m) return +m[1]*60+parseFloat(m[2]);
    m = s.match(/^(\d{1,2})\.(\d{2})$/);                          if (m) return +m[1]*60+ +m[2];
    m = s.match(/^(?:(\d+)\s*(?:h|hr|hrs))?\s*(?:(\d+)\s*(?:m|min))?\s*(?:(\d+(?:\.\d+)?)\s*(?:s|sec))?$/i);
    if (m && (m[1]||m[2]||m[3])) return (+m[1]||0)*3600+(+m[2]||0)*60+parseFloat(m[3]||0);
    m = s.match(/^(\d+(?:\.\d+)?)$/); if (m) return parseFloat(m[1]);
    return null;
  }

  function splitCsvLine(str, sep) {
    if (sep === "\t") return str.split("\t");
    let result=[], inQ=false, cur="";
    for (let c=0; c<str.length; c++) {
      const ch = str[c];
      if (ch === '"') inQ = !inQ;
      else if (ch === sep && !inQ) { result.push(cur); cur = ""; }
      else cur += ch;
    }
    result.push(cur); return result;
  }

  function parseStoryboard(slotId) {
    const s = getState(slotId);
    const text         = document.getElementById(`ste-scriptin-${slotId}`).value;
    const excludeWords = document.getElementById(`ste-exclude-${slotId}`).value
      .toLowerCase().split(",").map(w => w.trim()).filter(Boolean);
    const extractWords = document.getElementById(`ste-extract-${slotId}`).value
      .toLowerCase().split(",").map(w => w.trim()).filter(Boolean);

    const SEP    = "\\s*(?:–|—|-{1,2}|to|→|~|\\/)\\s*";
    const TCTOK  = "([\\d][^\\s–—\\-→~\\/]{0,15})";
    const lineRe = new RegExp(TCTOK + SEP + TCTOK + "(.*)", "i");

    let grid = [];
    if (s.nativeGrid) {
      grid = s.nativeGrid;
    } else {
      const lines = text.split(/\r?\n/);
      let sep = "\t";
      if (text.substring(0,1000).indexOf("\t") === -1 && text.substring(0,1000).indexOf(",") !== -1) sep = ",";
      lines.forEach(function(l) {
        grid.push(l.indexOf(sep) !== -1
          ? splitCsvLine(l, sep).map(c => c.trim().replace(/^['"]|['"]$/g, ""))
          : [l.trim()]);
      });
    }

    let copyColIndex = -1, isTabular = false, exactMatches = [];
    for (let h = 0; h < Math.min(20, grid.length); h++) {
      if (grid[h].length > 1) {
        for (let c = 0; c < grid[h].length; c++) {
          const col = String(grid[h][c]).toLowerCase().trim();
          for (let w = 0; w < extractWords.length; w++) {
            if (col === extractWords[w] || col.indexOf(extractWords[w]) !== -1) {
              copyColIndex = c; isTabular = true;
              if (col === extractWords[w]) exactMatches.push(extractWords[w]);
              break;
            }
          }
          if (isTabular) break;
        }
      }
      if (isTabular) break;
    }

    const cuts = []; let excluded = 0;
    for (let r = 0; r < grid.length; r++) {
      const row = grid[r]; if (!row || !row.length) continue;
      const full = row.join(" ");
      const m = full.match(lineRe); if (!m) continue;
      const st = parseTC(m[1]), en = parseTC(m[2]);
      if (st === null || en === null || en <= st) continue;

      let overlay = "";
      if (isTabular && copyColIndex !== -1) {
        let colBlock = row.length > copyColIndex ? String(row[copyColIndex]) : "";
        let searchBlock = full, la = 0;
        for (let j = r+1; j < grid.length && la < 15; j++) {
          if (grid[j].join(" ").match(lineRe)) break;
          const nc = grid[j].length > copyColIndex ? String(grid[j][copyColIndex]) : "";
          if (nc.trim()) colBlock += "\n" + nc.trim();
          searchBlock += "\n" + grid[j].join(" "); la++;
        }
        let found = false;
        for (let k = 0; k < extractWords.length; k++) {
          const idx = colBlock.toLowerCase().indexOf(extractWords[k]);
          if (idx !== -1) {
            overlay = colBlock.substring(idx + extractWords[k].length)
              .replace(/^[:\s\-]+/, "").split("\n")[0].trim();
            found = true; break;
          }
        }
        if (!found && exactMatches.length) overlay = colBlock.trim();
        if (excludeWords.some(w => w && searchBlock.toLowerCase().indexOf(w) !== -1)) { excluded++; continue; }
      } else {
        let block = full, la = 0;
        for (let j = r+1; j < grid.length && la < 10; j++) {
          const ah = grid[j].join(" "); if (!ah.trim()) continue; la++;
          if (ah.match(lineRe)) break; block += "\n" + ah;
        }
        if (excludeWords.some(w => w && block.toLowerCase().indexOf(w) !== -1)) { excluded++; continue; }
        for (let k = 0; k < extractWords.length; k++) {
          const idx = block.toLowerCase().indexOf(extractWords[k]);
          if (idx !== -1) {
            overlay = block.substring(idx + extractWords[k].length)
              .replace(/^[:\s\-]+/, "").trim().split("\n")[0].trim();
            break;
          }
        }
      }
      cuts.push({ id: "c_" + r + "_" + Date.now(), start: st, end: en, startRaw: m[1], endRaw: m[2], overlay });
    }
    return { cuts, excluded };
  }

  function reparseGuarded(slotId) {
    const s = getState(slotId);
    const snapshot = {};
    s.parsedCuts.forEach(c => { snapshot[c.id] = { overlay: c.overlay, startRaw: c.startRaw, endRaw: c.endRaw }; });
    checkReady(slotId);
    s.parsedCuts.forEach(c => {
      if (snapshot[c.id]) {
        c.overlay  = snapshot[c.id].overlay;
        c.startRaw = snapshot[c.id].startRaw;
        c.endRaw   = snapshot[c.id].endRaw;
      }
    });
  }

  function checkReady(slotId) {
    const s    = getState(slotId);
    const text = document.getElementById(`ste-scriptin-${slotId}`).value.trim();
    if (text) {
      const result = parseStoryboard(slotId);
      s.parsedCuts = result.cuts;
      renderPreview(slotId, result.cuts, result.excluded);
    } else {
      s.parsedCuts = [];
      document.getElementById(`ste-previewwrap-${slotId}`).style.display = "none";
    }
    updateBuildBtn(slotId);
  }

  function updateBuildBtn(slotId) {
    const s   = getState(slotId);
    const btn = document.getElementById(`ste-btnbuild-${slotId}`);
    if (!btn) return;
    const ready = s.clip && s.parsedCuts.length > 0;
    btn.style.opacity       = ready ? "1"    : "0.4";
    btn.style.pointerEvents = ready ? "auto" : "none";
    btn.textContent = ready
      ? `Build timeline — ${s.parsedCuts.length} cuts`
      : (s.clip ? "Load a script to continue" : "Select a clip first");
  }

  function updateCutData(slotId, id, field, value) {
    const cut = getState(slotId).parsedCuts.find(c => c.id === id);
    if (!cut) return;
    if (field === "startRaw" || field === "endRaw") {
      cut[field] = value;
      const parsed = parseTC(value);
      if (parsed !== null) cut[field.replace("Raw", "")] = parsed;
    } else if (field === "overlay") {
      cut.overlay = value;
    }
  }

  function renderPreview(slotId, cuts, excluded) {
    const wrap    = document.getElementById(`ste-previewwrap-${slotId}`);
    const list    = document.getElementById(`ste-cutslist-${slotId}`);
    const summary = document.getElementById(`ste-cutsummary-${slotId}`);
    if (!list) return;

    summary.textContent = cuts.length + " cuts · " + excluded + " excluded";
    wrap.style.display  = cuts.length ? "block" : "none";
    list.innerHTML      = "";

    cuts.forEach(function(cut, i) {
      const row = document.createElement("div");
      row.style.cssText = "display:flex;border-bottom:1px solid var(--border);padding:2px 0;align-items:flex-start";

      const num = document.createElement("span");
      num.style.cssText = "width:28px;text-align:center;font-size:0.75em;color:var(--dim);padding-top:3px;flex-shrink:0";
      num.textContent = String(i+1).padStart(2, "0");

      const inEl = document.createElement("input");
      inEl.type = "text"; inEl.value = fmtTime(cut.start);
      inEl.style.cssText = "width:52px;flex-shrink:0;background:transparent;border:1px solid transparent;color:#7ec8ff;font-family:monospace;font-size:0.83em;text-align:center;border-radius:2px;padding:1px";
      inEl.addEventListener("change", function() { updateCutData(slotId, cut.id, "startRaw", inEl.value); });

      const outEl = document.createElement("input");
      outEl.type = "text"; outEl.value = fmtTime(cut.end);
      outEl.style.cssText = inEl.style.cssText;
      outEl.addEventListener("change", function() { updateCutData(slotId, cut.id, "endRaw", outEl.value); });

      const dur = document.createElement("span");
      dur.style.cssText = "width:44px;text-align:center;font-size:0.75em;color:var(--dim);font-family:monospace;padding-top:3px;flex-shrink:0";
      dur.textContent = fmtTime(cut.end - cut.start);

      const ta = document.createElement("textarea");
      ta.value = cut.overlay || "";
      ta.rows  = 1;
      ta.style.cssText = "flex:1;background:transparent;border:1px solid transparent;color:var(--text);font-size:0.83em;padding:1px 4px;border-radius:2px;resize:none;overflow:hidden;min-height:16px;line-height:1.3";
      ta.addEventListener("input",  function() { ta.style.height = "auto"; ta.style.height = ta.scrollHeight + "px"; });
      ta.addEventListener("change", function() { updateCutData(slotId, cut.id, "overlay", ta.value); });

      row.appendChild(num); row.appendChild(inEl); row.appendChild(outEl);
      row.appendChild(dur); row.appendChild(ta);
      list.appendChild(row);
      setTimeout(function() { ta.style.height = ta.scrollHeight + "px"; }, 0);
    });
  }

  function fmtSrtTime(secs) {
    const h  = Math.floor(secs / 3600);
    const m  = Math.floor((secs % 3600) / 60);
    const s  = Math.floor(secs % 60);
    const ms = Math.floor((secs % 1) * 1000);
    return pad(h) + ":" + pad(m) + ":" + pad(s) + "," + String(ms).padStart(3, "0");
  }

  function buildSrtContent(cuts, fps, handle) {
    let srt = "", idx = 1, t = 0;
    cuts.forEach(function(c) {
      const d = (c.end + (handle/fps)) - Math.max(0, c.start - (handle/fps));
      if (c.overlay) srt += idx++ + "\n" + fmtSrtTime(t) + " --> " + fmtSrtTime(t + d) + "\n" + c.overlay + "\n\n";
      t += d;
    });
    return srt;
  }

  function fmtTime(s)  { return pad(Math.floor(s/60)) + ":" + pad(Math.floor(s%60)); }
  function fmtDur(s)   { return pad(Math.floor(s/3600)) + ":" + pad(Math.floor((s%3600)/60)) + ":" + pad(Math.floor(s%60)); }
  function pad(n)      { return String(n).padStart(2, "0"); }

  function onBuildClick(slotId, usePreset) {
    const s = getState(slotId);
    if (!s.clip || !s.parsedCuts.length || s.building) return;
    const buildSeq = document.getElementById(`ste-chkseq-${slotId}`).checked;
    if (buildSeq) {
      executeBuild(slotId, usePreset);
    } else {
      UI.showConfirmBar(
        document.getElementById(`body-${slotId}`),
        "This will add markers/SRT to your ACTIVE open sequence. Proceed?",
        () => executeOverlaysOnly(slotId), null
      );
    }
  }

  async function executeBuild(slotId, usePreset) {
    const s      = getState(slotId);
    s.building   = true;
    const cuts   = s.parsedCuts;
    const fps    = s.clipFps;
    const handle = parseInt(document.getElementById(`ste-handles-${slotId}`).value) || 0;
    const seqName = document.getElementById(`ste-seqname-${slotId}`).value.trim()
                    || s.clipName.replace(/\.[^.]+$/, "") + "_Edit";
    const doMarkers = document.getElementById(`ste-chkmarkers-${slotId}`).checked;
    const doSrt     = document.getElementById(`ste-chksrt-${slotId}`).checked;

    UI.setStatus(`ste-dot-${slotId}`, `ste-st-${slotId}`, "working", "Building sequence…");
    UI.setProgress(`ste-pf-${slotId}`, 5);

    try {
      let srtPath = "";
      if (doSrt) {
        const srtContent = buildSrtContent(cuts, fps, handle);
        if (srtContent) srtPath = await writeSRT(srtContent, seqName + "_Captions.srt") || "";
      }
      UI.setProgress(`ste-pf-${slotId}`, 15);

      const seq = usePreset
        ? createSequenceEmpty(seqName)
        : createSequenceFromClip(seqName, s.clip);
      if (!seq) throw new Error("Could not create sequence. Make sure a project is open.");

      UI.setProgress(`ste-pf-${slotId}`, 25);

      const autoPlacedFirst = !usePreset;
      let recSecs = 0;
      if (autoPlacedFirst && cuts.length > 0) {
        const c0 = cuts[0];
        recSecs = (c0.end + handle/fps) - Math.max(0, c0.start - handle/fps);
      }

      const startIdx = autoPlacedFirst ? 1 : 0;
      for (let i = startIdx; i < cuts.length; i++) {
        const c       = cuts[i];
        const inSecs  = Math.max(0, c.start - handle/fps);
        const outSecs = Math.min(s.clipDuration || 999999, c.end + handle/fps);
        overwriteClipToTrack(seq, s.clip, inSecs, outSecs, recSecs);
        recSecs += outSecs - inSecs;
        UI.setProgress(`ste-pf-${slotId}`, 25 + Math.round(55 * i / cuts.length));
      }

      resetClipInOut(s.clip);

      if (doMarkers) {
        let t = 0;
        cuts.forEach(function(c) {
          const d = (c.end + handle/fps) - Math.max(0, c.start - handle/fps);
          if (c.overlay) addSequenceMarker(seq, t, d, "Overlay Text", c.overlay);
          t += d;
        });
      }

      if (srtPath) API.importOrFind(srtPath);

      UI.setProgress(`ste-pf-${slotId}`, 100);
      let msg = `✓ Done — ${cuts.length} cuts placed in "${seqName}"`;
      if (doMarkers) msg += " · markers added";
      if (srtPath)   msg += " · .srt imported to bin";
      UI.setStatus(`ste-dot-${slotId}`, `ste-st-${slotId}`, "done", msg);

    } catch(e) {
      UI.setStatus(`ste-dot-${slotId}`, `ste-st-${slotId}`, "error", "Error: " + e.message);
      console.error("script-to-edit executeBuild:", e);
    } finally {
      s.building = false;
      UI.setProgress(`ste-pf-${slotId}`, 0);
      updateBuildBtn(slotId);
    }
  }

  async function executeOverlaysOnly(slotId) {
    const s    = getState(slotId);
    s.building = true;
    const seq  = API.getActiveSequence();
    if (!seq) {
      UI.setStatus(`ste-dot-${slotId}`, `ste-st-${slotId}`, "error", "No active sequence — open one first");
      s.building = false; return;
    }
    const cuts    = s.parsedCuts;
    const fps     = s.clipFps;
    const handle  = parseInt(document.getElementById(`ste-handles-${slotId}`).value) || 0;
    const seqName = seq.name || "sequence";
    const doMarkers = document.getElementById(`ste-chkmarkers-${slotId}`).checked;
    const doSrt     = document.getElementById(`ste-chksrt-${slotId}`).checked;

    UI.setStatus(`ste-dot-${slotId}`, `ste-st-${slotId}`, "working", "Applying to active sequence…");
    try {
      let srtPath = "";
      if (doSrt) {
        const srtContent = buildSrtContent(cuts, fps, handle);
        if (srtContent) srtPath = await writeSRT(srtContent, seqName + "_Captions.srt") || "";
      }
      if (doMarkers) {
        let t = 0;
        cuts.forEach(function(c) {
          const d = (c.end + handle/fps) - Math.max(0, c.start - handle/fps);
          if (c.overlay) addSequenceMarker(seq, t, d, "Overlay Text", c.overlay);
          t += d;
        });
      }
      if (srtPath) API.importOrFind(srtPath);

      let msg = "✓ Applied to active sequence";
      if (doMarkers) msg += " · markers added";
      if (srtPath)   msg += " · .srt imported to bin";
      UI.setStatus(`ste-dot-${slotId}`, `ste-st-${slotId}`, "done", msg);
    } catch(e) {
      UI.setStatus(`ste-dot-${slotId}`, `ste-st-${slotId}`, "error", "Error: " + e.message);
    } finally {
      s.building = false;
    }
  }

  return { bodyHTML, init, destroy };

})();

module.exports = ScriptToEdit;

```

---

## 8. Hotswap Tool (also at Checkpoint 01)

### tools/hotswap/hotswap.js
```javascript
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

```
