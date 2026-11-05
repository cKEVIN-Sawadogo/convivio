// LA ZONE D'ÉCRITURE POSÉE SUR LA CARTE — ADR-005, P1·a.
//
// Un <textarea> à la place exacte de la boîte du texte, dans son style
// (`styleEcriture`, comparé au moteur par `tests/ecriture.test.mjs`). Le
// moteur ne dessine plus ce texte pendant qu'on l'écrit
// (`masquerPourEcriture`) ; il le reprend dès qu'on sort.
//
// POURQUOI UN FRÈRE DES BOÎTES, PAS UN ENFANT. La boîte écoute le pointeur
// (glisser) et le clavier (flèches = déplacer de 1 mm). Logée dedans, la zone
// lui enverrait chaque flèche et chaque clic : le bloc partirait en glissade
// pendant qu'on place le curseur entre deux lettres.
//
// LES TROIS SORTIES, et chacune fait exactement UN pas d'annulation :
//   · quitter la zone (clic ailleurs, Tab) → la frappe est gardée ;
//   · Ctrl/Cmd+Entrée → gardée, le clavier revient à la boîte ;
//   · Échap → la frappe est abandonnée, « Rétablir » la rend.
import { useEffect, useId, useRef } from "react";
import { Box } from "@mui/material";
import { useT } from "../i18n";
import { styleDe } from "./geometrie";
import { toucheEcriture } from "./ecriture";

export default function EcritureSurCarte({
  objet, format, style, inconnus = false, zoneRef, onSaisie, onValider, onAbandonner, maxLength,
}) {
  const { t } = useT();
  const aide = useId();
  const propre = useRef(null);
  const ref = zoneRef || propre;

  // On tape AUSSITÔT, curseur à la fin : on vient de double-cliquer pour
  // écrire, pas pour chercher où cliquer une seconde fois.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, [ref]);

  // L'aide sous la boîte — au-dessus quand la boîte touche le bas de la
  // carte, où la surface (overflow: hidden) la couperait.
  const enBas = (objet.y + objet.hauteur) / format.hauteur > 0.85;
  // `decalage` aligne nos lignes de base sur celles de fabric (`decalageBase`).
  const { decalage = 0, finDeLigne = 0, ...css } = style;

  return (
    <Box sx={{ position: "absolute", ...styleDe(objet, format), zIndex: 2 }}
         // Le pointeur dans la zone appartient au texte : la surface ne doit
         // ni désélectionner, ni commencer un glisser.
         onPointerDown={(e) => e.stopPropagation()}>
      <Box
        component="textarea"
        ref={ref}
        aria-label={t("studio.ecriture.aria")}
        aria-describedby={aide}
        aria-invalid={inconnus || undefined}
        value={objet.contenu}
        maxLength={maxLength}
        spellCheck
        onChange={(e) => onSaisie(e.target.value)}
        onBlur={() => onValider(false)}
        // Les autres touches remontent, et c'est voulu : Ctrl+Z y défait la
        // frappe en cours (`useEditionCarte`). Suppr, Ctrl+D, Ctrl+] n'y
        // touchent pas le bloc — les raccourcis du studio ignorent ce qui
        // vient d'un champ —, et les flèches n'atteignent pas la boîte, dont
        // la zone n'est pas un enfant.
        onKeyDown={(e) => {
          const action = toucheEcriture(e.nativeEvent);
          if (!action) return;
          e.preventDefault();
          if (action === "abandonner") onAbandonner(); else onValider(true);
        }}
        // Les valeurs typographiques passent en `style` : elles changent à
        // chaque zoom et chaque réglage, et ce sont celles du moteur.
        style={{
          ...css,
          transform: decalage ? `translateY(${decalage}px)` : undefined,
          // L'interlettrage traînant, absorbé du côté où la ligne finit.
          ...(finDeLigne ? { width: `calc(100% + ${finDeLigne}px)`,
                             ...(css.direction === "rtl" ? { marginLeft: `${-finDeLigne}px` } : {}) } : {}),
        }}
        sx={{
          display: "block", width: "100%", height: "100%", m: 0, p: 0, border: 0,
          boxSizing: "border-box", resize: "none", overflowY: "auto",
          whiteSpace: "pre-wrap", overflowWrap: "break-word",
          outline: "1.5px dashed", outlineColor: inconnus ? "error.main" : "primary.main",
          outlineOffset: "2px", caretColor: "currentColor",
        }}
      />
      <Box id={aide} aria-hidden sx={{
        position: "absolute", left: 0, whiteSpace: "nowrap", pointerEvents: "none",
        ...(enBas ? { bottom: "100%", mb: "6px" } : { top: "100%", mt: "6px" }),
        px: 0.75, py: 0.25, borderRadius: 0.75, fontSize: 11, lineHeight: 1.4,
        bgcolor: "grey.900", color: "common.white", opacity: 0.85,
      }}>
        {t("studio.ecriture.aide")}
      </Box>
    </Box>
  );
}
