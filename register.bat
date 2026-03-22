@echo off
REM ─────────────────────────────────────────────────────────────────────────
REM  Premiere Tools — register-tool: script-to-edit
REM  Run ONCE from the PremierTools\ root folder.
REM  Double-click this file OR run: register.bat from PremierTools\
REM  Idempotent — safe to run multiple times.
REM ─────────────────────────────────────────────────────────────────────────

cd /d "%~dp0..\.."
echo Working directory: %CD%

REM ── Step 1: Add library <script src> tags before END TOOL LIBRARIES comment
powershell -NoProfile -Command ^
  "$f='index.html'; $c=[IO.File]::ReadAllText((Resolve-Path $f),[Text.Encoding]::UTF8);" ^
  "if($c -notmatch 'mammoth\.browser\.min\.js'){" ^
  "  $tag='<script src=""tools/script-to-edit/lib/mammoth.browser.min.js""></script>`n<script src=""tools/script-to-edit/lib/xlsx.full.min.js""></script>';" ^
  "  $c=$c -replace '<!-- -- END TOOL LIBRARIES',(\"$tag`n<!-- -- END TOOL LIBRARIES\");" ^
  "  [IO.File]::WriteAllText((Resolve-Path $f),$c,[Text.Encoding]::UTF8);" ^
  "  Write-Host 'Libraries added to index.html';" ^
  "}else{Write-Host 'Libraries already present. Skipped.'}"

REM ── Step 2: Add to TOOLS array before END REGISTERED TOOLS comment
powershell -NoProfile -Command ^
  "$f='index.html'; $c=[IO.File]::ReadAllText((Resolve-Path $f),[Text.Encoding]::UTF8);" ^
  "if($c -notmatch '\"script-to-edit\"'){" ^
  "$entry=',`n  {`n    id:          \"script-to-edit\",`n    label:       \"Premiere Tools_edit script to edit timeline\",`n    category:    \"edit\",`n    description: \"Parse a client script into a cut timeline with markers and .srt captions\",`n    version:     \"1.0.0\"`n  }';" ^
  "$c=$c -replace '(// -- END REGISTERED TOOLS -{1,})',\"$entry`n  `$1\";" ^
  "[IO.File]::WriteAllText((Resolve-Path $f),$c,[Text.Encoding]::UTF8);" ^
  "Write-Host 'TOOLS entry added.';" ^
  "}else{Write-Host 'TOOLS entry already present. Skipped.'}"

REM ── Step 3: Add dispatch case before END REGISTERED TOOLS in dispatchToolLoad
powershell -NoProfile -Command ^
  "$f='index.html'; $c=[IO.File]::ReadAllText((Resolve-Path $f),[Text.Encoding]::UTF8);" ^
  "if($c -notmatch 'script-to-edit.*script-to-edit\.js'){" ^
  "$line='  if (toolId === ""script-to-edit"") return require(""./tools/script-to-edit/script-to-edit.js"");';" ^
  "$c=$c -replace '(// -- END REGISTERED TOOLS -{1,}\r?\n})',\"`$line`n  `$1\";" ^
  "[IO.File]::WriteAllText((Resolve-Path $f),$c,[Text.Encoding]::UTF8);" ^
  "Write-Host 'Dispatch case added.';" ^
  "}else{Write-Host 'Dispatch case already present. Skipped.'}"

REM ── Step 4: Add entry to tools-manifest.json
powershell -NoProfile -Command ^
  "$f='tools-manifest.json'; $c=[IO.File]::ReadAllText((Resolve-Path $f),[Text.Encoding]::UTF8);" ^
  "if($c -notmatch 'script-to-edit'){" ^
  "$entry=',`n    {`n      ""id"":          ""script-to-edit"",`n      ""label"":       ""Premiere Tools_edit script to edit timeline"",`n      ""category"":    ""edit"",`n      ""description"": ""Parse a client script into a cut timeline with markers and .srt captions"",`n      ""version"":     ""1.0.0"",`n      ""entry"":       ""tools/script-to-edit/script-to-edit.js""`n    }';" ^
  "$c=$c -replace '(\s*\]\s*\})',\"$entry`n  ]`n}\");" ^
  "[IO.File]::WriteAllText((Resolve-Path $f),$c,[Text.Encoding]::UTF8);" ^
  "Write-Host 'tools-manifest.json updated.';" ^
  "}else{Write-Host 'tools-manifest.json already has script-to-edit. Skipped.'}"

echo.
echo Done. Hit Reload in UDT.
pause
