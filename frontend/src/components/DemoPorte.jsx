// LA PORTE, JOUABLE — la pièce maîtresse de la page d'accueil.
//
// Pourquoi une démonstration et pas un paragraphe
// ------------------------------------------------
// Le différenciateur de Convivio est le contrôle d'accès : QR signé par
// événement, pointage hors-ligne, double-scan impossible. Écrit, c'est une
// ligne parmi six. Joué, c'est la seule chose de la page qu'un visiteur
// RACONTE à quelqu'un d'autre.
//
// Et surtout : c'est le moment que l'organisateur redoute. Un samedi soir, une
// file, le wifi de la salle qui lâche. Lui montrer que la file avance quand
// même vaut tous les arguments.
//
// Ce que cette démonstration ne fait PAS
// ---------------------------------------
// Elle n'appelle aucune API et n'invente aucun chiffre. Elle rejoue trois
// comportements réels du produit, dans l'ordre où un agent de porte les
// rencontre :
//
//   1. le scan nominal            — QR signé, identité ATTESTÉE ;
//   2. le même scan sans réseau   — le scanner a la liste, la file avance ;
//   3. le second scan du même QR  — refusé (contrainte d'unicité en base).
//
// Le troisième est le plus convaincant, parce que personne ne pense à le
// demander avant d'avoir vu quelqu'un passer deux fois avec la même capture
// d'écran.
import { useCallback, useEffect, useRef, useState } from "react";
import { Box, Button, Chip, Stack, Switch, Typography } from "@mui/material";
import { keyframes } from "@mui/system";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import ErrorOutlineIcon from "@mui/icons-material/ErrorOutline";
import WifiOffIcon from "@mui/icons-material/WifiOff";
import QrCodeScannerIcon from "@mui/icons-material/QrCodeScanner";

// Le cadre reprend « ardoise », la palette de la section qui l'accueille : un
// telephone marine sur un fond gris-bleu ferait deux gris qui se disputent.
const INK = "#0B0E12";
const VERT = "#15803D";
const AMBRE = "#B45309";

const balayage = keyframes`
  0%   { top: 8%;  opacity: 0; }
  10%  { opacity: 1; }
  90%  { opacity: 1; }
  100% { top: 88%; opacity: 0; }
`;
const apparition = keyframes`
  from { opacity: 0; transform: translateY(8px); }
  to   { opacity: 1; transform: none; }
`;

// AUCUN NOM DE PERSONNE, ici non plus. La démonstration affichait « Awa
// Ouédraogo » — les données d'essai du test de fumée. Sur la page publique
// d'un produit qui promet l'effacement des données personnelles, un nom qui
// ressemble à celui d'une vraie invitée est une contradiction, même en
// simulation. Le libellé est traduit : « Votre invité » dit ce que la porte
// montre, sans le prendre à quelqu'un.
const INVITE = { table: "12", accompagnants: 2 };

