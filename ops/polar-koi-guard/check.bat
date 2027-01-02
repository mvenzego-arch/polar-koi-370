@echo off
chcp 65001 >nul
title polar-koi check incoming
cd /d "%~dp0"
set "PYEXE=python"
where python >nul 2>nul || set "PYEXE=py -3"
%PYEXE% "%~dp0guard_sync.py" --check
echo.
pause
