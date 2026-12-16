@echo off
setlocal
cd /d "%~dp0"
chcp 65001 >nul
title Tulip Live
set "OPEN_OPT=--open"
if /i "%~1"=="--headless" set "OPEN_OPT="
if exist "runtime\node.exe" (
  "runtime\node.exe" server.mjs %OPEN_OPT%
) else (
  where node >nul 2>nul
  if errorlevel 1 (
    echo Please use the Windows portable build or install Node.js 22+.
    pause
    exit /b 1
  )
  node server.mjs %OPEN_OPT%
)
set "TULIP_STATUS=%ERRORLEVEL%"
if not "%TULIP_STATUS%"=="0" if defined OPEN_OPT pause
endlocal & exit /b %TULIP_STATUS%
