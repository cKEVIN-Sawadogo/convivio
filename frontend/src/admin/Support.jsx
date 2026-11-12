// LE BACK-OFFICE : SUPPORT (maquette Admin-support) — /admin/support,
// réservé au rôle « admin » (le serveur répond 404 aux autres ; cet écran
// aussi). Retrouver un compte ou une fête, puis deux gestes sûrs : renvoyer
// un lien de connexion, déconnecter tous les appareils (support.py).
//
// Ce que la maquette montre et que cet écran ne fait PAS, faute de quoi que
// ce soit derrière dans le code : rembourser (aucun remboursement n'existe ;
// c'est de l'argent réel, registre A — il se fait chez le fournisseur avec la
// référence affichée), « voir comme l'organisatrice » et « prolonger le
// stockage ». Rien n'est simulé (ADR-007, 10·c).
import "../orga/fete/fete.css";
import "./admin.css";
import { useEffect, useRef, useState } from "react";
import { useT } from "../i18n";
import { api } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { BackOffice, Bouton, Carte, Champ } from "../ui";
import { Chargement, Introuvable } from "../etats/Etats";
import { ilYa } from "../organisateur/temps";

function jour(iso, langue, sansFuseau = false) {
  if (!iso) return "";
  const d = new Date(sansFuseau ? `${iso}T12:00:00Z` : iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString(langue, { day: "numeric", month: "long", year: "numeric", ...(sansFuseau ? { timeZone: "UTC" } : {}) });
}

function Fiche({ id }) {
  const { t, langue } = useT();
  const [d, setD] = useState(null);
  const [etat, setEtat] = useState("");
  const [confirmer, setConfirmer] = useState(false);
  useEffect(() => { setD(null); setEtat(""); setConfirmer(false); api.adminSupportFiche(id).then(setD).catch(() => setEtat(t("bo.erreur"))); }, [id, t]);
  async function geste(nom) {
    setEtat("");
    try {
      setD(await (nom === "lien" ? api.adminSupportLien(id) : api.adminSupportDeconnexion(id)));
      setConfirmer(false);
      setEtat(t(nom === "lien" ? "bo.sup.lienEnvoye" : "bo.sup.deconnecte"));
    } catch (x) { setEtat(x.message || t("bo.erreur")); }
  }
  if (!d) return etat ? <p role="alert">{etat}</p> : <Chargement quoi="" blocs={2} />;
  const actif = d.statut === "actif";
  return (
    <div className="fe-deux">
      <div className="fe-colonne">
        <Carte titre={d.nom || d.email}>
          <p className="cv-doux">
            {[d.email, t("bo.sup.cree", { quand: jour(d.cree_le, langue) }),
              d.derniere_connexion ? t("bo.sup.derniere", { quand: ilYa(d.derniere_connexion, langue) }) : t("bo.sup.jamais")].join(" · ")}
          </p>
          {!actif && <p className="cv-petit fe-alerte">{t(`bo.sup.statut.${d.statut}`)}{d.statut_motif ? ` · ${d.statut_motif}` : ""}</p>}
          <div className="fe-boutons">
            {actif && <Bouton variante="contour" onClick={() => geste("lien")}>{t("bo.sup.lien")}</Bouton>}
            {confirmer ? (
              <>
                <Bouton variante="danger" onClick={() => geste("deconnexion")}>{t("bo.sup.deconnecterOui")}</Bouton>
                <Bouton variante="contour" onClick={() => setConfirmer(false)}>{t("bo.sup.annuler")}</Bouton>
              </>
            ) : <Bouton variante="contour" onClick={() => setConfirmer(true)}>{t("bo.sup.deconnecter")}</Bouton>}
          </div>
          {confirmer && <p className="cv-doux cv-petit">{t("bo.sup.deconnecterAide")}</p>}
          {etat && <p role="status" className="cv-petit">{etat}</p>}
        </Carte>
        {d.artisan && (
          <Carte titre={d.artisan.nom}>
            <p className="cv-doux">{t("bo.sup.artisan", { etat: t(`bo.sup.ae.${d.artisan.etat}`) })}</p>
          </Carte>
        )}
        {d.fetes.length ? d.fetes.map((f) => (
          <Carte key={f.id} titre={f.titre || t("bo.sup.sansTitre")}>
            <p className="cv-doux">
              {[f.date && jour(f.date, langue, true), f.ville, t(f.invites === 1 ? "bo.sup.invites.un" : "bo.sup.invites", { n: f.invites }),
                t(f.confirmes === 1 ? "bo.sup.confirmes.un" : "bo.sup.confirmes", { n: f.confirmes })].filter(Boolean).join(" · ")}
            </p>
            <p className="cv-doux cv-petit">{t("bo.sup.ref", { id: f.id })}</p>
          </Carte>
        )) : !d.artisan && <p className="fe-note">{t("bo.sup.aucuneFete")}</p>}
      </div>
      <div className="fe-colonne">
        <Carte titre={t("bo.sup.paiements")}>
          {d.paiements.length ? (
            <div className="fe-tableau bo-defile">
              <table>
                <thead><tr><th>{t("bo.sup.p.date")}</th><th>{t("bo.sup.p.fete")}</th><th>{t("bo.sup.p.montant")}</th><th>{t("bo.sup.p.etat")}</th><th>{t("bo.sup.p.ref")}</th></tr></thead>
                <tbody>
                  {d.paiements.map((p) => (
                    <tr key={p.id}>
                      <td>{jour(p.cree_le, langue)}</td>
                      <td>{[p.fete, p.plan].filter(Boolean).join(" · ")}</td>
                      <td>{new Intl.NumberFormat(langue, { style: "currency", currency: p.devise || "XOF" }).format(p.montant)}</td>
                      <td>{t(`bo.sup.p.${p.statut}`)}</td>
                      <td className="bo-ref">{p.ref_externe || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="cv-doux">{t("bo.sup.aucunPaiement")}</p>}
          {d.paiements.length > 0 && <p className="cv-doux cv-petit">{t("bo.sup.rembourser")}</p>}
        </Carte>
        <Carte titre={t("bo.sup.journal")}>
          {d.journal.length ? (
            <ol className="cv-liste bo-historique">
              {/* Pour un geste de l'équipe, l'appareil noté est celui de l'admin :
                  l'afficher ici ferait croire à un appareil du compte. */}
              {d.journal.map((l, i) => (
                <li key={i}>
                  <span>{l.libelle}{l.par_equipe ? ` · ${t("bo.sup.parEquipe")}` : ""}</span>
                  <span className="cv-doux cv-petit">{ilYa(l.quand, langue)}{l.appareil && !l.par_equipe ? ` · ${l.appareil}` : ""}</span>
                </li>
              ))}
            </ol>
          ) : <p className="cv-doux">{t("bo.sup.journalVide")}</p>}
        </Carte>
      </div>
    </div>
  );
}

export default function AdminSupport() {
  const { t } = useT();
  const { compte } = useAuth();
  const [q, setQ] = useState("");
  const [l, setL] = useState(null);
  const [choisi, setChoisi] = useState(null);
  const minuterie = useRef(0);
  useEffect(() => {
    // On attend que la saisie se pose : une requête par lettre tapée
    // fatiguerait le serveur pour rien.
    clearTimeout(minuterie.current);
    if (q.trim().length < 2) { setL(null); setChoisi(null); return undefined; }
    minuterie.current = setTimeout(() => {
      api.adminSupport(q.trim()).then((x) => { setL(x); setChoisi(x.length === 1 ? x[0].id : null); }).catch(() => setL([]));
    }, 300);
    return () => clearTimeout(minuterie.current);
  }, [q]);
  if (compte && compte.role !== "admin") return <Introuvable />;
  return (
    <BackOffice actif="support" membre={compte?.prenom || compte?.email}>
      <div className="fe fe--large">
        <div className="fe-tete"><div>
          <h1 className="cv-titre cv-titre--1 fe-h1">{t("bo.sup.titre")}</h1>
          <p className="cv-doux fe-resume">{t("bo.sup.sous")}</p>
        </div></div>
        <div className="bo-recherche">
          <Champ label={t("bo.sup.chercher")} type="search" aide={t("bo.sup.chercherAide")} value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" />
        </div>
        {l && l.length > 1 && (
          <ul className="cv-liste bo-resultats" aria-label={t("bo.sup.resultats")}>
            {l.map((x) => (
              <li key={x.id}>
                <button type="button" className="fe-msg" aria-pressed={x.id === choisi} onClick={() => setChoisi(x.id)}>
                  <span className="fe-msg__haut"><b>{x.nom || x.email}</b><span className="cv-doux cv-petit">{x.email}</span></span>
                  <span className="cv-doux cv-petit">{x.fetes.map((f) => f.titre).filter(Boolean).join(" · ") || t("bo.sup.aucuneFete")}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {l && !l.length && <p className="cv-doux">{t("bo.sup.rien")}</p>}
        {choisi && <Fiche key={choisi} id={choisi} />}
      </div>
    </BackOffice>
  );
}
