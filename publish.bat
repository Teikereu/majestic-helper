@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\publish-release.ps1" %*
set "RC=%ERRORLEVEL%"
echo.
pause
exit /b %RC%
