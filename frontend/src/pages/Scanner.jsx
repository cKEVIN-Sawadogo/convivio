import { useEffect, useRef, useState, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  Box, AppBar, Toolbar, Typography, Button, Paper, Chip, Stack, Alert,
  TextField, LinearProgress,
} from "@mui/material";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import SyncIcon from "@mui/icons-material/Sync";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import CancelIcon from "@mui/icons-material/Cancel";
import ReportProblemIcon from "@mui/icons-material/ReportProblem";
import { motion, AnimatePresence } from "framer-motion";
import { api, verifierQr, confirmerArrivee } from "../api/client";

// Wrapper « organisateur » : scanner accessible depuis le compte connecté.
export default function Scanner() {
  const { id } = useParams();
  const nav = useNavigate();
  return (
    <ScanneurUI
      id={id}
      onRetour={() => nav(`/evenements/${id}`)}
      fnCodes={() => api.listerInvites(id)}
      fnVerifier={(qr) => verifierQr(id, qr)}
      fnConfirmer={(code, heure) => confirmerArrivee(id, code, heure)}
    />
  );
}

function IconeResultat({ couleur }) {
  const props = { sx: { fontSize: 64, color: "#fff" } };
  if (couleur === "success.main") return <CheckCircleIcon {...props} />;
  if (couleur === "warning.main") return <ReportProblemIcon {...props} />;
  return <CancelIcon {...props} />;
}

// Cle localStorage par evenement
const kQueue = (id) => `scanner_queue_${id}`;
const kDone = (id) => `scanner_done_${id}`;

function lire(cle, def) {
  try { return JSON.parse(localStorage.getItem(cle)) || def; } catch { return def; }
}
function ecrire(cle, val) { localStorage.setItem(cle, JSON.stringify(val)); }

function codeDepuisQr(qr) {
  try {
    const p = JSON.parse(qr);
    if (p && p.d && p.d.c) return p.d.c;
  } catch { /* QR non JSON */ }
  return (qr || "").trim();
}

