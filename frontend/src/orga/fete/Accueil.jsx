// L'ACCUEIL DU JOUR J : les clés de l'équipe d'accueil (trousseau.py).
// Une clé = un téléphone : l'organisateur montre le code, la personne le
// scanne, son téléphone devient l'accès d'accueil. « Reprendre la clé »
// la coupe sans bruit. Le QR est servi par le serveur, derrière la session
// de l'organisateur (registre A : le navigateur ne fabrique aucun QR).
//
// ADR-009 : la RÈGLE DE LA PORTE (avertir / refuser un invité sans « oui »)
// se change ici, et chaque clé peut recevoir le droit de « laisser passer »
// hors de la règle. Ce droit se donne clé par clé : confier la porte à un
// cousin ne lui confie pas l'exception.
import { useCallback, useEffect, useState } from "react";
import { useT } from "../../i18n";
import { api, creerCle, imageAuthentifiee, listerCles, modifierCle, reprendreCle } from "../../api/client";
import ReglePorte from "../ReglePorte";
import { Bouton, Carte, Champ, QR, chemins } from "../../ui";
import { Chargement } from "../../etats/Etats";
import { ilYa } from "../../organisateur/temps";
import { useFete } from "./EspaceFete";

function CodeCle({ id, cle }) {
  const { t } = useT();
  const [src, setSrc] = useState("");
  useEffect(() => {
    let url = "";
    imageAuthentifiee(`/api/evenements/${id}/cles/${cle.id}/qr.png`).then((u) => { url = u; setSrc(u); }).catch(() => setSrc(""));
    return () => { if (url) URL.revokeObjectURL(url); };
  }, [id, cle.id]);
  return (
    <div className="fe-code">
      {src ? <QR src={src} libelle={t("ac.qrLibelle", { nom: cle.nom })} taille={200} /> : <Chargement quoi="" blocs={1} />}
      <p className="cv-doux cv-petit">{t("ac.qr", { nom: cle.nom })}</p>
    </div>
  );
}

export default function Accueil() {
  const { t, langue } = useT();
  const { id, ev, recharger } = useFete();
  const [regle, setRegle] = useState(null);
  const [regleNote, setRegleNote] = useState("");
  const [cles, setCles] = useState(null);
  const [nom, setNom] = useState("");
  const [montre, setMontre] = useState(null);
  const [erreur, setErreur] = useState(false);
  const charger = useCallback(() => listerCles(id).then(setCles).catch(() => setErreur(true)), [id]);
  useEffect(() => { charger(); }, [charger]);
  async function creer(e) {
    e.preventDefault();
    if (!nom.trim()) return;
    try { const c = await creerCle(id, nom.trim()); setNom(""); setMontre(c.id); await charger(); recharger().catch(() => {}); } catch { setErreur(true); }
  }
  async function changerRegle(r) {
    const avant = regle ?? ev?.porte_sans_oui ?? "avertir";
    setRegle(r); setRegleNote("");
    try {
      await api.modifierEvenement(id, { porte_sans_oui: r });
      setRegleNote(t("po.c.enregistre"));
      recharger().catch(() => {});
    } catch {
      // Le choix n'a pas été pris : on remet l'ancien sous les yeux, jamais
      // un bouton coché qui ment sur la porte.
      setRegle(avant); setErreur(true);
    }
  }
  async function basculerForcer(c) {
    try { await modifierCle(id, c.id, !c.peut_forcer); charger(); } catch { setErreur(true); }
  }
  async function reprendre(c) {
    try { await reprendreCle(id, c.id); setMontre(null); charger(); } catch { setErreur(true); }
  }
  if (!cles) return erreur ? <p role="alert">{t("ac.erreur")}</p> : <Chargement quoi="" blocs={2} />;
  return (
    <div className="fe">
      <div className="fe-tete"><div>
        <h1 className="cv-titre cv-titre--1 fe-h1">{t("ac.titre")}</h1>
        <p className="cv-doux fe-resume">{t("ac.sous")}</p>
      </div>
      <Bouton variante="contour" icone="qr" vers={chemins.fete(id, "scan")}>{t("ac.scanner")}</Bouton></div>
      {erreur && <p role="alert" className="fe-note">{t("ac.erreur")}</p>}
      <Carte>
        <ReglePorte valeur={regle ?? ev?.porte_sans_oui ?? "avertir"} onChange={changerRegle} />
        {regleNote && <p role="status" className="cv-doux cv-petit">{regleNote}</p>}
      </Carte>
      <Carte titre={t("ac.cles")}>
        {!cles.length && <p className="cv-doux">{t("ac.vide")}</p>}
        <ul className="cv-liste">
          {cles.map((c) => (
            <li key={c.id} className="fe-cle">
              <span>
                <b>{c.nom}</b>
                <span className="cv-doux cv-petit"> · {c.revoquee ? t("ac.reprise") : c.liee ? t("ac.liee") : t("ac.attente")}
                  {c.derniere_vue_le && !c.revoquee ? ` · ${t("ac.vue", { quand: ilYa(c.derniere_vue_le, langue) })}` : ""}</span>
              </span>
              {!c.revoquee && (
                <span className="fe-boutons">
                  {!c.liee && <Bouton taille="petit" variante="contour" onClick={() => setMontre(montre === c.id ? null : c.id)}>{montre === c.id ? t("ac.cacher") : t("ac.montrer")}</Bouton>}
                  <Bouton taille="petit" variante="danger" onClick={() => reprendre(c)}>{t("ac.reprendre")}</Bouton>
                </span>
              )}
              {!c.revoquee && (
                <label className="fe-cle__forcer">
                  <input type="checkbox" checked={!!c.peut_forcer} onChange={() => basculerForcer(c)} />
                  <span>{t("po.k.forcer")}<span className="cv-doux cv-petit"> · {t("po.k.forcerAide")}</span></span>
                </label>
              )}
              {montre === c.id && !c.revoquee && <CodeCle id={id} cle={c} />}
            </li>
          ))}
        </ul>
        <form className="fe-ajout" onSubmit={creer}>
          <Champ label={t("ac.nom")} value={nom} maxLength={60} onChange={(e) => setNom(e.target.value)} />
          <Bouton type="submit" variante="prune">{t("ac.creer")}</Bouton>
        </form>
        <p className="cv-doux cv-petit">{t("ac.aide")}</p>
      </Carte>
    </div>
  );
}
