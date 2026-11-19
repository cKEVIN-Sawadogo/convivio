# Les polices du passe d'entrée

Depuis l'ADR-010 (2026-11-19), ce dossier ne sert plus qu'au **passe
imprimable** (`backend/passe_entree.py`, ADR-009) et à la **planche d'essai
du QR** (`backend/planche_qr.py`, via `backend/qr_trace.py`). Les fichiers sont
lus par leur nom, sans registre :

| Fichier | Sert à |
|---|---|
| `Inter-Regular.ttf`, `Inter-Bold.ttf` | le texte du passe ; le texte de la planche |
| `NotoSansSC-Regular.ttf` | un nom en chinois sur le passe (police de repli) |
| `NotoNaskhArabic-Regular.ttf` | un nom en arabe, **seulement** si `uharfbuzz` est présent (mise en forme) ; sinon le nom n'est pas imprimé (ADR-009 §4) |

Toutes sous **SIL Open Font License 1.1** (`licences/OFL-1.1.txt`) :
redistribuables, incorporables dans un PDF, utilisables commercialement.

Le build de l'image du backend vérifie que ces quatre fichiers sont là
(`backend/Dockerfile`) : un passe qui ne s'imprime pas se découvrirait la
veille de la fête.

## Ce qui est parti

Le registre `registre.json`, les douze autres polices du studio (Cormorant,
EB Garamond, Playfair Display, Great Vibes…), leurs planchers mesurés et la
discipline de licence à deux paliers sont partis avec le studio et le moteur
de rendu. Tout est sous l'étiquette git `studio-v1`, avec l'ancien README.
