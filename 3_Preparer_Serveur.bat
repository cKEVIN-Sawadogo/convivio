@echo off
title Preparation du Serveur
color 0E

echo.
echo  ====================================================
echo    PREPARATION DES DONNEES POUR LE SERVEUR
echo    Mariage Alex et Samira
echo  ====================================================
echo.

:: Verifier que les invitations ont ete generees
if not exist "output\invitations" (
    echo  ERREUR : Les invitations n'ont pas encore ete generees.
    echo  Lancez d'abord "2_Generer_Invitations.bat"
    echo.
    pause
    exit /b 1
)

:: Exporter les donnees pour le scanner
echo  Export des donnees pour le serveur...
echo.
cd src\scanner
python exporter_scanner.py --excel ..\..\data\liste_invites.xlsx
cd ..\..

if errorlevel 1 (
    echo.
    echo  ERREUR lors de l'export.
    pause
    exit /b 1
)

echo.
echo  ====================================================
echo    DONNEES PREPAREES AVEC SUCCES !
echo  ====================================================
echo.
echo  Que voulez-vous faire maintenant ?
echo.
echo  [1] Tester en local sur ce PC
echo  [2] J'ai deja configure Render.com (deploiement en ligne)
echo.

set /p choix="  Votre choix (1 ou 2) : "

if "%choix%"=="1" (
    echo.
    echo  Lancement du serveur local...
    echo  Le serveur va s'ouvrir dans votre navigateur.
    echo.
    echo  IMPORTANT : Pour arreter le serveur, fermez cette fenetre.
    echo.
    :: Supprimer l'ancienne base pour recharger les vraies donnees
    if exist "data\mariage.db" del "data\mariage.db"
    timeout /t 2 >nul
    start http://localhost:5000/admin
    cd src\server
    python app.py
    cd ..\..
)

if "%choix%"=="2" (
    echo.
    echo  Pour deployer sur Render.com :
    echo.
    echo  1. Ouvrez Git Bash ou un terminal
    echo  2. Tapez ces commandes :
    echo     git add .
    echo     git commit -m "Mise a jour invites"
    echo     git push
    echo.
    echo  Render redeploiera automatiquement.
    echo  Votre site sera accessible a votre URL Render.
    echo.
)

pause
