@echo off
chcp 65001 >nul
title polar-koi accept incoming
cd /d "%~dp0"
python "%~dp0guard_sync.py" --repo "D:\polar-koi-370" --accept
echo.
pause
