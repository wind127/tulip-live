@echo off
setlocal
cd /d "%~dp0"
node tools\live.mjs --stop
if errorlevel 1 pause
