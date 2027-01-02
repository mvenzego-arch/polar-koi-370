@echo off
chcp 65001 >nul
title polar-koi sync - close this window to stop
cd /d "%~dp0"
python "%~dp0guard_sync.py" --repo "D:\polar-koi-370" --interval 10
echo.
echo Sync stopped.
pause
