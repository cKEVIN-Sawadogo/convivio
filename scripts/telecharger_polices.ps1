# Recupere les polices libres du registre (SIL OFL 1.1).
#
# A LANCER UNE FOIS, a la main, depuis la racine du depot. Jamais depuis un
# build : les fichiers sont versionnes pour que deux images construites a un
# mois d'ecart rendent exactement la meme carte (polices/README.md).
#
#     powershell -ExecutionPolicy Bypass -File scripts\telecharger_polices.ps1
#
# ---------------------------------------------------------------------------
# CE FICHIER EST EN ASCII PUR. NE PAS Y METTRE D'ACCENTS.
#
# Windows PowerShell 5.1 lit les .ps1 en ANSI, pas en UTF-8. Un caractere
# accentue ou un tiret cadratin y est decode en plusieurs octets, et certains
# d'entre eux (U+201C, U+201D, U+2018, U+2019) sont acceptes par PowerShell
# comme DELIMITEURS DE CHAINE. Le parseur ouvre alors une chaine fantome et
# l'erreur se manifeste des dizaines de lignes plus loin, sur une apostrophe
# parfaitement innocente. Vecu le 2026-08-06.
# ---------------------------------------------------------------------------

$ErrorActionPreference = "Stop"

# PowerShell 5.1 negocie encore TLS 1.0 par defaut ; GitHub le refuse.
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$dossier  = Join-Path $PSScriptRoot "..\polices"
$licences = Join-Path $dossier "licences"
New-Item -ItemType Directory -Force -Path $dossier, $licences | Out-Null

# Depot officiel Google Fonts, chemins figes. On vise des fichiers precis
# plutot que l'API : une URL figee est reproductible, une API ne l'est pas.
#
# On prend les instances STATIQUES et jamais les fontes variables
# (Cormorant[wght].ttf par exemple) : node-canvas enregistre une fonte
# variable a son instance par defaut, qui n'est pas forcement la graisse
# attendue. Une carte composee en Bold sortirait en Regular, sans erreur.
$base = "https://raw.githubusercontent.com/google/fonts/main"

$polices = @(
  @{ f = "Cormorant-Regular.ttf";       u = "$base/ofl/cormorant/static/Cormorant-Regular.ttf" }
  @{ f = "Cormorant-Bold.ttf";          u = "$base/ofl/cormorant/static/Cormorant-Bold.ttf" }
  @{ f = "Cormorant-Italic.ttf";        u = "$base/ofl/cormorant/static/Cormorant-Italic.ttf" }
  @{ f = "EBGaramond-Regular.ttf";      u = "$base/ofl/ebgaramond/static/EBGaramond-Regular.ttf" }
  @{ f = "EBGaramond-Italic.ttf";       u = "$base/ofl/ebgaramond/static/EBGaramond-Italic.ttf" }
  @{ f = "PlayfairDisplay-Regular.ttf"; u = "$base/ofl/playfairdisplay/static/PlayfairDisplay-Regular.ttf" }
  @{ f = "PlayfairDisplay-Bold.ttf";    u = "$base/ofl/playfairdisplay/static/PlayfairDisplay-Bold.ttf" }
  @{ f = "Inter-Regular.ttf";           u = "$base/ofl/inter/static/Inter-Regular.ttf" }
  @{ f = "Inter-Bold.ttf";              u = "$base/ofl/inter/static/Inter-Bold.ttf" }
  @{ f = "Jost-Regular.ttf";            u = "$base/ofl/jost/static/Jost-Regular.ttf" }
  @{ f = "Nunito-Regular.ttf";          u = "$base/ofl/nunito/static/Nunito-Regular.ttf" }
  @{ f = "Montserrat-Regular.ttf";      u = "$base/ofl/montserrat/static/Montserrat-Regular.ttf" }
  @{ f = "BebasNeue-Regular.ttf";       u = "$base/ofl/bebasneue/BebasNeue-Regular.ttf" }
  @{ f = "NotoNaskhArabic-Regular.ttf"; u = "$base/ofl/notonaskharabic/static/NotoNaskhArabic-Regular.ttf" }
  @{ f = "NotoNaskhArabic-Bold.ttf";    u = "$base/ofl/notonaskharabic/static/NotoNaskhArabic-Bold.ttf" }
  @{ f = "NotoSansSC-Regular.ttf";      u = "$base/ofl/notosanssc/static/NotoSansSC-Regular.ttf" }
)

$manquantes = @()

foreach ($p in $polices) {
  $cible = Join-Path $dossier $p.f
  if (Test-Path $cible) {
    Write-Host ("  deja la   " + $p.f)
    continue
  }
  try {
    Invoke-WebRequest -Uri $p.u -OutFile $cible -UseBasicParsing
    $taille = [math]::Round((Get-Item $cible).Length / 1KB)
    Write-Host ("  recupere  " + $p.f + "  (" + $taille + " Ko)")
  } catch {
    $manquantes += $p.f
    Write-Warning ("  ECHEC     " + $p.f)
    Write-Warning ("            " + $p.u)
    if (Test-Path $cible) { Remove-Item $cible }
  }
}

# Le texte de la licence doit accompagner les fichiers : c'est une obligation
# de l'OFL elle-meme, pas une politesse.
$oflCible = Join-Path $licences "OFL-1.1.txt"
if (-not (Test-Path $oflCible)) {
  try {
    Invoke-WebRequest -Uri "$base/ofl/inter/OFL.txt" -OutFile $oflCible -UseBasicParsing
    Write-Host "  recupere  licences/OFL-1.1.txt"
  } catch {
    Write-Warning "  ECHEC     licences/OFL-1.1.txt"
    $manquantes += "licences/OFL-1.1.txt"
  }
}

Write-Host ""
if ($manquantes.Count -gt 0) {
  Write-Warning ($manquantes.Count.ToString() + " fichier(s) non recupere(s) :")
  foreach ($m in $manquantes) { Write-Warning ("    " + $m) }
  Write-Warning "Les chemins de Google Fonts changent parfois. Chercher le fichier"
  Write-Warning "sur https://github.com/google/fonts et corriger l URL ci-dessus."
  exit 1
}

Write-Host "Toutes les polices du registre sont presentes."
Write-Host "Verification : depuis backend\, lancer"
Write-Host "  .\.venv\Scripts\python.exe -m pytest tests/test_polices.py -q"
