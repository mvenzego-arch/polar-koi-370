@echo off
rem Kept for compatibility: ClickGUI is embedded in horizon-client.exe (WebView2).
rem Default window size matches the reference ClickGUI layout (natural 1280px
rem columns with margin around them); explicit --width/--height still win.
setlocal EnableExtensions
set "ARGS=%*"
set "TEST=%ARGS:--width=%"
if "%TEST%"=="%ARGS%" set "ARGS=%ARGS% --width 1920"
set "TEST=%ARGS:--height=%"
if "%TEST%"=="%ARGS%" set "ARGS=%ARGS% --height 1080"
call "%~dp0start_horizon.bat" %ARGS%
