@echo off
setlocal EnableExtensions DisableDelayedExpansion
set "TULIP_ROOT=%~dp0"
set "TULIP_LOCAL="
if /i "%~1"=="--local" set "TULIP_LOCAL=1"
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -NonInteractive -Command ^
  "$ErrorActionPreference = 'Stop';" ^
  "$root = (Get-Item -LiteralPath $env:TULIP_ROOT).FullName.TrimEnd('\');" ^
  "foreach ($file in 'Start.cmd','runtime\node.exe','dyhub\dist\index.js','tulip-live\tools\live.mjs') {" ^
  "  if (!(Test-Path -LiteralPath (Join-Path $root $file) -PathType Leaf)) { throw 'Put this script next to Start.cmd in the fully extracted Windows bundle.' }" ^
  "}" ^
  "$target = Join-Path $root 'Start.cmd';" ^
  "$dir = if ($env:TULIP_LOCAL) { $root } else { [Environment]::GetFolderPath('DesktopDirectory') };" ^
  "if (!$dir -or ![IO.Directory]::Exists($dir)) { throw 'Desktop folder is unavailable.' }" ^
  "$shell = New-Object -ComObject WScript.Shell;" ^
  "$name = 'Tulip Live + DyHub';" ^
  "for ($i = 1; $i -le 100; $i++) {" ^
  "  $suffix = if ($i -gt 1) { ' (' + $i + ')' } else { '' };" ^
  "  $path = Join-Path $dir ($name + $suffix + '.lnk');" ^
  "  $link = $shell.CreateShortcut($path);" ^
  "  if (Test-Path -LiteralPath $path) {" ^
  "    if ($link.TargetPath -eq $target -and !$link.Arguments -and $link.WorkingDirectory -eq $root) { Write-Host 'Shortcut already exists.'; exit 0 }" ^
  "    continue;" ^
  "  }" ^
  "  $link.TargetPath = $target;" ^
  "  $link.WorkingDirectory = $root;" ^
  "  $link.Description = 'Start Tulip Live and DyHub';" ^
  "  $icon = Join-Path $root 'Tulip-Live.ico';" ^
  "  if (Test-Path -LiteralPath $icon -PathType Leaf) { $link.IconLocation = $icon + ',0' }" ^
  "  $link.Save();" ^
  "  Write-Host ('Created ' + $name + $suffix);" ^
  "  exit 0;" ^
  "}" ^
  "throw 'All shortcut names are taken.'"
if errorlevel 1 (
  if not defined TULIP_LOCAL pause
  exit /b 1
)
exit /b 0
