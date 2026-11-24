# Les icônes de l'application (ADR-011) : le monogramme du favicon (index.html),
# redessiné en PNG — iPhone n'accepte que des PNG pour l'écran d'accueil.
from PIL import Image, ImageDraw
import sys
NUIT, OR, LUNE = (13, 10, 18, 255), (233, 199, 123, 255), (245, 226, 176, 255)
def monogramme(taille, fond=True, coins=True, blanc=False):
    k = 8; T = taille * k; u = T / 64
    im = Image.new("RGBA", (T, T), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    if fond:
        if coins: d.rounded_rectangle([0, 0, T - 1, T - 1], radius=14 * u, fill=NUIT)
        else: d.rectangle([0, 0, T, T], fill=NUIT)
    trait, lune = ((255, 255, 255, 255),) * 2 if blanc else (OR, LUNE)
    r, w = 19 * u, 4.6 * u
    d.arc([32 * u - r - w / 2, 32 * u - r - w / 2, 32 * u + r + w / 2, 32 * u + r + w / 2], 45, 315, fill=trait, width=round(w))
    import math
    for a in (45, 315):  # bouts arrondis
        x, y = 32 * u + r * math.cos(math.radians(a)), 32 * u + r * math.sin(math.radians(a))
        d.ellipse([x - w / 2, y - w / 2, x + w / 2, y + w / 2], fill=trait)
    d.ellipse([(48.5 - 5) * u, (32 - 6.2) * u, (48.5 + 5) * u, (32 + 6.2) * u], fill=lune)
    return im.resize((taille, taille), Image.LANCZOS)
dest = sys.argv[1]
monogramme(192, coins=False).save(f"{dest}/icone-192.png", optimize=True)
monogramme(512, coins=False).save(f"{dest}/icone-512.png", optimize=True)
monogramme(180, coins=False).convert("RGB").save(f"{dest}/apple-touch-icon.png", optimize=True)
monogramme(96, fond=False, blanc=True).save(f"{dest}/badge-96.png", optimize=True)
print("ok")