export default function DemoPorte({ t }) {
  const [horsLigne, setHorsLigne] = useState(false);
  const [etat, setEtat] = useState("attente");   // attente · scan · admis · refus
  const [dejaVenu, setDejaVenu] = useState(false);
  const [heure, setHeure] = useState("");
  const minuterie = useRef(null);

  useEffect(() => () => clearTimeout(minuterie.current), []);

  const scanner = useCallback(() => {
    if (etat === "scan") return;
    setEtat("scan");
    clearTimeout(minuterie.current);
    minuterie.current = setTimeout(() => {
      if (dejaVenu) {
        setEtat("refus");
      } else {
        const d = new Date();
        setHeure(`${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`);
        setDejaVenu(true);
        setEtat("admis");
      }
    }, 1100);
  }, [etat, dejaVenu]);

  const reinitialiser = () => {
    clearTimeout(minuterie.current);
    setDejaVenu(false); setEtat("attente"); setHeure("");
  };

  return (
    <Box sx={{
      maxWidth: 380, mx: "auto", borderRadius: 5, p: 1.2,
      bgcolor: INK, boxShadow: "0 30px 60px -20px rgba(15,23,42,.45)",
    }}>
      {/* L'écran du scanner */}
      <Box sx={{
        position: "relative", borderRadius: 4, overflow: "hidden",
        bgcolor: "#0B1220", aspectRatio: "3 / 4",
        display: "grid", placeItems: "center",
      }}>
        {/* La mire */}
        <Box sx={{
          width: "62%", aspectRatio: "1", borderRadius: 2,
          border: "2px solid rgba(255,255,255,.25)", position: "relative",
          display: "grid", placeItems: "center",
        }}>
          <QrCodeScannerIcon sx={{ fontSize: 72, color: "rgba(255,255,255,.18)" }} />
          {["tl", "tr", "bl", "br"].map((coin) => (
            <Box key={coin} sx={{
              position: "absolute", width: 22, height: 22,
              borderColor: etat === "admis" ? VERT : etat === "refus" ? "#DC2626" : "#60A5FA",
              borderStyle: "solid", borderWidth: 0, transition: "border-color .3s",
              ...(coin[0] === "t" ? { top: -2, borderTopWidth: 3 } : { bottom: -2, borderBottomWidth: 3 }),
              ...(coin[1] === "l" ? { left: -2, borderLeftWidth: 3 } : { right: -2, borderRightWidth: 3 }),
            }} />
          ))}
        </Box>

        {/* Le balayage — seulement pendant le scan, et jamais si l'on a
            demandé moins d'animations. */}
        {etat === "scan" && (
          <Box sx={{
            position: "absolute", left: "12%", right: "12%", height: 2,
            background: "linear-gradient(90deg,transparent,#60A5FA,transparent)",
            boxShadow: "0 0 12px #60A5FA",
            animation: `${balayage} 1.1s ease-in-out`,
            "@media (prefers-reduced-motion: reduce)": { animation: "none", top: "48%" },
          }} />
        )}

        {/* Le verdict */}
        {(etat === "admis" || etat === "refus") && (
          <Box sx={{
            position: "absolute", left: 12, right: 12, bottom: 12, p: 1.6,
            borderRadius: 3, bgcolor: "rgba(255,255,255,.97)",
            animation: `${apparition} .28s ease-out`,
            "@media (prefers-reduced-motion: reduce)": { animation: "none" },
          }}>
            {etat === "admis" ? (
              <>
                <Stack direction="row" spacing={1} alignItems="center">
                  <CheckCircleIcon sx={{ color: VERT }} />
                  <Typography fontWeight={800}>{t("home.demo.invite")}</Typography>
                </Stack>
                <Typography variant="body2" color="text.secondary" sx={{ mt: .3 }}>
                  {t("home.demo.table", { n: INVITE.table })} · {t("home.demo.acc", { n: INVITE.accompagnants })}
                </Typography>
                <Stack direction="row" spacing={.7} sx={{ mt: 1 }} flexWrap="wrap" useFlexGap>
                  <Chip size="small" label={t("home.demo.atteste")}
                        sx={{ bgcolor: "#DCFCE7", color: VERT, fontWeight: 700 }} />
                  {horsLigne && (
                    <Chip size="small" icon={<WifiOffIcon sx={{ fontSize: 16 }} />}
                          label={t("home.demo.offlineOk")}
                          sx={{ bgcolor: "#FEF3C7", color: AMBRE, fontWeight: 700 }} />
                  )}
                </Stack>
              </>
            ) : (
              <>
                <Stack direction="row" spacing={1} alignItems="center">
                  <ErrorOutlineIcon sx={{ color: "#DC2626" }} />
                  <Typography fontWeight={800}>{t("home.demo.dejaTitre")}</Typography>
                </Stack>
                <Typography variant="body2" color="text.secondary" sx={{ mt: .3 }}>
                  {t("home.demo.dejaDesc", { heure })}
                </Typography>
              </>
            )}
          </Box>
        )}
      </Box>

      {/* Les commandes */}
      <Stack spacing={1} sx={{ p: 1.6, pt: 1.8 }}>
        <Button fullWidth variant="contained" onClick={scanner}
                disabled={etat === "scan"}
                sx={{ bgcolor: "#fff", color: INK, fontWeight: 800,
                      "&:hover": { bgcolor: "#E2E8F0" } }}>
          {etat === "scan" ? t("home.demo.scanning")
            : dejaVenu ? t("home.demo.scanAgain") : t("home.demo.scan")}
        </Button>

        <Stack direction="row" alignItems="center" justifyContent="space-between">
          <Stack direction="row" spacing={.8} alignItems="center">
            <WifiOffIcon sx={{ fontSize: 18, color: horsLigne ? "#FBBF24" : "rgba(255,255,255,.4)" }} />
            <Typography variant="body2" sx={{ color: "rgba(255,255,255,.8)" }}>
              {t("home.demo.cutNetwork")}
            </Typography>
          </Stack>
          <Switch checked={horsLigne} onChange={(e) => setHorsLigne(e.target.checked)} size="small" />
        </Stack>

        {dejaVenu && (
          <Button size="small" onClick={reinitialiser}
                  sx={{ color: "rgba(255,255,255,.6)", alignSelf: "center" }}>
            {t("home.demo.reset")}
          </Button>
        )}
      </Stack>
    </Box>
  );
}
