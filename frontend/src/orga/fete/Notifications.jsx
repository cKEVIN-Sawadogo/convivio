// « ÊTRE PRÉVENU SUR CE TÉLÉPHONE » (ADR-011, 2026-11-24).
//
// Le besoin de Christian : pendant la fête, l'organisateur n'est pas sur son
// portail ; une photo d'invité attend pourtant sa validation. Il active ici
// les notifications de CET appareil : chaque photo à valider (avec les
// boutons), chaque réponse, chaque contribution, chaque signalement.
//
// Deux tenues : la carte complète des Réglages, et `compacte` sur le tableau
// de bord, qui ne s'affiche QUE tant que rien n'est activé (une invitation
// discrète, jamais un rappel une fois que c'est fait).
import { useCallback, useEffect, useState } from "react";
import { useT } from "../../i18n";
import { apiPush } from "../../api/client";
import { Bouton, Carte } from "../../ui";
import { capacites, cleEnOctets, etat as calculerEtat, memeCle } from "./push";

// Le message montré quand ça échoue. Une réponse du SERVEUR (elle porte un
// `statut`) est écrite pour l'organisateur ; une erreur du NAVIGATEUR ne
// l'est pas (« Registration failed - permission denied », en anglais
// technique : vu dans Chromium le 2026-11-24) — on dit alors les choses
// simplement. Un refus du navigateur renvoie à l'état « bloqué ».
function messageDErreur(x, t) {
  if (x?.statut) return x.message;
  return t("nt.erreur");
}

async function enregistrement() {
  await navigator.serviceWorker.register("/sw.js");
  return navigator.serviceWorker.ready;
}

export default function Notifications({ compacte = false }) {
  const { t } = useT();
  const [e, setE] = useState("chargement");
  const [cle, setCle] = useState(null);
  const [message, setMessage] = useState("");
  const [occupe, setOccupe] = useState(false);
  // Activé à l'instant, depuis CETTE carte : elle reste, avec sa
  // confirmation (sur le tableau de bord, elle disparaissait au clic — on ne
  // savait pas si le geste avait marché ; trouvé par le test, 2026-11-24).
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
          // Redonné au serveur à chaque visite : l'appareil suit le compte
          // connecté, et un abonnement oublié côté serveur revient.
          await apiPush.abonner(sub.toJSON());
          abonne = true;
        } else if (sub) {
          await sub.unsubscribe();
        }
      } catch { abonne = false; }
    }
    setE(calculerEtat({ serveurActif: serveur.actif, ...cap, permission: cap.api ? Notification.permission : "default", abonne }));
  }, []);

  useEffect(() => { lire(); }, [lire]);

  async function activer() {
    setOccupe(true);
    setMessage("");
    try {
      // La demande d'autorisation DOIT partir d'un geste (ce bouton) : un
      // navigateur refuse, ou bloque pour de bon, une demande spontanée.
      const permission = await Notification.requestPermission();
      if (permission !== "granted") { setE(permission === "denied" ? "refuse" : "inactif"); return; }
      const reg = await enregistrement();
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: cleEnOctets(cle) });
      await apiPush.abonner(sub.toJSON());
      setE("actif");
      setVientDActiver(true);
      setMessage(t("nt.active"));
    } catch (x) {
      if (x?.name === "NotAllowedError") setE("refuse");
      setMessage(messageDErreur(x, t));
    } finally { setOccupe(false); }
  }

  async function desactiver() {
    setOccupe(true);
    setMessage("");
    try {
      const reg = await enregistrement();
      const sub = await reg.pushManager.getSubscription();
      if (sub) { await apiPush.desabonner(sub.endpoint).catch(() => {}); await sub.unsubscribe(); }
      setE("inactif");
    } catch (x) { setMessage(messageDErreur(x, t)); } finally { setOccupe(false); }
  }

  async function essayer() {
    setMessage("");
    try {
      const { appareils } = await apiPush.essai();
      setMessage(t(appareils ? "nt.essaiParti" : "nt.essaiAucun"));
    } catch (x) { setMessage(messageDErreur(x, t)); }
  }

  if (e === "chargement" || e === "indisponible") return null;
  if (compacte && !vientDActiver && !["inactif", "ios-a-installer"].includes(e)) return null;

  const corps = {
    "ios-a-installer": <ol className="cv-petit nt-etapes"><li>{t("nt.ios1")}</li><li>{t("nt.ios2")}</li><li>{t("nt.ios3")}</li></ol>,
    "non-supporte": <p className="cv-doux cv-petit">{t("nt.nonSupporte")}</p>,
    refuse: <p className="cv-doux cv-petit">{t("nt.refuse")}</p>,
    inactif: (
      <div className="fe-boutons">
        <Bouton variante="prune" onClick={activer} disabled={occupe || !cle}>{t("nt.activer")}</Bouton>
      </div>
    ),
    actif: (
      <>
        <p className="cv-petit">{t("nt.actif")}</p>
        <div className="fe-boutons">
          <Bouton variante="contour" onClick={essayer} disabled={occupe}>{t("nt.essai")}</Bouton>
          <Bouton variante="lien" onClick={desactiver} disabled={occupe}>{t("nt.desactiver")}</Bouton>
        </div>
      </>
    ),
  }[e];

  return (
    <Carte titre={t("nt.titre")}>
      <p className="cv-doux cv-petit">{t(compacte ? "nt.aideCourte" : "nt.aide")}</p>
      {corps}
      {message && <p role="status" className="cv-petit">{message}</p>}
    </Carte>
  );
}
