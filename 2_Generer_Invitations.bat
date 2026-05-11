@echo off
title Generation des Invitations
color 0E

echo.
echo  ====================================================
echo    GENERATION DES INVITATIONS
echo    Mariage Alex et Samira
echo  ====================================================
echo.

:: Verifier la photo du couple
if not exist "photo_couple.jpeg" (
    if not exist "photo_couple.jpg" (
        if not exist "photo_couple.png" (
            echo  ERREUR : Photo du couple introuvable !
            echo.
            echo  Placez votre photo dans ce dossier avec le nom :
            echo  photo_couple.jpeg
            echo.
            pause
            exit /b 1
        )
    )
)

:: Verifier le fichier Excel
if not exist "data\liste_invites.xlsx" (
    echo  Le fichier Excel n'existe pas encore.
    echo  Creation d'un fichier exemple...
    echo.
)

echo  Lancement de la generation...
echo  (Cela peut prendre quelques minutes selon le nombre d'invites)
echo.

cd src\generation
python generer_invitations.py
cd ..\..

if errorlevel 1 (
    echo.
    echo  ERREUR lors de la generation.
    echo  Verifiez que :
    echo  - Le fichier Excel est bien rempli
    echo  - La photo du couple est dans le dossier
    echo  - L'installation a ete faite (1_Installer.bat)
    echo.
    pause
    exit /b 1
)

echo.
echo  ====================================================
echo    INVITATIONS GENEREES AVEC SUCCES !
echo  ====================================================
echo.
echo  Les invitations sont dans le dossier : output\invitations\
echo  Chaque invite a son dossier avec recto + verso.
echo.
echo  Prochaine etape :
echo  Double-cliquez sur "3_Preparer_Serveur.bat"
echo.
pause
