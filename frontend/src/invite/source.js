// LA SOURCE DE DONNÉES DE L'ESPACE INVITÉ (refonte, phase 4).
//
// Les pages de l'invité ne parlent jamais à l'API directement : elles
// reçoivent une « source ». En vrai, c'est l'API publique (/api/rsvp,
// /api/cagnotte) ; pour l'invitation de démonstration, une source en mémoire
// qui n'écrit jamais (invite/sourceDemo.js). Une seule page, deux sources :
// la démo ne peut pas mentir sur ce que voient nos invités.
import { API_BASE } from "../api/client";

async function appel(methode, chemin, corps) {
  const r = await fetch(`${API_BASE}${chemin}`, {
    method: methode,
    headers: corps ? { "Content-Type": "application/json" } : undefined,
    body: corps ? JSON.stringify(corps) : undefined,
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(d.erreur || `Erreur ${r.status}`), { statut: r.status, code: d.code });
  return d;
}

const enc = encodeURIComponent;

export const SOURCE_API = {
  demo: false,
  apercu: false,
  info: (id, code, { apercu } = {}) => appel("GET", `/api/rsvp/${enc(id)}/${enc(code)}${apercu ? "?apercu=1" : ""}`),
  repondre: (id, code, corps) => appel("POST", `/api/rsvp/${enc(id)}/${enc(code)}`, corps),
  benir: (id, code, texte) => appel("POST", `/api/rsvp/${enc(id)}/${enc(code)}/benediction`, { texte }),
  qrUrl: (id, code) => `${API_BASE}/api/rsvp/${enc(id)}/${enc(code)}/qr.png`,
  cagnotte: (id) => appel("GET", `/api/cagnotte/${enc(id)}`),
  decompte: (id, montant, devise) => appel("GET", `/api/cagnotte/${enc(id)}/decompte?montant=${enc(montant)}${devise ? `&devise=${enc(devise)}` : ""}`),
  contribuer: (id, corps) => appel("POST", `/api/cagnotte/${enc(id)}/contribuer`, corps),
};
