"""
La modération doit REFUSER, pas seulement masquer.

Le défaut que ces tests exposent
---------------------------------
`galerie_upload` écrit la photo dans le stockage AVANT de la soumettre au
filtre, puis se contente de marquer le média `statut="rejete"`. Le listage
(`noms_visibles`) l'exclut bien, mais `galerie_image` sert n'importe quel
fichier par son nom, sans jamais regarder son statut.

Conséquence, en enchaînant :
  1. quelqu'un dépose une image interdite sur la galerie d'un mariage ;
  2. le serveur la refuse et répond `publie: false` ;
  3. la même réponse lui rend le nom du fichier, donc son URL ;
  4. l'image est servie, sur le domaine des mariés, indéfiniment.

Elle n'apparaît nulle part dans la galerie — ce qui la rend plus utile encore
à qui veut un hébergement discret et déniable. Le refus était décoratif.

Activer une IA de modération sans corriger ça aurait AGGRAVÉ la situation :
on aurait fabriqué l'illusion d'une protection tout en distribuant l'adresse
exacte du fichier refusé.
"""

import io

import pytest
from PIL import Image

# ⚠ CET IMPORT DOIT VENIR EN PREMIER, avant `config` et avant tout module de
# l'application. `tests/test_api.py` fixe DATABASE_URL sur une base SQLite
# temporaire AU MOMENT DE SON IMPORT, puis importe l'app. Importer `config`
# avant lui fait lire la vraie DATABASE_URL de l'environnement : les tests
# tournent alors sur une base qui n'a pas le schéma courant, et échouent sur
# un « no such column » qui n'a rien à voir avec ce qu'on teste.
from tests.test_api import _inscrire, _auth, client  # noqa: E402,F401

import config as _config  # noqa: E402
import moderation_provider  # noqa: E402


class _ProviderQuiRefuse(moderation_provider.ModerationProvider):
    def verifier(self, image_bytes):
        return {"ok": False, "raison": "test"}


@pytest.fixture
def moderation_refusante(monkeypatch):
    monkeypatch.setattr(_config, "MUR_SOUVENIRS_ACTIF", True)
    monkeypatch.setattr(_config, "MODERATION_IMAGES", "fake")
    monkeypatch.setattr(moderation_provider, "get_moderation_provider",
                        lambda: _ProviderQuiRefuse())


def _photo_valide(graine=7):
    """Une image assez nette pour passer le filtre de flou."""
    img = Image.new("RGB", (400, 400))
    px = img.load()
    for x in range(400):
        for y in range(400):
            px[x, y] = (255, 255, 255) if (x // 8 + y // 8 + graine) % 2 else (0, 0, 0)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    buf.seek(0)
    return buf


def test_fake_reste_interdit_en_production():
    """Un fournisseur factice en production annoncerait une modération absente."""
    avant_env, avant_nom = _config.ENV, _config.MODERATION_IMAGES
    try:
        _config.ENV = "production"
        _config.MODERATION_IMAGES = "fake"
        with pytest.raises(RuntimeError):
            moderation_provider.get_moderation_provider()
    finally:
        _config.ENV, _config.MODERATION_IMAGES = avant_env, avant_nom
