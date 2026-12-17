@echo off
cd /d "%~dp0"
where node >nul 2>&1 || (echo Node.js 24 required & pause & exit /b 1)
if not exist "dialogue\runtime\t-lite.gguf" (
 echo Downloading T-Lite and llama.cpp for Windows x64. About 5.06 GB.
 node dialogue\install.mjs
 if errorlevel 1 (pause & exit /b 1)
)
echo Keep this window open. Press Ctrl+C to stop the session.
node dialogue\start.mjs --open
if errorlevel 1 pause
