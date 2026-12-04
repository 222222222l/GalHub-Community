@echo off
chcp 65001 >nul
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0windows\Install.ps1" %*
set "AGH_EXIT=%ERRORLEVEL%"
if not "%AGH_EXIT%"=="0" pause
exit /b %AGH_EXIT%
