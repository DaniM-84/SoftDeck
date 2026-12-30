@echo off
rem Starts the SoftDeck relay server (used by the Windows startup task).
cd /d "%~dp0"
if not exist "logs" mkdir "logs"
set PORT=4780
set HOST=127.0.0.1
"C:\Program Files\nodejs\node.exe" "..\node_modules\tsx\dist\cli.mjs" "src\index.ts" >> "logs\relay.log" 2>&1
