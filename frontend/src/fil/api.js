// L'API du fil côté invité (backend/fil.py) : tout passe par le lien
// personnel de l'invité (« <fête>-<code> »), jamais par une adresse publique.
import { API_BASE } from "../api/client";

const enc = encodeURIComponent;

async function appel(methode, chemin, corps) {
  const multipart = typeof FormData !== "undefined" && corps instanceof FormData;
  const r = await fetch(`${API_BASE}${chemin}`, {
    method: methode,
    headers: corps && !multipart ? { "Content-Type": "application/json" } : undefined,
    body: corps ? (multipart ? corps : JSON.stringify(corps)) : undefined,
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(d.erreur || `Erreur ${r.status}`), { statut: r.status });
  return d;
}

export const apiFil = {
  lire: (jeton, avant) => appel("GET", `/api/fil/${enc(jeton)}${avant ? `?avant=${enc(avant)}` : ""}`),
  profil: (jeton, champs) => appel("PUT", `/api/fil/${enc(jeton)}/profil`, champs),
  publier: (jeton, texte, photos) => {
    const f = new FormData();
    f.append("texte", texte || "");
    for (const p of photos || []) f.append("photos", p);
    return appel("POST", `/api/fil/${enc(jeton)}/publications`, f);
  },
  supprimer: (jeton, pid) => appel("DELETE", `/api/fil/${enc(jeton)}/publications/${enc(pid)}`),
  aimer: (jeton, pid) => appel("POST", `/api/fil/${enc(jeton)}/publications/${enc(pid)}/aime`),
  commentaires: (jeton, pid) => appel("GET", `/api/fil/${enc(jeton)}/publications/${enc(pid)}/commentaires`),
  commenter: (jeton, pid, texte) => appel("POST", `/api/fil/${enc(jeton)}/publications/${enc(pid)}/commentaires`, { texte }),
  signaler: (jeton, pid, motif) => appel("POST", `/api/fil/${enc(jeton)}/publications/${enc(pid)}/signaler`, { motif }),
  salons: (jeton) => appel("GET", `/api/fil/${enc(jeton)}/salons`),
  salon: (jeton, cle) => appel("GET", `/api/fil/${enc(jeton)}/salons/${enc(cle)}`),
  ecrire: (jeton, cle, texte, repondA) => appel("POST", `/api/fil/${enc(jeton)}/salons/${enc(cle)}`, { texte, ...(repondA ? { repond_a: repondA } : {}) }),
  // Le menu des messages (ADR-013).
  reagir: (jeton, pid, reaction) => appel("POST", `/api/fil/${enc(jeton)}/publications/${enc(pid)}/reaction`, { reaction }),
  salonReagir: (jeton, cle, mid, reaction) => appel("POST", `/api/fil/${enc(jeton)}/salons/${enc(cle)}/messages/${enc(mid)}/reaction`, { reaction }),
  salonSupprimer: (jeton, cle, mid) => appel("DELETE", `/api/fil/${enc(jeton)}/salons/${enc(cle)}/messages/${enc(mid)}`),
  salonSignaler: (jeton, cle, mid, motif) => appel("POST", `/api/fil/${enc(jeton)}/salons/${enc(cle)}/messages/${enc(mid)}/signaler`, { motif }),
  invites: (jeton) => appel("GET", `/api/fil/${enc(jeton)}/invites`),
  invite: (jeton, pid) => appel("GET", `/api/fil/${enc(jeton)}/invites/${enc(pid)}`),
  quitter: (jeton) => appel("POST", `/api/fil/${enc(jeton)}/quitter`),
  // Les notifications du téléphone de l'invité (ADR-012).
  pushAbonner: (jeton, abonnement) => appel("POST", `/api/fil/${enc(jeton)}/push`, abonnement),
  pushLire: (jeton, endpoint) => appel("POST", `/api/fil/${enc(jeton)}/push/lire`, { endpoint }),
  pushDesabonner: (jeton, endpoint) => appel("DELETE", `/api/fil/${enc(jeton)}/push`, { endpoint }),
  pushEssai: (jeton) => appel("POST", `/api/fil/${enc(jeton)}/push/essai`),
  souvenirs: (jeton) => appel("GET", `/api/fil/${enc(jeton)}/souvenirs`),
  deposer: (jeton, photos) => {
    const f = new FormData();
    for (const p of photos || []) f.append("photos", p);
    return appel("POST", `/api/fil/${enc(jeton)}/souvenirs`, f);
  },
  souvenirPhoto: (jeton, mid) => `${API_BASE}/api/fil/${enc(jeton)}/souvenirs/photo/${enc(mid)}`,
  photo: (jeton, mid) => `${API_BASE}/api/fil/${enc(jeton)}/photo/${enc(mid)}`,
};
