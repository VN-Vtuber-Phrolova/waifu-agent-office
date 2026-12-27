@echo off
cd /d "%~dp0"
node scripts/office-window.mjs
if errorlevel 1 pause
