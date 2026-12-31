@echo off
cd /d "%~dp0"
node server\launch.cjs
if errorlevel 1 pause
