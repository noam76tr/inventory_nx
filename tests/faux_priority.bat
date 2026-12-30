@echo off
rem Fake Priority server, for trials only. Keep this window open.
cd /d "%~dp0.."
node tests\fake_priority.js
pause
