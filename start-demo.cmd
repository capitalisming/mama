@echo off
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Node.js is required. Install Node.js 24 and reopen this file.
  pause
  exit /b 1
)
echo Keep this window open during the demo. Press Ctrl+C to stop.
node tests\server.cjs --open
if errorlevel 1 pause
