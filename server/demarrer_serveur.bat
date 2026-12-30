@echo off
rem Demarre le serveur d'inventaire. Laisser cette fenetre ouverte.
cd /d "%~dp0.."
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js n'est pas installe. Telechargez la version LTS sur https://nodejs.org puis recommencez.
  pause
  exit /b 1
)
echo.
echo  1 = essai sur ce PC seulement
echo  2 = ouvert aux autres PC du reseau
echo.
choice /c 12 /n /m "Votre choix (1 ou 2) : "
if errorlevel 2 (set "HOST=0.0.0.0") else (set "HOST=127.0.0.1")
echo.
echo Sur ce PC, ouvrez : http://localhost:3000
if "%HOST%"=="0.0.0.0" echo Sur les autres PC, ouvrez : http://%COMPUTERNAME%:3000
echo Pour arreter le serveur : Ctrl + C dans cette fenetre.
echo.
node server\server.js
pause
