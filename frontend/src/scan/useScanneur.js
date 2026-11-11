// LE MOTEUR DU SCANNER DE L'ACCUEIL (registre A).
//
// Extrait TEL QUEL de pages/Scanner.jsx (refonte, phase 6, 2026-11-11) pour
// que l'ancien écran et celui de la refonte (jourj/) partagent un seul
// moteur : liste préchargée pour le hors-ligne, file d'attente, anti-rebond,
// confirmation du nombre de présents, caméra. Aucune règle n'a changé ici ;
// seule l'identité de l'élément vidéo devient un paramètre (`idLecteur`).
import { useEffect, useRef, useState, useCallback } from "react";
import { useT } from "../i18n";
import { track } from "../analytics";
import { codeDepuisQr, codeConnu } from "./charge";

// Cle localStorage par evenement
export const kQueue = (id) => `scanner_queue_${id}`;
export const kDone = (id) => `scanner_done_${id}`;

export function lire(cle, def) {
  try { return JSON.parse(localStorage.getItem(cle)) || def; } catch { return def; }
}
export function ecrire(cle, val) { localStorage.setItem(cle, JSON.stringify(val)); }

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
    o.frequency.value = ok ? 880 : 220;     // aigu = ok, grave = refus
    g.gain.value = 0.08;
    o.start();
    o.stop(_audio.currentTime + (ok ? 0.12 : 0.3));
  } catch { /* audio indisponible */ }
  try { navigator.vibrate?.(ok ? 80 : [60, 50, 60]); } catch { /* vibration indispo */ }
}

