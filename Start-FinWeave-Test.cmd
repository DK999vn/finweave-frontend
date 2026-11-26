@echo off
rem Synthetic-local FinWeave for testing, on ports +100 so it runs beside the production backend on 4310.
rem Web: http://127.0.0.1:5273   Admin: http://127.0.0.1:4283
cd /d "%~dp0"
set "FINWEAVE_LOCAL_PORT_OFFSET=100"
set "FINWEAVE_NODE=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe"
if exist "%FINWEAVE_NODE%" (
  "%FINWEAVE_NODE%" tools\local-app.mjs
) else (
  node tools\local-app.mjs
)
if errorlevel 1 pause
