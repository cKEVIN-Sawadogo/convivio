"""Les données de démonstration de la refonte (REFONTE.md §10 : « la fête
d'Awa et Kofi permet de parcourir la phase de bout en bout »).

    APP_ENV=test DATABASE_URL=sqlite:///demo.db python -m semer_demo

Crée (ou retrouve) le compte awa.demo@exemple.ca / demo-awa-2027, puis :
- le mariage d'Awa et Kofi (samedi 12 juin 2027, Montréal), ses moments,
  ses groupes, une quarantaine d'invités aux réponses variées, ses tables ;
- un brouillon : les fiançailles de Moussa et Inès (étape « la carte ») ;
- une fête passée : les 70 ans de maman Fanta.
Les noms, dates et chiffres sont ceux des maquettes. JAMAIS en production :
le module refuse de tourner si APP_ENV vaut « production ».
"""
import os
import random

EMAIL, MDP = "awa.demo@exemple.ca", "demo-awa-2027"

GROUPES = ["Famille proche", "Famille élargie", "Amis", "Collègues"]
NOMS = [
    ("Koné", "Mariam", 1, "present"), ("Mensah", "Kwame", 0, "present"), ("Diallo", "Famille", 3, "present"),
    ("Gagnon", "Chloé", 1, "present"), ("Okafor", "Daniel", 0, ""), ("Tremblay", "Julie", 0, "present"),
    ("Asante", "Samuel", 1, ""), ("Belkacem", "Nadia", 0, "absent"), ("Roy", "Marc-André", 0, ""),
    ("Sow", "Aminata", 1, "present"), ("Ouédraogo", "Famille", 3, "present"), ("Diallo", "Tonton", 0, "absent"),
    ("Mensah", "Yaw", 0, "present"), ("Traoré", "Fatou", 1, "present"), ("Koné", "Seydou", 0, "present"),
    ("Bergeron", "Julien", 1, ""), ("Nguyen", "Thomas", 0, ""), ("Lavoie", "Sophie", 0, "present"),
    ("Benali", "Karim", 1, "present"), ("Morin", "Élise", 0, "absent"), ("Ouellet", "Diane", 1, "present"),
    ("Camara", "Ibrahim", 0, "present"), ("Bamba", "Awa", 0, ""), ("Kouadio", "Ange", 1, "present"),
    ("Pelletier", "Luc", 0, "present"), ("Haddad", "Rania", 0, ""), ("Fofana", "Moussa", 0, "present"),
    ("Côté", "Isabelle", 1, "present"), ("Ndiaye", "Aïssatou", 0, "present"), ("Dubois", "Claire", 1, ""),
]


def semer():
    if os.environ.get("APP_ENV") == "production":
        raise SystemExit("semer_demo refuse de tourner en production.")
    from app import create_app
    from db import get_session
    from models import Invite, Evenement
    app = create_app()
    c = app.test_client()
    r = c.post("/api/auth/inscription", json={"email": EMAIL, "mot_de_passe": MDP, "nom": "Awa Koné"})
    if r.status_code != 201:
        r = c.post("/api/auth/connexion", json={"email": EMAIL, "mot_de_passe": MDP})
    h = {"Authorization": f"Bearer {r.get_json()['jeton']}"}
    s = get_session()
    from models import Compte
    compte = s.query(Compte).filter_by(email=EMAIL).one()
    compte.prenom = "Awa"
    s.commit()
    if c.get("/api/mes-fetes", headers=h).get_json()["preparation"]:
        return EMAIL, MDP                      # déjà semé
    random.seed(12)
    ev = c.post("/api/evenements", headers=h, json={
        "type": "mariage", "nom_marie": "Awa", "nom_mariee": "Kofi", "date_ceremonie": "2027-06-12",
        "ville": "Montréal", "fuseau": "America/Toronto", "langue": "fr",
        "texte_intro": "ont la joie de vous convier à leur mariage"}).get_json()
    eid = ev["id"]
    c.patch(f"/api/evenements/{eid}", headers=h, json={"date_limite_reponse": "2027-05-01", "invites_prevus": 500,
                                                        "langues": ["fr", "en"], "rappels": ["relance", "veille", "lendemain"]})
    c.put(f"/api/evenements/{eid}/moments", headers=h, json={"moments": [
        {"nom": "Cérémonie civile", "heure": "13:00", "lieu": "Mairie de Verdun", "groupes": ["Famille proche"]},
        {"nom": "Cérémonie religieuse", "heure": "15:00", "lieu": "Les Jardins, Montréal", "groupes": []},
        {"nom": "Vin d'honneur", "heure": "17:00", "lieu": "Les Jardins, Montréal", "groupes": []},
        {"nom": "Dîner et soirée", "heure": "19:00", "lieu": "Grande salle", "groupes": ["Famille proche", "Famille élargie", "Amis"]},
    ]})
    s.get(Evenement, eid).quota_invites = 1000
    s.commit()
    for i, (nom, prenom, acc, rep) in enumerate(NOMS):
        inv = c.post(f"/api/evenements/{eid}/invites", headers=h, json={
            "nom": nom, "prenom": prenom, "cote": GROUPES[i % 4],
            "telephone": "" if i in (4, 21) else f"+1514555{i:04d}",
            "courriel": f"{prenom.lower()}.{i}@exemple.ca" if i % 3 == 0 else "",
            "langue": "en" if nom in ("Mensah", "Okafor", "Asante") else "fr",
            "accompagnants_max": acc}).get_json()
        if i not in (4, 21):
            c.post(f"/api/evenements/{eid}/invites/{inv['id']}/envoi", headers=h, json={"canal": "whatsapp" if i % 3 else "courriel"})
        if rep:
            c.post(f"/api/evenements/{eid}/invites/{inv['id']}/reponse", headers=h, json={"reponse": rep, "nb": acc})
    for n in range(1, 9):
        c.post(f"/api/evenements/{eid}/tables", headers=h, json={"nom": f"Table {n}", "capacite": 8})
    br = c.post("/api/evenements", headers=h, json={"type": "mariage", "genre": "fiancailles", "nom_marie": "Moussa",
                                                    "nom_mariee": "Inès", "date_ceremonie": "2027-09-18", "ville": "Ottawa"}).get_json()
    c.patch(f"/api/evenements/{br['id']}", headers=h, json={"creation_etape": "carte"})
    c.post("/api/evenements", headers=h, json={"type": "anniversaire", "titre": "Les 70 ans de maman Fanta",
                                               "date_ceremonie": "2026-10-03", "ville": "Montréal"})
    return EMAIL, MDP


if __name__ == "__main__":
    print(*semer())
