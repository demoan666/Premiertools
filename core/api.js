/**
 * Premiere Tools — tools/script-to-edit/api.js
 * Tool-specific Premiere DOM wrappers for script-to-edit.
 * These functions are only used by this tool — they do not belong in core/api.js.
 */

"use strict";

const ScriptToEditAPI = (() => {

  // ─── SEQUENCE CREATION ──────────────────────────────────────────────────────

  function createSequenceFromClip(name, clip) {
    try {
      const seq = app.project.createNewSequenceFromClips(name, [clip], app.project.rootItem);
      if (seq) return seq;
    } catch(e) {
      console.warn("createSequenceFromClips failed, falling back:", e.message);
    }
    try {
      return app.project.createNewSequence(name, "");
    } catch(e) {
      console.error("createSequenceEmpty fallback failed:", e);
      return null;
    }
  }

  function createSequenceEmpty(name) {
    try {
      return app.project.createNewSequence(name, "");
    } catch(e) {
      console.error("createSequenceEmpty failed:", e);
      return null;
    }
  }

  // ─── TIMELINE EDITING ───────────────────────────────────────────────────────

  function overwriteClipToTrack(seq, clip, inSecs, outSecs, recordSecs) {
    try {
      const tIn  = new Time(); tIn.seconds  = inSecs;
      const tOut = new Time(); tOut.seconds = outSecs;
      const tRec = new Time(); tRec.seconds = recordSecs;
      clip.setInPoint(tIn,   1);
      clip.setOutPoint(tOut, 1);
      seq.videoTracks[0].overwriteClip(clip, tRec);
      return true;
    } catch(e) {
      console.error("overwriteClipToTrack failed:", e);
      return false;
    }
  }

  function resetClipInOut(clip) {
    try {
      const zero = new Time(); zero.seconds = 0;
      const full = new Time(); full.seconds = clip.getOutPoint(1).seconds;
      clip.setInPoint(zero,  1);
      clip.setOutPoint(full, 1);
    } catch(e) {
      console.warn("resetClipInOut failed (non-critical):", e.message);
    }
  }

  // ─── MARKERS ────────────────────────────────────────────────────────────────

  function addSequenceMarker(seq, timeSecs, durationSecs, name, comment) {
    try {
      const m    = seq.markers.createMarker(timeSecs);
      m.name     = name    || "";
      m.comments = comment || "";
      m.end      = timeSecs + durationSecs;
      return m;
    } catch(e) {
      console.error("addSequenceMarker failed:", e);
      return null;
    }
  }

  // ─── SRT FILE WRITE ─────────────────────────────────────────────────────────
  // Writes to project folder if project is saved, falls back to temp folder.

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
      } catch(e) { /* project not saved yet — fall through to temp */ }

      if (!folder) folder = await localFileSystem.getTemporaryFolder();

      const file = await folder.createFile(filename, { overwrite: true });
      await file.write(srtContent, { format: localFileSystem.formats.utf8 });
      return file.nativePath;
    } catch(e) {
      console.error("writeSRT failed:", e);
      return null;
    }
  }

  // ─── EXPORTS ────────────────────────────────────────────────────────────────

  return {
    createSequenceFromClip,
    createSequenceEmpty,
    overwriteClipToTrack,
    resetClipInOut,
    addSequenceMarker,
    writeSRT
  };

})();

module.exports = ScriptToEditAPI;
