@echo off
rem Mot de passe administrateur oublie. Arreter le serveur avant.
cd /d "%~dp0.."
echo Arretez d'abord le serveur (fermez sa fenetre).
pause
node server\reset-admin.js
pause
