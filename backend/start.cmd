@echo off
setlocal
cd /d "%~dp0"
echo http://127.0.0.1:8787/
node --env-file-if-exists=.env dist/run.mjs
if errorlevel 1 pause
