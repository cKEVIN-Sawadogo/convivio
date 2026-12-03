// LE MOTEUR DU SCANNER DE L'ACCUEIL (registre A).
//
// Extrait de pages/Scanner.jsx (refonte, phase 6, 2026-11-11) pour que
// l'ancien écran et celui de la refonte (jourj/) partagent un seul moteur :
// liste préchargée pour le hors-ligne, file d'attente, anti-rebond,
// confirmation du nombre de présents, caméra.
//
// ADR-009 (2026-11-17) — L'INVITATION N'EST PLUS UN TITRE D'ACCÈS :
//   · l'agent choisit l'ENTRÉE où il se tient (le moment) ; un QR unique vaut
//     pour la journée, mais une entrée par moment ;
//   · la règle de l'organisateur pour un invité sans « oui » : AVERTIR (ambre,
//     « Laisser entrer ») ou REFUSER (rouge, avec le nom ; « Faire entrer quand
//     même » si ce porteur en a le droit) ;
//   · hors ligne, la MÊME décision (scan/porte.js, tenu identique au serveur
//     par des vecteurs) avec la liste et la règle rafraîchies toutes les deux
//     minutes tant que le réseau est là ;
//   · une RÉPONSE du serveur (refus 409, 403) n'est jamais prise pour une
//     panne : le scanner ne bascule hors ligne que si le réseau manque.
//     Avant, toute exception basculait — un refus serait devenu une entrée.
import { useEffect, useRef, useState, useCallback } from "react";
import { useT } from "../i18n";
import { track } from "../analytics";
import { codeDepuisQr, codeConnu } from "./charge";
import { cleEntree, momentCourant } from "./porte";
import { issueEnLigne, issueHorsLigne } from "./issue";
import { messageCamera } from "./camera";
import { accesRetire, resultatAcces } from "./acces";
import { lecteurCamera } from "./relecture";

// Cle localStorage par evenement
export const kQueue = (id) => `scanner_queue_${id}`;
export const kDone = (id) => `scanner_done_${id}`;
export const kPorte = (id) => `scanner_porte_${id}`;
export const kMoment = (id) => `scanner_moment_${id}`;
const RAFRAICHIR_MS = 120000;

export function lire(cle, def) {
  try { return JSON.parse(localStorage.getItem(cle)) || def; } catch { return def; }
}
export function ecrire(cle, val) {
  try { localStorage.setItem(cle, JSON.stringify(val)); } catch { /* stockage plein ou bloqué */ }
}

// `codeDepuisQr` vit dans `scan/charge.js` depuis le 2026-10-28 : il doit lire
// DEUX formats (la charge courte « CV1.… » et l'ancien JSON des cartons déjà
// envoyés), et une règle de registre A se teste — ce qu'une fonction enfouie
// dans un composant ne permettait pas.

// Retour sensoriel : un bip (WebAudio) + vibration, pour pointer sans regarder l'écran.
let _audio = null;
export function feedback(ok) {
  try {
    _audio = _audio || new (window.AudioContext || window.webkitAudioContext)();
    const o = _audio.createOscillator(), g = _audio.createGain();
    o.connect(g); g.connect(_audio.destination);
    o.frequency.value = ok ? 880 : 220;     // aigu = ok, grave = refus ou alerte
    g.gain.value = 0.08;
    o.start();
    o.stop(_audio.currentTime + (ok ? 0.12 : 0.3));
  } catch { /* audio indisponible */ }
  try { navigator.vibrate?.(ok ? 80 : [60, 50, 60]); } catch { /* vibration indispo */ }
}

/** L'heure locale de l'appareil, au format de `porte.moment_courant`. */
function maintenantLocal() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** Les codes distincts déjà entrés (le compteur compte des INVITÉS). */
function codesEntres(cles) {
  return new Set([...cles].map((k) => { const i = k.lastIndexOf("|"); return i > 0 ? k.slice(0, i) : k; }));
}

