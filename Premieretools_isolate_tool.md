# Premieretools_isolate_tool
**Purpose:** Step-by-step guide to extract any PremierTools tool and run it as a standalone UXP plugin.  
**When to use:** When a tool is mature enough to be distributed independently.

---

## What "isolating" means

A tool inside PremierTools runs inside the wrapper's panel. An isolated tool runs as its own independent UXP plugin — its own panel, its own manifest, its own plugin ID. End users don't need PremierTools installed.

---

## What you need

The tool must export `{ bodyHTML, init, destroy }` — all tools built to the PremierTools standard already do.

---

## Step-by-step

### 1. Create the standalone plugin folder

```
Premieretools_[toolname]_standalone/
├── manifest.json
├── index.html
├── index.js
├── core/
│   ├── api.js          ← copy from PremierTools/core/api.js
│   └── ui.js           ← copy from PremierTools/core/ui.js
└── tool/
    ├── tool.json       ← copy from PremierTools/tools/[toolname]/
    ├── [toolname].js   ← copy from PremierTools/tools/[toolname]/
    └── lib/            ← copy if tool has libraries
```

### 2. manifest.json

```json
{
  "id": "com.premtools.[toolname].standalone",
  "name": "Premieretools [Toolname]",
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
      "label": { "default": "Premieretools [Toolname]" },
      "minimumSize": { "width": 280, "height": 400 },
      "preferredSize": { "width": 320, "height": 600 },
      "maximumSize": { "width": 800, "height": 2000 }
    }
  ],
  "requiredPermissions": {
    "localFileSystem": "request"
  }
}
```

### 3. index.html (minimal standalone shell)

```html
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>Premieretools [Toolname]</title>
<!-- Add tool library script tags here if needed -->
<style>
/* paste wrapper CSS variables block here from PremierTools/index.html :root section */
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { background: #1a1a1a; color: #d4d4d4; font-family: -apple-system, "Segoe UI", sans-serif; font-size: 13px; height: 100%; overflow: hidden; }
.wrap { display: flex; flex-direction: column; height: 100vh; padding: 10px; }
</style>
</head>
<body>
<div class="wrap" id="toolBody"></div>
<script src="index.js"></script>
<script src="tool/[toolname].js"></script>
<script>
(function() {
  const Tool = require("./tool/[toolname].js");
  const body = document.getElementById("toolBody");
  body.innerHTML = Tool.bodyHTML("standalone");
  setTimeout(() => Tool.init("standalone"), 0);
})();
</script>
</body>
</html>
```

### 4. index.js (minimal lifecycle)

```javascript
const { entrypoints } = require("uxp");
entrypoints.setup({
  panels: {
    mainPanel: {
      show(rootNode) { console.log("Premieretools [Toolname] shown"); }
    }
  }
});
```

### 5. Fix require() paths in [toolname].js

The tool uses `require("../../core/api.js")` — update to `require("./core/api.js")` since the folder structure changes.

```
Find:    require("../../core/api.js")
Replace: require("./core/api.js")

Find:    require("../../core/ui.js")
Replace: require("./core/ui.js")
```

### 6. Load in UDT

Add Plugin → select `manifest.json` → Load.

---

## Notes

- The `slotId` parameter throughout the tool becomes the static string `"standalone"` — this is fine, the tool is designed for it.
- The wrapper's font/icon size scaling is not included — the standalone shell uses a fixed font size. Add it back if needed.
- `register.bat` is not needed for standalone — it's wrapper-specific.
- Distribution: package as `.ccx` via UDT → ••• → Package.

---

## Cost estimate

| Step | Time |
|---|---|
| Copy files + create folder structure | 5 min |
| Write manifest + minimal shell | 10 min |
| Fix require() paths | 5 min |
| Test in UDT | 10 min |
| **Total** | **~30 min per tool** |
