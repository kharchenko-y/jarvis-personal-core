@echo off
rem SDR-1 task wrapper: one supervised read-only refresh cycle.
rem Usage: run-sdr1-refresh.cmd "<full path to node.exe>" "<absolute World State db path>"
rem read_only/network=true is set for THIS process only; the owner's shell stays halt/false.
setlocal EnableExtensions DisableDelayedExpansion
if "%~1"=="" exit /b 64
if "%~2"=="" exit /b 64
cd /d "%~dp0..\.." || exit /b 65
set "JARVIS_OPERATION_MODE=read_only"
set "JARVIS_ALLOW_NETWORK=true"
set "JARVIS_DB_PATH=%~2"
if not exist "data\sdr1-refresh" mkdir "data\sdr1-refresh" || exit /b 66
"%~1" "jarvis-core\src\cli\run-sdr1-supervised-refresh.js" --apply-read-only-refresh --state-dir "data\sdr1-refresh" 1>"data\sdr1-refresh\last-stdout.json" 2>"data\sdr1-refresh\last-stderr.log"
exit /b %ERRORLEVEL%
