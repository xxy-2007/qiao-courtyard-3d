@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  "%USERPROFILE%\Documents\Codex\Tools\node-v24.21.0-win-x64\node.exe" lan.cjs
) else (
  node lan.cjs
)
pause
