@echo off
cd /d "%~dp0"
echo.
echo Opening Emily's Roblox Studio Companion...
echo.
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is needed first ^(one-time free download^).
  echo Opening https://nodejs.org/ in your browser...
  start "" "https://nodejs.org/"
  echo.
  pause
  exit /b 1
)
node studio-panel\server.mjs
pause
