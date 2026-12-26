@echo off
setlocal
cd /d "%~dp0"
chcp 65001 >nul
set "NODE_OPTIONS="
set "NODE_PATH="
set "TULIP_DATA_DIR=%CD%\tulip-live\.local"
"runtime\node.exe" "tulip-live\tools\live.mjs" --stop
set "RESULT=%ERRORLEVEL%"
if not "%RESULT%"=="0" if /i not "%~1"=="--headless" pause
endlocal & exit /b %RESULT%
