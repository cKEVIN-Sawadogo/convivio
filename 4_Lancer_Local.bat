@echo off
title Serveur Local - Mariage
color 0A

echo.
echo  ====================================================
echo    SERVEUR LOCAL - TEST
echo    Mariage Alex et Samira
echo  ====================================================
echo.

:: Supprimer l'ancienne base pour recharger depuis Excel
if exist "data\mariage.db" (
    echo  Reinitialisation de la base de donnees...
    del "data\mariage.db"
    echo  -> Ancienne base supprimee, les donnees Excel seront rechargees.
    echo.
)

echo  Le serveur demarre sur votre PC...
echo.
echo  Pages disponibles :
echo  - Admin (liens WhatsApp) : http://localhost:5000/admin
echo  - Scanner               : http://localhost:5000/scanner
echo  - Dashboard              : http://localhost:5000/dashboard
echo.
echo  Pour ARRETER le serveur : fermez cette fenetre.
echo.

timeout /t 2 >nul
start http://localhost:5000/admin

cd src\server
python app.py
cd ..\..

pause