// Retour sensoriel : un bip (WebAudio) + vibration, pour pointer sans regarder l'écran.
let _audio = null;
function feedback(ok) {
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
export function ScanneurUI({ id, onRetour, fnCodes, fnVerifier, fnConfirmer }) {
  const [pret, setPret] = useState(false);
  const [codesValides, setCodesValides] = useState(new Set());
  const [resultat, setResultat] = useState(null); // {ok, couleur, titre, detail}
  const [enLigne, setEnLigne] = useState(navigator.onLine);
  const [aSync, setASync] = useState(lire(kQueue(id), []).length);
  const [compteur, setCompteur] = useState(0);
  const [total, setTotal] = useState(0);
  const [seq, setSeq] = useState(0); // re-declenche l'animation a chaque scan
  const [manuel, setManuel] = useState("");
  const scannerRef = useRef(null);
  const verrouRef = useRef(false);
  // Réf stable vers les fonctions d'accès (évite de relancer la caméra à chaque rendu).
  const fnsRef = useRef({});
  fnsRef.current = { fnCodes, fnVerifier, fnConfirmer };

  // Charge la liste des codes pour le mode hors-ligne
  useEffect(() => {
    fnsRef.current.fnCodes()
      .then((invs) => {
        setCodesValides(new Set(invs.map((i) => i.code)));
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

  const traiter = useCallback(async (qr) => {
    if (verrouRef.current) return;
    verrouRef.current = true;
    setTimeout(() => { verrouRef.current = false; }, 1500); // anti-rebond
    setSeq((s) => s + 1);

    const code = codeDepuisQr(qr);
    const heure = new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });

    if (navigator.onLine) {
      try {
        const r = await fnsRef.current.fnVerifier(qr);
        if (r.autorise) {
          await fnsRef.current.fnConfirmer(code, heure);
          const nom = r.invite ? `${r.invite.prenom} ${r.invite.nom}`.trim() : code;
          setResultat({
            couleur: "success.main", titre: "Entrée autorisée", detail: nom,
            table: r.table, accompagnants: r.accompagnants,
          });
          setCompteur((c) => c + 1);
          feedback(true);
        } else if (r.raison === "deja_scanne") {
          setResultat({ couleur: "warning.main", titre: "Déjà pointé", detail: code });
          feedback(false);
        } else {
          setResultat({ couleur: "error.main", titre: "Refusé", detail: r.raison || "QR invalide" });
          feedback(false);
        }
        return;
      } catch {
        // bascule en mode hors-ligne si le reseau a coupe
      }
    }
    // --- Mode hors-ligne : verification par liste cachee + file d'attente ---
    const done = lire(kDone(id), {});
    if (!codesValides.has(code)) {
      setResultat({ couleur: "error.main", titre: "Inconnu (hors-ligne)", detail: code });
      feedback(false);
      return;
    }
    if (done[code]) {
      setResultat({ couleur: "warning.main", titre: "Déjà pointé (hors-ligne)", detail: code });
      feedback(false);
      return;
    }
    done[code] = heure; ecrire(kDone(id), done);
    const q = lire(kQueue(id), []); q.push({ code, heure }); ecrire(kQueue(id), q);
    setASync(q.length);
    setResultat({ couleur: "success.main", titre: "Autorisé (hors-ligne)", detail: `${code} — à synchroniser` });
    setCompteur((c) => c + 1);
    feedback(true);
  }, [id, codesValides]);

  // Demarre la camera
  useEffect(() => {
    if (!pret) return;
    let actif = true;
    // La caméra exige un contexte sécurisé (HTTPS), sauf sur localhost.
    const hote = window.location.hostname;
    const sesur = window.isSecureContext || hote === "localhost" || hote === "127.0.0.1";
    if (!sesur) {
      setResultat({ couleur: "error.main", titre: "HTTPS requis",
        detail: "La caméra nécessite une connexion sécurisée (https) lorsqu'on n'est pas sur localhost." });
      return;
    }
    import("html5-qrcode").then(async ({ Html5Qrcode }) => {
      if (!actif) return;
      const sc = new Html5Qrcode("lecteur-qr");
      scannerRef.current = sc;
      const cfg = { fps: 10, qrbox: 250 };
      try {
        // 1) caméra arrière de préférence
        await sc.start({ facingMode: "environment" }, cfg, (txt) => traiter(txt), () => {});
      } catch {
        // 2) repli : première caméra disponible (utile sur PC / webcam frontale)
        try {
          const cams = await Html5Qrcode.getCameras();
          if (!cams || !cams.length) throw new Error("Aucune caméra détectée");
          await sc.start(cams[cams.length - 1].id, cfg, (txt) => traiter(txt), () => {});
        } catch (e2) {
          setResultat({ couleur: "error.main", titre: "Caméra indisponible",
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
      try { await fnConfirmer(item.code, item.heure); }
      catch { restants.push(item); }
    }
    ecrire(kQueue(id), restants);
    setASync(restants.length);
  };

  return (
    <Box sx={{ minHeight: "100vh", bgcolor: "#111" }}>
      <AppBar position="static">
        <Toolbar>
          <Button color="inherit" startIcon={<ArrowBackIcon />} onClick={onRetour}>
            Retour
          </Button>
          <Typography sx={{ flexGrow: 1, ml: 1, fontWeight: 700 }}>Scanner — pointage</Typography>
          <Chip size="small" label={enLigne ? "En ligne" : "Hors-ligne"}
            color={enLigne ? "success" : "warning"} />
        </Toolbar>
      </AppBar>

      <Box sx={{ p: 2, maxWidth: 480, mx: "auto" }}>
        <Box id="lecteur-qr" sx={{ width: "100%", borderRadius: 2, overflow: "hidden", bgcolor: "#000" }} />

        <AnimatePresence mode="wait">
          {resultat && (
            <motion.div
              key={seq}
              initial={{ opacity: 0, scale: 0.8, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ type: "spring", stiffness: 320, damping: 22 }}
            >
              <Paper sx={{ mt: 2, p: 3, textAlign: "center", bgcolor: resultat.couleur, color: "#fff" }}>
                <motion.div
                  initial={{ scale: 0, rotate: -20 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ type: "spring", stiffness: 400, damping: 14, delay: 0.05 }}
                >
                  <IconeResultat couleur={resultat.couleur} />
                </motion.div>
                <Typography variant="h6" fontWeight={800} mt={1}>{resultat.titre}</Typography>
                <Typography>{resultat.detail}</Typography>
                {resultat.table && (
                  <Chip label={`Table : ${resultat.table}`}
                    sx={{ mt: 1.2, bgcolor: "rgba(255,255,255,0.25)", color: "#fff", fontWeight: 700 }} />
                )}
                {resultat.accompagnants > 0 && (
                  <Typography variant="body2" sx={{ mt: 0.5, opacity: 0.9 }}>
                    +{resultat.accompagnants} accompagnant(s)
                  </Typography>
                )}
              </Paper>
            </motion.div>
          )}
        </AnimatePresence>

        <Box mt={2}>
          <Stack direction="row" justifyContent="space-between" alignItems="center">
            <Typography variant="body2" sx={{ color: "#fff" }}>
              Arrivées : <b>{compteur}</b>{total ? ` / ${total}` : ""}
            </Typography>
            {aSync > 0 && (
              <Button variant="contained" color="warning" startIcon={<SyncIcon />} size="small"
                onClick={synchroniser} disabled={!enLigne}>
                Synchroniser ({aSync})
              </Button>
            )}
          </Stack>
          {total > 0 && (
            <LinearProgress variant="determinate"
              value={Math.min(100, Math.round((compteur / total) * 100))}
              sx={{ mt: 1, height: 8, borderRadius: 4 }} color="success" />
          )}
        </Box>

        {/* Saisie manuelle : repli si le QR est illisible */}
        <Stack direction="row" spacing={1} mt={2}>
          <TextField size="small" fullWidth placeholder="Code d'invitation (saisie manuelle)"
            value={manuel} onChange={(e) => setManuel(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && manuel.trim()) { traiter(manuel.trim()); setManuel(""); } }}
            sx={{ bgcolor: "#1c1c1c", borderRadius: 1, input: { color: "#fff" },
              "& .MuiOutlinedInput-notchedOutline": { borderColor: "#444" } }} />
          <Button variant="outlined" sx={{ color: "#fff", borderColor: "#555" }}
            disabled={!manuel.trim()}
            onClick={() => { traiter(manuel.trim()); setManuel(""); }}>
            Valider
          </Button>
        </Stack>

        {!enLigne && (
          <Alert severity="info" sx={{ mt: 2 }}>
            Mode hors-ligne : les entrées sont validées localement à partir de la liste
            téléchargée, puis enregistrées dès le retour du réseau.
          </Alert>
        )}
      </Box>
    </Box>
  );
}
