@echo off
setlocal EnableExtensions

set "APP=%~dp0via-clickgui\app"
set "ELECTRON=%APP%\node_modules\electron\dist\electron.exe"

if not exist "%APP%\main.js" (
  echo [via-clickgui] overlay files missing in "%APP%".
  exit /b 1
)

if exist "%ELECTRON%" goto :launch

where npm >nul 2>nul
if errorlevel 1 (
  echo [via-clickgui] Electron runtime is missing and npm was not found.
  echo [via-clickgui] Install Node.js, then run: npm install --prefix "%APP%"
  exit /b 1
)

echo [via-clickgui] Installing Electron runtime...
pushd "%APP%"
call npm install --no-audit --no-fund
if errorlevel 1 (
  popd
  echo [via-clickgui] npm install failed.
  exit /b 1
)
popd

if not exist "%ELECTRON%" (
  echo [via-clickgui] Electron executable is still missing.
  exit /b 1
)

:launch
start "" "%ELECTRON%" "%APP%"
exit /b 0
