@echo off
rem Starts the inventory server. Keep this window open.
cd /d "%~dp0.."
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js n'est pas installe. Telechargez la version LTS sur https://nodejs.org puis recommencez.
  echo Node.js is not installed. Download the LTS version from https://nodejs.org and try again.
  pause
  exit /b 1
)
echo.
echo  1 = essai sur ce PC seulement / trial on this PC only
echo  2 = ouvert aux autres PC du reseau / open to the other PCs of the network
echo.
choice /c 12 /n /m "Votre choix / Your choice (1, 2) : "
if errorlevel 2 (set "HOST=0.0.0.0") else (set "HOST=127.0.0.1")
echo.
echo Sur ce PC, ouvrez / On this PC, open: http://localhost:3000
if "%HOST%"=="0.0.0.0" echo Sur les autres PC, ouvrez / On the other PCs, open: http://%COMPUTERNAME%:3000
echo Pour arreter le serveur / To stop the server: Ctrl + C
echo.
node server\server.js
pause
