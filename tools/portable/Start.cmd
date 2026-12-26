@echo off
setlocal
cd /d "%~dp0"
chcp 65001 >nul
title Tulip Live + DyHub
set "NODE_OPTIONS="
set "NODE_PATH="
set "TULIP_DATA_DIR=%CD%\tulip-live\.local"
set "OPEN_ARG=--open"
if /i "%~1"=="--headless" set "OPEN_ARG=--headless"
if not exist "runtime\node.exe" (
  echo Please extract the entire ZIP to a writable directory first.
  if /i not "%~1"=="--headless" pause
  exit /b 1
)
"runtime\node.exe" "tulip-live\tools\live.mjs" %OPEN_ARG%
set "RESULT=%ERRORLEVEL%"
if not "%RESULT%"=="0" if /i not "%~1"=="--headless" pause
endlocal & exit /b %RESULT%