// Composant réutilisable : la logique de scan (caméra, hors-ligne, bip, table)
// est paramétrée par les fonctions d'accès aux données (compte ou jeton délégué).
export function useScanneur({ id, fnCodes, fnVerifier, fnConfirmer, idLecteur = "lecteur-qr" }) {
  const { t, langue } = useT();
  const [pret, setPret] = useState(false);
  const [invMap, setInvMap] = useState(new Map()); // code -> { nb, nom }
  const [enAttente, setEnAttente] = useState(null); // {code, heure, nom, table, max, offline}
  const [resultat, setResultat] = useState(null); // {ok, couleur, titre, detail}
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
  fnsRef.current = { fnCodes, fnVerifier, fnConfirmer };

  // Charge la liste des codes pour le mode hors-ligne
  useEffect(() => {
    fnsRef.current.fnCodes()
      .then((invs) => {
        const m = new Map();
        invs.forEach((i) => m.set(i.code, {
          nb: i.rsvp_nb || 0,
          nom: `${i.prenom || ""} ${i.nom || ""}`.trim(),
          // Refonte, phase 6 : la recherche par nom de l'accueil (lecture seule).
          table: i.table || null,
          reponse: i.rsvp_reponse || "",
        }));
        setInvMap(m);
        setTotal(invs.length);
        // Reprend le compteur d'arrivées déjà enregistrées localement.
        setCompteur(Object.keys(lire(kDone(id), {})).length);
      })
      .catch(() => {})
      .finally(() => setPret(true));
  }, [id]);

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

  // Enregistre l'arrivée pour de bon (en ligne ou hors-ligne), avec le nombre réel de présents.
  // `qr` est la chaîne d'origine : payload signé si la caméra a lu un QR,
  // code nu si l'agent l'a tapé. On la transmet au serveur, qui en DÉDUIT le
  // mode d'admission (SCAN-01). Un simple drapeau « scanné » aurait été une
  // déclaration ; ici, seul un payload correctement signé prouve le scan.
  const finaliser = useCallback(async ({ code, heure, presents, offline, nom, qr, table = null }) => {
    if (offline) {
      const done = lire(kDone(id), {});
      done[code] = heure; ecrire(kDone(id), done);
      // La file d'attente garde le QR : au retour du réseau, le serveur peut
      // encore vérifier la signature. Sans lui, une soirée entière pointée
      // hors-ligne serait consignée comme « saisie » alors qu'elle a bien été
      // scannée.
      const q = lire(kQueue(id), []); q.push({ code, heure, presents, qr }); ecrire(kQueue(id), q);
      setASync(q.length);
      setResultat({
        couleur: "success.main", titre: t("scan.authorizedOffline"),
        detail: nom || code, presents, async: true, table,
      });
    } else {
      await fnsRef.current.fnConfirmer(code, heure, presents, qr);
      setResultat({
        couleur: "success.main", titre: t("scan.entryAuthorized"),
        detail: nom || code, presents, table,
      });
    }
    setCompteur((c) => c + 1);
    feedback(true);
    track("pointage_arrivee", { mode: offline ? "hors_ligne" : "en_ligne" }); // N2 : usage jour J
  }, [id, t]);

  const traiter = useCallback(async (qr) => {
    if (verrouRef.current || enAttenteRef.current) return;
    verrouRef.current = true;
    setTimeout(() => { verrouRef.current = false; }, 1200); // anti-rebond
    setSeq((s) => s + 1);

    const codeLu = codeDepuisQr(qr);
    const heure = new Date().toLocaleTimeString(langue || "fr", { hour: "2-digit", minute: "2-digit" });

    if (navigator.onLine) {
      try {
        const r = await fnsRef.current.fnVerifier(qr);
        // Le code tel que la BASE le connaît. L'agent a pu taper « A3F91C0D »
        // pour « a3f91c0d » : confirmer avec le texte tapé échouait à l'étape
        // suivante, après que l'écran a dit « autorisé ».
        //
        // Déclaré AVANT `nom`, qui s'en sert : dans l'autre ordre, un refus du
        // serveur (pas d'invité) lisait `code` avant sa déclaration, levait, et
        // le `catch` plus bas basculait en hors-ligne sans rien dire.
        const code = (r.invite && r.invite.code) || codeLu;
        const nom = r.invite ? `${r.invite.prenom} ${r.invite.nom}`.trim() : code;
        if (r.autorise) {
          const nb = r.accompagnants || 0;
          if (nb > 0) {
            // On demande à l'agent combien de personnes entrent réellement.
            enAttenteRef.current = true;
            setEnAttente({ code, heure, nom, table: r.table, max: nb + 1, offline: false, qr });
            feedback(true);
          } else {
            await finaliser({ code, heure, presents: 1, offline: false, nom, qr, table: r.table || null });
          }
        } else if (r.raison === "deja_scanne") {
          setResultat({ couleur: "warning.main", titre: t("scan.alreadyChecked"), detail: nom });
          feedback(false);
        } else {
          setResultat({ couleur: "error.main", titre: t("scan.refused"), detail: r.raison || t("scan.invalidQr") });
          feedback(false);
        }
        return;
      } catch {
        // bascule en mode hors-ligne si le reseau a coupe
      }
    }
    // --- Mode hors-ligne : verification par liste cachee + file d'attente ---
    const done = lire(kDone(id), {});
    // Même tolérance de casse qu'en ligne : le code est imprimé en capitales.
    const code = codeConnu(invMap, codeLu);
    const info = code !== null ? invMap.get(code) : null;
    if (!info) {
      setResultat({ couleur: "error.main", titre: t("scan.unknownOffline"), detail: codeLu });
      feedback(false);
      return;
    }
    if (done[code]) {
      setResultat({ couleur: "warning.main", titre: t("scan.alreadyCheckedOffline"), detail: info.nom || code });
      feedback(false);
      return;
    }
    if ((info.nb || 0) > 0) {
      enAttenteRef.current = true;
      setEnAttente({ code, heure, nom: info.nom, table: info.table || null, max: info.nb + 1, offline: true, qr });
      feedback(true);
    } else {
      await finaliser({ code, heure, presents: 1, offline: true, nom: info.nom, qr, table: info.table || null });
    }
  }, [id, invMap, finaliser, t, langue]);

  // L'agent choisit le nombre réel de personnes entrées sous ce QR.
  const choisirPresents = async (n) => {
    const e = enAttente;
    setEnAttente(null);
    enAttenteRef.current = false;
    if (!e) return;
    await finaliser({ code: e.code, heure: e.heure, presents: n, offline: e.offline, nom: e.nom, qr: e.qr, table: e.table || null });
  };

  // Demarre la camera
  useEffect(() => {
    if (!pret) return;
    let actif = true;
    // La caméra exige un contexte sécurisé (HTTPS), sauf sur localhost.
    const hote = window.location.hostname;
    const sesur = window.isSecureContext || hote === "localhost" || hote === "127.0.0.1";
    if (!sesur) {
      setResultat({ couleur: "error.main", titre: t("scan.httpsRequired"),
        detail: t("scan.httpsDetail") });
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
      try {
        // 1) caméra arrière de préférence
        await sc.start({ facingMode: "environment" }, cfg, (txt) => traiter(txt), () => {});
      } catch {
        // 2) repli : première caméra disponible (utile sur PC / webcam frontale)
        try {
          const cams = await Html5Qrcode.getCameras();
          if (!cams || !cams.length) throw new Error(t("scan.noCamera"));
          await sc.start(cams[cams.length - 1].id, cfg, (txt) => traiter(txt), () => {});
        } catch (e2) {
          setResultat({ couleur: "error.main", titre: t("scan.cameraUnavailable"),
            detail: String(e2.message || e2) });
        }
      }
    });
    return () => {
      actif = false;
      const sc = scannerRef.current;
      if (sc) sc.stop().then(() => sc.clear()).catch(() => {});
    };
  }, [pret, traiter]);

  const synchroniser = async () => {
    const q = lire(kQueue(id), []);
    const restants = [];
    for (const item of q) {
      try { await fnConfirmer(item.code, item.heure, item.presents || 1, item.qr); }
      catch { restants.push(item); }
    }
    ecrire(kQueue(id), restants);
    setASync(restants.length);
  };

  return { pret, invMap, enAttente, resultat, setResultat, enLigne, aSync, compteur, total, seq, manuel, setManuel, traiter, choisirPresents, synchroniser };
}
