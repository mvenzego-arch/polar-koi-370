@echo off
setlocal EnableExtensions EnableDelayedExpansion

rem Portable launcher for Minecraft Java Edition 26.3 (vanilla client).
rem Requires Java 25+ via JAVA_HOME or java.exe in PATH.
rem Optional args/env: first arg = username, MC_USER, MC_MEM, MC_GAME_DIR.

set "BASE=%~dp0"
set "VERSION=26.3"
set "ASSET_INDEX=34"

if not defined MC_GAME_DIR set "MC_GAME_DIR=%BASE%game"
if not defined MC_MEM set "MC_MEM=2G"
if not defined MC_USER set "MC_USER=Player"
if not "%~1"=="" set "MC_USER=%~1"

if not exist "%BASE%client.jar" (
  echo [polar-koi] client.jar not found next to this script.
  exit /b 1
)
if not exist "%BASE%classpath.jar" (
  echo [polar-koi] classpath.jar not found next to this script.
  exit /b 1
)
if not exist "%BASE%assets\indexes\%ASSET_INDEX%.json" (
  echo [polar-koi] assets\indexes\%ASSET_INDEX%.json not found. Assets are incomplete.
  exit /b 1
)

set "JAVA="
if defined JAVA_HOME if exist "%JAVA_HOME%\bin\java.exe" set "JAVA=%JAVA_HOME%\bin\java.exe"
if not defined JAVA for %%I in (java.exe) do set "JAVA=%%~$PATH:I"
if not defined JAVA (
  echo [polar-koi] Java 25 not found. Install Java 25 or set JAVA_HOME.
  exit /b 1
)

set "JVER="
for /f "tokens=3" %%V in ('call "%JAVA%" -version 2^>^&1 ^| findstr /i "version"') do if not defined JVER set "JVER=%%~V"
set "JMAJOR="
for /f "tokens=1 delims=." %%M in ("%JVER%") do set "JMAJOR=%%M"
if not defined JMAJOR (
  echo [polar-koi] Unable to detect Java version from "%JAVA%".
  exit /b 1
)
if %JMAJOR% LSS 25 (
  echo [polar-koi] Java 25+ required, found %JVER%.
  exit /b 1
)

if not exist "%MC_GAME_DIR%" mkdir "%MC_GAME_DIR%"
set "NATIVES=%MC_GAME_DIR%\natives"
if not exist "%NATIVES%\java" mkdir "%NATIVES%\java"
if not exist "%NATIVES%\jna" mkdir "%NATIVES%\jna"
if not exist "%NATIVES%\lwjgl" mkdir "%NATIVES%\lwjgl"
if not exist "%NATIVES%\netty" mkdir "%NATIVES%\netty"

pushd "%MC_GAME_DIR%"
echo [polar-koi] Launching Minecraft %VERSION% as %MC_USER% ...
"%JAVA%" ^
  -Xms512M -Xmx%MC_MEM% ^
  -XX:StackShadowPages=32 ^
  --enable-native-access=ALL-UNNAMED ^
  --add-exports java.base/jdk.internal.misc=ALL-UNNAMED ^
  "-Djava.library.path=%NATIVES%\java" ^
  "-Djna.tmpdir=%NATIVES%\jna" ^
  "-Dorg.lwjgl.system.SharedLibraryExtractPath=%NATIVES%\lwjgl" ^
  "-Dio.netty.native.workdir=%NATIVES%\netty" ^
  "-Dminecraft.launcher.brand=polar-koi-370" ^
  "-Dminecraft.launcher.version=1.0" ^
  "-Dlog4j.configurationFile=%BASE%log_configs\client-1.21.2.xml" ^
  -jar "%BASE%classpath.jar" ^
  --username "%MC_USER%" ^
  --version "%VERSION%" ^
  --gameDir "%MC_GAME_DIR%" ^
  --assetsDir "%BASE%assets" ^
  --assetIndex %ASSET_INDEX% ^
  --accessToken 0 ^
  --versionType release
set "EXITCODE=%ERRORLEVEL%"
popd
if not "%EXITCODE%"=="0" (
  echo [polar-koi] Minecraft exited with code %EXITCODE%.
  pause
)
exit /b %EXITCODE%
