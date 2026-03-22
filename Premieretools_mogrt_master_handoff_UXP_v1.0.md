# Premieretools_mogrt_master_handoff_UXP_v1.0
**Checkpoint:** — (not started)  
**Status:** PLACEHOLDER — conversion pending  
**Source:** Dynamic EGP Template (CEP) + MOGRT Manager (CEP, unfinished)  
**Tool ID:** `mogrt-master` (proposed)  
**Label:** `Premieretools_edit_mogrt_master` (proposed)

---

## Conversion Plan

**Architecture decision:** Option C — EGP's working logic + MOGRT Manager's 3-module UI.

### 3 modules:
1. **MOGRT Import (Batch)** — reads folder of .mogrt files, maps to sequence/clip markers, injects text. ✅ Logic confirmed working in CEP.
2. **MOGRT Swap (Batch)** — replaces selected timeline MOGRTs with new template, preserves text. ✅ Logic confirmed working in CEP.
3. **MOGRT Properties (Batch)** — scan selected MOGRTs for common editable properties. 🔜 Placeholder — logic not yet written.

### Files to create:
```
tools/mogrt-master/
├── tool.json
├── mogrt-master.js     ← all 3 modules + LocalAPI inline
└── register.bat
```

### Key API calls to port:
| CEP | UXP |
|---|---|
| `seq.importMGT(path, ticks, trackIdx, 0)` | Identical — confirmed in UXP DOM |
| `clip.getMGTComponent().properties` | Identical |
| `params[n].getValue() / setValue()` | Identical |
| `seq.getSelection()` | Identical |
| `window.cep.fs.showOpenDialog()` | `localFileSystem.getFileForOpening()` |
| `window.cep.fs.readdir()` | `folder.getEntries()` via `localFileSystem` |
| `Folder.selectDialog()` | `localFileSystem.getFolderForOpening()` |
| `$.sleep(1000)` settle | `await new Promise(r => setTimeout(r, 1000))` |

### Known quirks to carry over:
- **1-second settle** between `importMGT()` and `getMGTComponent()` — required for Premiere to finish processing the MOGRT before properties are accessible. Test without it in UXP first.
- **`replaceTextEditValue()`** — custom JSON string slicer for MOGRT `textEditValue` property. Portable as-is.
- **Pass 1 / Pass 2 / Pass 3 pattern** for swap — collect data, remove old clips (reverse order), import new. Do not change this pattern.
- **Folder picker UX** — native `getFolderForOpening()` with path stored in UXP localStorage. Auto-populates on reopen.

### Module 3 placeholder behaviour:
Show "Coming soon" state with a scan button that logs to console. Activate when logic is ready.

---

## Source (CEP originals — for reference during conversion)

CEP source files are in: `ProEdit_complete_handoff_CEP.md` (archived)

Fill this section with UXP source after conversion is complete.
