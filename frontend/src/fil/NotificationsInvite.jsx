// « ÊTRE PRÉVENU » — LE TÉLÉPHONE DE L'INVITÉ (ADR-012, 2026-11-24).
//
// Décidé avec Christian : l'invité active lui-même (jamais de demande
// spontanée) ; il est alors prévenu des annonces des hôtes, des changements
// d'heure, de lieu ou de date, et des publications des autres invités. Tout
// est coché ; il décoche ce qu'il veut. Pas de compte : tout passe par son
// lien signé (backend : notifications.abonner_invite).
//
// Deux tenues : la carte complète (« Moi »), et `compacte` en haut du fil,
// qui ne s'affiche que tant que rien n'est activé — et reste, avec sa
// confirmation, juste après l'activation (leçon du côté organisateur).
import { useCallback, useEffect, useState } from "react";
import { useT } from "../i18n";
import { apiPush } from "../api/client";
import { Bouton, Carte, Interrupteur } from "../ui";
import { capacites, cleEnOctets, etat as calculerEtat, memeCle } from "../orga/fete/push";
import { apiFil } from "./api";

const CHOIX = ["annonces", "changements", "publications"];

async function enregistrement() {
  await navigator.serviceWorker.register("/sw.js");
  return navigator.serviceWorker.ready;
}

// Une réponse du serveur est écrite pour la personne ; une erreur du
// navigateur ne l'est pas (même règle que la carte de l'organisateur).
const messageDErreur = (x, t) => (x?.statut ? x.message : t("ni.erreur"));

export default function NotificationsInvite({ jeton, compacte = false }) {
  const { t, langue } = useT();
  const [e, setE] = useState("chargement");
  const [cle, setCle] = useState(null);
  const [prefs, setPrefs] = useState(null);
  const [endpoint, setEndpoint] = useState(null);
  const [message, setMessage] = useState("");
  const [occupe, setOccupe] = useState(false);
  const [vientDActiver, setVientDActiver] = useState(false);

  const lire = useCallback(async () => {
    const cap = capacites();
    let serveur = { actif: false };
    try { serveur = await apiPush.cle(); } catch { /* serveur muet : rien à proposer */ }
    setCle(serveur.cle || null);
    let abonne = false;
    if (serveur.actif && cap.api && Notification.permission === "granted") {
      try {
        const reg = await enregistrement();
        const sub = await reg.pushManager.getSubscription();
        if (sub && memeCle(sub, cleEnOctets(serveur.cle))) {
          // Cet appareil peut être abonné pour un AUTRE invité (un téléphone
          // prêté) : on demande au serveur ce qu'il sait pour CELUI-CI.
          const { preferences } = await apiFil.pushLire(jeton, sub.endpoint);
          if (preferences) { abonne = true; setPrefs(preferences); setEndpoint(sub.endpoint); }
        }
      } catch { abonne = false; }
    }
    setE(calculerEtat({ serveurActif: serveur.actif, ...cap, permission: cap.api ? Notification.permission : "default", abonne }));
  }, [jeton]);

  useEffect(() => { lire(); }, [lire]);

  async function activer() {
    setOccupe(true);
    setMessage("");
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") { setE(permission === "denied" ? "refuse" : "inactif"); return; }
      const reg = await enregistrement();
      let sub = await reg.pushManager.getSubscription();
      if (sub && !memeCle(sub, cleEnOctets(cle))) { await sub.unsubscribe(); sub = null; }
      if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: cleEnOctets(cle) });
      const { preferences } = await apiFil.pushAbonner(jeton, { ...sub.toJSON(), langue });
      setPrefs(preferences);
      setEndpoint(sub.endpoint);
      setE("actif");
      setVientDActiver(true);
      setMessage(t("ni.active"));
    } catch (x) {
      if (x?.name === "NotAllowedError") setE("refuse");
      setMessage(messageDErreur(x, t));
    } finally { setOccupe(false); }
  }

  async function choisir(nom, valeur) {
    const avant = prefs;
    setPrefs({ ...prefs, [nom]: valeur });
    try {
      const reg = await enregistrement();
      const sub = await reg.pushManager.getSubscription();
      const { preferences } = await apiFil.pushAbonner(jeton, { ...sub.toJSON(), langue, preferences: { [nom]: valeur } });
      setPrefs(preferences);
    } catch (x) { setPrefs(avant); setMessage(messageDErreur(x, t)); }
  }

  async function desactiver() {
    setOccupe(true);
    setMessage("");
    try {
      // On ne désabonne que CET invité : l'appareil peut servir à un autre
      // (ou à l'organisateur, sur un autre espace). L'abonnement du
      // navigateur reste ; le serveur, lui, n'enverra plus rien pour ce lien.
      await apiFil.pushDesabonner(jeton, endpoint);
      setE("inactif");
      setPrefs(null);
    } catch (x) { setMessage(messageDErreur(x, t)); } finally { setOccupe(false); }
  }

  async function essayer() {
    setMessage("");
    try {
      const { appareils } = await apiFil.pushEssai(jeton);
      setMessage(t(appareils ? "ni.essaiParti" : "ni.essaiAucun"));
    } catch (x) { setMessage(messageDErreur(x, t)); }
  }

  if (e === "chargement" || e === "indisponible") return null;
  if (compacte && !vientDActiver && !["inactif", "ios-a-installer"].includes(e)) return null;

  const corps = {
    "ios-a-installer": <ol className="cv-petit ni-etapes"><li>{t("nt.ios1")}</li><li>{t("nt.ios2")}</li><li>{t("ni.ios3")}</li></ol>,
    "non-supporte": <p className="cv-doux cv-petit">{t("nt.nonSupporte")}</p>,
    refuse: <p className="cv-doux cv-petit">{t("nt.refuse")}</p>,
    inactif: (
      <div className="ni-boutons">
        <Bouton variante="or" onClick={activer} disabled={occupe || !cle}>{t("ni.activer")}</Bouton>
      </div>
    ),
    actif: (
      <>
        {!compacte && prefs && (
          <div className="ni-choix">
            {CHOIX.map((c) => (
              <Interrupteur key={c} libelle={t(`ni.${c}`)} precision={t(`ni.${c}Aide`)} actif={prefs[c]}
                onChange={(v) => choisir(c, v)} />
            ))}
          </div>
        )}
        {!compacte && (
          <div className="ni-boutons">
            <Bouton variante="contour" onClick={essayer} disabled={occupe}>{t("nt.essai")}</Bouton>
            <Bouton variante="lien" onClick={desactiver} disabled={occupe}>{t("nt.desactiver")}</Bouton>
          </div>
        )}
      </>
    ),
  }[e];

  return (
    <Carte titre={t("ni.titre")}>
      <p className="cv-doux cv-petit">{t(compacte ? "ni.aideCourte" : "ni.aide")}</p>
      {corps}
      {message && <p role="status" className="cv-petit">{message}</p>}
    </Carte>
  );
}