// Composant réutilisable : la logique de scan (caméra, hors-ligne, bip, table)
// est paramétrée par les fonctions d'accès aux données (compte ou jeton délégué).
export function useScanneur({ id, fnCodes, fnPorte, fnVerifier, fnConfirmer, idLecteur = "lecteur-qr" }) {
  const { t, langue } = useT();
  const [pret, setPret] = useState(false);
  const [invMap, setInvMap] = useState(new Map()); // code -> { nb, nom, table, reponse, moments }
  const [porte, setPorte] = useState(() => lire(kPorte(id), null));
  const [moment, setMomentEtat] = useState(() => lire(kMoment(id), null));
  const [enAttente, setEnAttente] = useState(null); // {code, heure, nom, table, max, offline, qr, forcer, moment}
  const [resultat, setResultat] = useState(null); // une issue (scan/issue.js) + {etat:"ok"|"erreur", …}
  // RÉESSAYER LA CAMÉRA, POUR DE VRAI (2026-12-02). L'effet de la caméra ne
  // dépendait que de [pret, idLecteur] : « Réessayer » fermait l'écran
  // d'erreur sans rien relancer. Ce compteur, dans ses dépendances, le relance.
  const [essaiCamera, setEssaiCamera] = useState(0);
  const relancerCamera = useCallback(() => { setResultat(null); setEssaiCamera((n) => n + 1); }, []);
  const [enLigne, setEnLigne] = useState(navigator.onLine);
  const [aSync, setASync] = useState(lire(kQueue(id), []).length);
  const [compteur, setCompteur] = useState(0);
  const [total, setTotal] = useState(0);
  const [seq, setSeq] = useState(0); // re-declenche l'animation a chaque scan
  const [manuel, setManuel] = useState("");
  const scannerRef = useRef(null);
  const verrouRef = useRef(false);
  const enAttenteRef = useRef(false); // bloque le scan pendant la confirmation accompagnants
  // Réf stable vers les fonctions d'accès (évite de relancer la caméra à chaque rendu).
  const fnsRef = useRef({});
  fnsRef.current = { fnCodes, fnPorte, fnVerifier, fnConfirmer };

  const entresServeur = new Set((porte?.entres || []).map(([c, m]) => cleEntree(c, m)));
  const recompter = useCallback((p) => {
    const locales = Object.keys(lire(kDone(id), {}));
    const serveur = (p?.entres || []).map(([c, m]) => cleEntree(c, m));
    setCompteur(codesEntres([...locales, ...serveur]).size);
  }, [id]);

  // Le moment de l'entrée : celui choisi par l'agent s'il existe encore, sinon
  // celui de l'heure. Gardé sur l'appareil : un rechargement ne le perd pas.
  const momentEffectif = (() => {
    const ids = (porte?.moments || []).map((m) => m.id);
    if (!ids.length) return "";
    if (moment && ids.includes(moment)) return moment;
    return momentCourant(porte.moments, porte.date || "", maintenantLocal());
  })();
  const setMoment = useCallback((m) => { setMomentEtat(m); ecrire(kMoment(id), m); }, [id]);

  // Charge (puis rafraîchit) la liste et la règle pour le mode hors-ligne.
  const charger = useCallback(async () => {
    // Le rafraîchissement aussi apprend qu'une clé a été reprise : l'agent le
    // sait sans attendre l'invité suivant (2026-12-02). Une panne de réseau,
    // elle, garde la liste déjà là.
    const signaler = (err) => { const a = accesRetire(err); if (a) setResultat(resultatAcces(a, t)); return null; };
    const [invs, p] = await Promise.all([
      fnsRef.current.fnCodes().catch(signaler),
      fnsRef.current.fnPorte ? fnsRef.current.fnPorte().catch(signaler) : Promise.resolve(null),
    ]);
    if (invs) {
      const m = new Map();
      invs.forEach((i) => m.set(i.code, {
        nb: i.rsvp_nb || 0,
        nom: `${i.prenom || ""} ${i.nom || ""}`.trim(),
        // Refonte, phase 6 : la recherche par nom de l'accueil (lecture seule).
        table: i.table || null,
        marque: !!i.marque,
        reponse: i.rsvp_reponse || "",
        moments: i.moments || [],
      }));
      setInvMap(m);
      setTotal(invs.length);
    }
    if (p) { setPorte(p); ecrire(kPorte(id), p); }
    recompter(p || lire(kPorte(id), null));
    // `t` n'est PAS une dépendance : son identité change à chaque rendu, et
    // l'effet qui appelle `charger` se relancerait sans fin (même piège que
    // la caméra, plus bas). Le `t` du premier rendu suffit.
  }, [id, recompter]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    charger().finally(() => setPret(true));
    // Un « oui » de dernière minute, une règle changée, les entrées faites
    // aux autres portes : rafraîchis tant que le réseau est là.
    const minuterie = setInterval(() => { if (navigator.onLine) charger(); }, RAFRAICHIR_MS);
    return () => clearInterval(minuterie);
  }, [charger]);

  // Empêche la mise en veille de l'écran pendant le pointage (Wake Lock).
  useEffect(() => {
    let verrou = null;
    const demander = async () => {
      try { verrou = await navigator.wakeLock?.request("screen"); } catch { /* non supporté */ }
    };
    demander();
    const onVis = () => { if (document.visibilityState === "visible") demander(); };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      try { verrou?.release(); } catch { /* ignore */ }
    };
  }, []);

  useEffect(() => {
    const on = () => setEnLigne(true), off = () => setEnLigne(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); };
  }, []);

  // L'entrée notée SUR L'APPAREIL. Le compteur et la marque « déjà entré »
  // de la recherche lisent cette liste.
  const noterEntree = useCallback((code, m, heure) => {
    const done = lire(kDone(id), {});
    done[cleEntree(code, m)] = heure; ecrire(kDone(id), done);
  }, [id]);

  const noterHorsLigne = useCallback(({ code, heure, presents, qr, forcer, moment: m }) => {
    noterEntree(code, m, heure);
    // La file d'attente garde le QR : au retour du réseau, le serveur peut
    // encore vérifier la signature. Sans lui, une soirée entière pointée
    // hors-ligne serait consignée comme « saisie » alors qu'elle a bien été
    // scannée.
    const q = lire(kQueue(id), []); q.push({ code, heure, presents, qr, forcer: !!forcer, moment: m }); ecrire(kQueue(id), q);
    setASync(q.length);
  }, [id, noterEntree]);

  // Enregistre l'arrivée pour de bon (en ligne ou hors-ligne), avec le nombre réel de présents.
  // `qr` est la chaîne d'origine : payload signé si la caméra a lu un QR,
  // code nu si l'agent l'a tapé. On la transmet au serveur, qui en DÉDUIT le
  // mode d'admission (SCAN-01).
  const finaliser = useCallback(async (e) => {
    const { code, heure, presents, offline, nom, table = null, marque = false, forcer, moment: m } = e;
    let async = !!offline;
    if (!offline) {
      try {
        const r = await fnsRef.current.fnConfirmer(code, heure, presents, e.qr, { moment: m, forcer: !!forcer });
        if (r && r.deja) {
          noterEntree(code, m, r.heure || heure);
          recompter(porte);
          setResultat({ etat: "deja", code, nom: nom || code, dejaHeure: r.heure || "" });
          feedback(false);
          return;
        }
        // LE COMPTEUR SUIT L'ENTRÉE (2026-12-02). Confirmée en ligne, une
        // entrée n'était notée nulle part sur l'appareil (seul le hors-ligne
        // écrivait la liste), et `recompter(porte)` relisait la liste d'AVANT :
        // à l'essai en production, « 0 sur 2 arrivés » après l'entrée de
        // Camille, et pas de « déjà entré » dans la recherche, pendant les deux
        // minutes du rafraîchissement suivant. Le serveur a dit oui : on note.
        noterEntree(code, m, heure);
      } catch (err) {
        const acces = accesRetire(err);
        if (acces) { setResultat(resultatAcces(acces, t)); feedback(false); return; }
        if (err && err.statut) {
          // Le serveur a RÉPONDU non (règle changée entre « vérifier » et
          // « confirmer », droit de forcer retiré) : jamais d'entrée en douce.
          setResultat({ etat: "regle", code, nom: nom || code, raison: err.donnees?.raison || err.donnees?.erreur || "",
            forcable: false, momentsInvite: [], table });
          feedback(false);
          return;
        }
        // Le réseau a lâché entre les deux appels : la décision est prise,
        // on la garde hors ligne.
        async = true;
      }
    }
    if (async) noterHorsLigne({ code, heure, presents, qr: e.qr, forcer, moment: m });
    setResultat({ etat: "ok", code, nom: nom || code, presents, async, table, marque, force: !!forcer });
    recompter(porte);
    feedback(true);
    track("pointage_arrivee", { mode: async ? "hors_ligne" : "en_ligne" }); // N2 : usage jour J
  }, [noterHorsLigne, noterEntree, recompter, porte]); // eslint-disable-line react-hooks/exhaustive-deps

  // Faire entrer selon une issue : par le nombre de présents s'il y a des
  // accompagnants, directement sinon. `forcer` : passage forcé.
  const admettre = useCallback(async (issue, ctx, forcer = false) => {
    const e = { code: issue.code, heure: ctx.heure, nom: issue.nom, table: issue.table, marque: !!issue.marque, qr: ctx.qr,
      offline: ctx.offline, forcer, moment: ctx.offline ? ctx.moment : (issue.moment || ctx.moment) };
    if ((issue.max || 1) > 1) {
      enAttenteRef.current = true;
      setEnAttente({ ...e, max: issue.max });
      feedback(true);
    } else {
      await finaliser({ ...e, presents: 1 });
    }
  }, [finaliser]);

  const presenter = useCallback(async (issue, ctx) => {
    if (issue.etat === "admettre") { await admettre(issue, ctx); return; }
    setResultat({ ...issue, ctx });
    feedback(false);
  }, [admettre]);

  const traiter = useCallback(async (qr) => {
    if (verrouRef.current || enAttenteRef.current) return;
    verrouRef.current = true;
    setTimeout(() => { verrouRef.current = false; }, 1200); // anti-rebond
    setSeq((s) => s + 1);

    const codeLu = codeDepuisQr(qr);
    const heure = new Date().toLocaleTimeString(langue || "fr", { hour: "2-digit", minute: "2-digit" });
    const ctx = { qr, heure, moment: momentEffectif, offline: false };

    if (navigator.onLine) {
      let r = null;
      try {
        r = await fnsRef.current.fnVerifier(qr, momentEffectif);
      } catch (err) {
        // L'ACCÈS DE L'AGENT, PAS L'INVITÉ (2026-12-02) : clé reprise, accès
        // expiré, formule sans scan. Avant, l'écran disait « Invitation non
        // valide » et conseillait de chercher le nom.
        const acces = accesRetire(err);
        if (acces) { setResultat(resultatAcces(acces, t)); feedback(false); return; }
        if (err && err.statut) {
          // Réponse du serveur (fête fermée…) : on le dit, on ne bascule pas
          // hors ligne.
          setResultat({ etat: "invalide", code: codeLu, nom: codeLu, detail: err.message });
          feedback(false);
          return;
        }
        // panne de réseau : bascule en mode hors-ligne
      }
      if (r) {
        // Le code tel que la BASE le connaît. L'agent a pu taper « A3F91C0D »
        // pour « a3f91c0d » : confirmer avec le texte tapé échouait à l'étape
        // suivante, après que l'écran a dit « autorisé » (issue.js).
        await presenter(issueEnLigne(r, codeLu), ctx);
        return;
      }
    }
    // --- Mode hors-ligne : la même règle, avec la liste et la porte gardées ---
    const done = lire(kDone(id), {});
    // Même tolérance de casse qu'en ligne : le code est imprimé en capitales.
    const code = codeConnu(invMap, codeLu);
    const info = code !== null ? invMap.get(code) : null;
    if (!info) {
      setResultat({ etat: "invalide", code: codeLu, nom: codeLu, detail: t("scan.unknownOffline") });
      feedback(false);
      return;
    }
    const cle = cleEntree(code, momentEffectif);
    const deja = done[cle] || (entresServeur.has(cle) ? true : false);
    await presenter(issueHorsLigne(info, code, porte, momentEffectif, deja), { ...ctx, offline: true });
  }, [id, invMap, porte, momentEffectif, entresServeur, presenter, t, langue]);

  // La caméra lit par cette référence : elle appelle toujours le dernier
  // `traiter` (liste, règle et moment à jour) sans redémarrer.
  const traiterRef = useRef(traiter);
  traiterRef.current = traiter;

  // L'agent a lu l'alerte ou demande un passage forcé : il fait entrer.
  const laisserEntrer = useCallback(async () => {
    const r = resultat;
    if (!r || !r.ctx) return;
    setResultat(null);
    await admettre(r, r.ctx, r.etat === "regle");
  }, [resultat, admettre]);

  // L'agent choisit le nombre réel de personnes entrées sous ce QR.
  // La question RESTE affichée, et la caméra bloquée, jusqu'à la réponse du
  // serveur (2026-12-03). Fermée avant l'appel, elle laissait revenir l'écran
  // de la caméra le temps de l'aller-retour : la caméra relisait le QR encore
  // tendu et « Bienvenue » virait à « Déjà entré » (voir relecture.js).
  // La question restant à l'écran, une seconde touche (« 2 » tapé deux fois)
  // ne doit pas inscrire l'entrée deux fois : `envoiRef` la bloque.
  const envoiRef = useRef(false);
  const choisirPresents = async (n) => {
    const e = enAttente;
    if (!e) { enAttenteRef.current = false; return; }
    if (envoiRef.current) return;
    envoiRef.current = true;
    try {
      await finaliser({ ...e, presents: n });
    } finally {
      envoiRef.current = false;
      setEnAttente(null);
      enAttenteRef.current = false;
    }
  };

  /** Cet invité est-il déjà entré à l'entrée où se tient l'agent ? */
  const estEntre = (code) => {
    const cle = cleEntree(code, momentEffectif);
    return !!lire(kDone(id), {})[cle] || entresServeur.has(cle);
  };

  // Une panne de caméra ne recouvre jamais un accès fermé (2026-12-02) : sans
  // accès, la caméra n'importe plus, et l'agent doit lire POURQUOI.
  const panneCamera = (r) => setResultat((avant) => (avant && avant.acces ? avant : r));

  // Demarre la camera
  useEffect(() => {
    if (!pret) return;
    let actif = true;
    // La caméra exige un contexte sécurisé (HTTPS), sauf sur localhost.
    const hote = window.location.hostname;
    const sesur = window.isSecureContext || hote === "localhost" || hote === "127.0.0.1";
    // `camera: true` : une panne de CAMÉRA, pas une réponse sur un invité.
    // L'écran propose alors de chercher par le nom (2026-12-02).
    if (!sesur) {
      panneCamera({ etat: "erreur", camera: true, titre: t("scan.httpsRequired"), detail: t("scan.httpsDetail") });
      return;
    }
    // Aucun accès caméra possible (navigateur intégré d'une messagerie,
    // ancien navigateur) : on le dit tout de suite. Charger la bibliothèque
    // pour rien laissait l'écran attendre une caméra qui ne viendrait pas ;
    // la recherche par nom reste là.
    if (!navigator.mediaDevices?.getUserMedia) {
      panneCamera({ etat: "erreur", camera: true, titre: t("scan.cameraUnavailable"), detail: t("jj.camera.absente") });
      return;
    }
    import("html5-qrcode").then(async ({ Html5Qrcode, Html5QrcodeSupportedFormats }) => {
      if (!actif) return;
      // On ne décode QUE les QR codes (pas les autres codes-barres) → bien plus rapide.
      const sc = new Html5Qrcode(idLecteur, {
        formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
        // Utilise le décodeur natif du navigateur (BarcodeDetector) s'il existe :
        // décodage quasi instantané sur Chrome/Android, sinon repli JS automatique.
        experimentalFeatures: { useBarCodeDetectorIfSupported: true },
      });
      scannerRef.current = sc;
      const cfg = {
        fps: 24,                       // plus d'images analysées par seconde
        // Zone de visée large (70 % du côté le plus court) : pas besoin de viser précisément.
        qrbox: (w, h) => { const m = Math.floor(Math.min(w, h) * 0.7); return { width: m, height: m }; },
        aspectRatio: 1.0,
        disableFlip: true,             // on n'essaie pas l'image miroir → 2× moins de calcul
        videoConstraints: {
          facingMode: "environment",
          width: { ideal: 1280 }, height: { ideal: 720 },
        },
      };
      // `traiter` change avec la liste et le moment : la caméra appelle la
      // DERNIÈRE version, sans redémarrer à chaque rafraîchissement.
      // Un QR qui reste dans le champ n'est lu qu'une fois (relecture.js).
      const lu = lecteurCamera((txt) => traiterRef.current(txt));
      try {
        // 1) caméra arrière de préférence
        await sc.start({ facingMode: "environment" }, cfg, lu, () => {});
      } catch {
        // 2) repli : première caméra disponible (utile sur PC / webcam frontale)
        try {
          const cams = await Html5Qrcode.getCameras();
          if (!cams || !cams.length) throw Object.assign(new Error("no camera"), { name: "NotFoundError" });
          await sc.start(cams[cams.length - 1].id, cfg, lu, () => {});
        } catch (e2) {
          // Le message du navigateur (« Permission denied »…) ne s'affiche
          // plus tel quel : il est classé, puis dit en mots de l'accueil.
          panneCamera({ etat: "erreur", camera: true, titre: t("scan.cameraUnavailable"), detail: t(messageCamera(e2)) });
        }
      }
    });
    return () => {
      actif = false;
      const sc = scannerRef.current;
      // `stop()` LÈVE (de façon synchrone, une chaîne) quand la caméra n'a
      // jamais démarré : refus d'autorisation, pas de caméra, page sans
      // HTTPS. Le `.catch` de la promesse ne l'attrapait pas, et quitter
      // l'écran du scanner après une caméra refusée finissait en erreur non
      // rattrapée (trouvé le 2026-11-17 par le banc jsdom de la porte).
      if (sc) {
        try { sc.stop().then(() => sc.clear()).catch(() => {}); } catch { /* jamais démarrée */ }
      }
    };
    // `t` n'est PAS une dépendance : son identité change à chaque rendu, et
    // cet effet pose un état (caméra indisponible) — boucle de rendu sans
    // fin, trouvée par le banc jsdom le 2026-11-17. Le `t` du rendu où la
    // caméra démarre suffit : la langue ne change pas pendant le pointage.
  }, [pret, idLecteur, essaiCamera]); // eslint-disable-line react-hooks/exhaustive-deps
  const synchroniser = async () => {
    const q = lire(kQueue(id), []);
    const restants = [];
    for (const item of q) {
      try {
        // `hors_ligne` : l'arrivée a DÉJÀ eu lieu ; le serveur la consigne
        // (avec son motif) au lieu de la refuser.
        await fnsRef.current.fnConfirmer(item.code, item.heure, item.presents || 1, item.qr,
          { moment: item.moment || "", forcer: !!item.forcer, hors_ligne: true });
      } catch (err) {
        // Le serveur a répondu (invité supprimé depuis…) : rejouer ne
        // changerait rien. Seule une panne de réseau garde l'arrivée en file.
        if (!(err && err.statut)) restants.push(item);
      }
    }
    ecrire(kQueue(id), restants);
    setASync(restants.length);
    charger();
  };

  return { pret, invMap, porte, moment: momentEffectif, setMoment, enAttente, resultat, setResultat, enLigne,
    aSync, compteur, total, seq, manuel, setManuel, traiter, choisirPresents, laisserEntrer, estEntre, synchroniser,
    relancerCamera };
}
