@echo off
rem Forgotten administrator password. Stop the server first.
cd /d "%~dp0.."
echo Arretez d'abord le serveur (fermez sa fenetre).
echo First stop the server (close its window).
pause
node server\reset-admin.js
pause
