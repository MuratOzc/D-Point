@echo off
title D Point
cd /d "%~dp0"
set HOST=127.0.0.1
set PORT=8790
start "" /min cmd /c "timeout /t 3 >nul & start http://localhost:8790"
node server/index.ts
pause
