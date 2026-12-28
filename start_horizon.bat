@echo off
setlocal EnableExtensions

rem Launch Via dlc (Horizon) - Minecraft Java Edition 26.3, v0.2.97.
rem Extra args are passed to horizon-client.exe, e.g.:
rem   start_horizon.bat --width 1600 --height 900 --name Player

set "HERE=%~dp0"
set "HZ=%HERE%horizon"
set "EXE=%HZ%\horizon-client.exe"
set "PREPARE=%HZ%\horizon-prepare.exe"
set "RES=%HZ%\resources\26.3"

if not exist "%EXE%" (
  echo [polar-koi] horizon-client.exe not found in "%HZ%".
  exit /b 1
)

if exist "%RES%\horizon-resources.json" goto :launch

echo [polar-koi] Prepared Horizon resources are missing at "%RES%".
echo [polar-koi] Preparing them from your own Minecraft 26.3 install...
echo [polar-koi] Set HORIZON_MINECRAFT_DIR and HORIZON_SERVER_JAR if auto-detection fails.
if not exist "%PREPARE%" (
  echo [polar-koi] horizon-prepare.exe not found in "%HZ%".
  exit /b 1
)

pushd "%HZ%"
"%PREPARE%" --prepare --root "%HZ%"
set "PREP_CODE=%ERRORLEVEL%"
popd
if not "%PREP_CODE%"=="0" (
  echo [polar-koi] Horizon preparation failed with code %PREP_CODE%. See horizon\PLAY.txt.
  pause
  exit /b %PREP_CODE%
)

set "RES=%HZ%\.local\horizon-client\26.3"
if not exist "%RES%\horizon-resources.json" (
  echo [polar-koi] Horizon resources are still missing at "%RES%".
  exit /b 1
)

:launch
if exist "%HERE%start_clickgui.bat" call "%HERE%start_clickgui.bat"
pushd "%HZ%"
"%EXE%" --resources "%RES%" --control %*
set "EXITCODE=%ERRORLEVEL%"
popd

if not "%EXITCODE%"=="0" (
  echo [polar-koi] Horizon exited with code %EXITCODE%.
  pause
)
exit /b %EXITCODE%
