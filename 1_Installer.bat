@echo off
title Installation - Systeme de Mariage
color 0E

echo.
echo  ====================================================
echo    INSTALLATION DU SYSTEME
echo    Mariage Alex et Samira
echo  ====================================================
echo.

:: Verifier que Python est installe
python --version >nul 2>&1
if errorlevel 1 (
    echo  ERREUR : Python n'est pas installe sur ce PC.
    echo.
    echo  Telechargez Python ici :
    echo  https://www.python.org/downloads/
    echo.
    echo  IMPORTANT : Cochez "Add Python to PATH" pendant l'installation !
    echo.
    pause
    exit /b 1
)

echo  Python detecte :
python --version
echo.

:: Installer les dependances
echo  Installation des bibliotheques necessaires...
echo  (Cela peut prendre quelques minutes)
echo.
pip install -r requirements.txt
echo.

if errorlevel 1 (
    echo  ERREUR lors de l'installation.
    echo  Verifiez votre connexion internet et reessayez.
    pause
    exit /b 1
)

echo.
echo  ====================================================
echo    INSTALLATION TERMINEE AVEC SUCCES !
echo  ====================================================
echo.
echo  Prochaine etape :
echo  1. Remplissez le fichier Excel dans data\liste_invites.xlsx
echo  2. Placez la photo du couple (photo_couple.jpeg) dans ce dossier
echo  3. Double-cliquez sur "2_Generer_Invitations.bat"
echo.
pause
