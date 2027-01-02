@echo off
chcp 65001 >nul
title polar-koi check incoming
cd /d "%~dp0"
python "%~dp0guard_sync.py" --repo "D:\polar-koi-370" --check
echo.
pause
