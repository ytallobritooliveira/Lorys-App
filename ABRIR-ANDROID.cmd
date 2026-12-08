@echo off
cd /d "%~dp0"
node iniciar-local.cjs
if errorlevel 1 pause
