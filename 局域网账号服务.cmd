@echo off
cd /d "%~dp0"
node server\main.cjs --lan --browser
if errorlevel 1 pause
