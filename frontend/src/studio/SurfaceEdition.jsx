// LA SURFACE D'ÉDITION — l'aperçu du serveur, et des boîtes qu'on attrape.
//
// ⚠ CORRIGÉ PAR L'ADR-005 (2026-10-29). Le paragraphe qui suit tenait deux
// arguments pour faux : à police et version identiques, fabric mesure le
// texte comme le serveur (ADR-004 §2.2). Le studio plein écran dessine donc
// la carte dans le navigateur, avec le MÊME moteur, et passe ce rendu en
// `fond`. Cette surface reste la même pour les deux éditeurs : elle ne
// dessine pas la carte, elle porte les prises.
//
// L'IDÉE, ET POURQUOI CE N'ÉTAIT PAS UN CANEVAS
// ----------------------------------------------
// L'ADR-004 §12 4.c annonçait `fabric.js` dans le navigateur. On ne le fait
// pas, et le renversement est consigné en §12.5. En deux phrases : un second
// moteur de rendu dans le navigateur ne charge pas les polices comme le
// service Node, ne mesure pas le texte pareil, n'applique pas `_font_ajuste` —
// on obtiendrait une carte à l'écran et une autre à l'impression, le divorce
// que tout l'ADR-004 a été écrit pour empêcher.
//
// Ici, le fond EST le rendu du serveur. Ce qu'on voit est ce que l'imprimeur
// recevra, pas une imitation. Par-dessus, des boîtes transparentes portent la
// géométrie du document. On déplace une boîte, les millimètres changent, et le
// serveur re-rend la vérité au relâchement.
//
// LA TOUCHE (EXCELLENCE.md §2, registre B)
// -----------------------------------------
// Les boîtes sont INVISIBLES tant qu'on ne les touche pas. Tous les éditeurs
// du marché affichent leurs poignées en permanence : on y compose un filaire,
// pas une carte. Ici la carte reste une carte, et les prises se révèlent sous
// le doigt. C'est l'originalité et la sobriété dans le même geste — et ça
// sert, parce que juger une composition suppose de la voir sans son échafaudage.
//
// CE QUI N'EST PAS NÉGOCIABLE (EXCELLENCE.md §1, registre A)
// -----------------------------------------------------------
// La zone du bloc d'accès vient du SERVEUR (`etat.zone_interdite`), jamais
// d'un calcul refait ici : `rect_acces` empile le code sous le QR, la marge de
// silence et le cartouche, et l'empreinte réelle vaut un tiers de plus que la
// taille déclarée. Une copie dériverait en dessinant l'obstacle PLUS PETIT
// qu'il n'est, et fabriquerait des refus à la porte un samedi soir.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Box } from "@mui/material";
import { useT } from "../i18n";
import {
  POIGNEES, TOLERANCE_ACCROCHE_MM, styleDe, pixelsEnMm, lignes,
  deplacer, redimensionner, chevauche, arrondi, propre,
} from "./geometrie";

// Cible tactile de 44 px (EXCELLENCE.md §2). La poignée se VOIT petite — une
// pastille de 10 px, discrète sur une carte — mais s'ATTRAPE grande, grâce à
// une zone étendue en `::before`. Sans ça, redimensionner au doigt sur un
// téléphone est un exercice d'adresse, pas une fonctionnalité.
const CIBLE_PX = 44;
const PASTILLE_PX = 10;

const CURSEURS = {
  no: "nwse-resize", se: "nwse-resize",
  ne: "nesw-resize", so: "nesw-resize",
  n: "ns-resize", s: "ns-resize",
  e: "ew-resize", o: "ew-resize",
};

const POSITIONS = {
  no: { top: 0, left: 0 }, n: { top: 0, left: "50%" }, ne: { top: 0, left: "100%" },
  e: { top: "50%", left: "100%" }, se: { top: "100%", left: "100%" },
  s: { top: "100%", left: "50%" }, so: { top: "100%", left: 0 },
  o: { top: "50%", left: 0 },
};

export default function SurfaceEdition({
  document: doc, face, apercu, zoneInterdite, selection, onSelection,
  onChangement, onGesteFini, lecture = false, fond = null, dessus = null,
  onDoubleClic = null, couvreZone = null, ecriture = null,
}) {
  const { t } = useT();
  const surfaceRef = useRef(null);
  const [geste, setGeste] = useState(null);       // { index, poignee, depart, objet }
  const [reperes, setReperes] = useState({ x: null, y: null });

  const format = doc?.format;
  const objets = doc?.faces?.[face]?.objets || [];
  const zone = zoneInterdite && zoneInterdite.face === face ? zoneInterdite : null;

  const cibles = useMemo(
    () => (format ? lignes(objets, format, selection) : null),
    [objets, format, selection]);

  // --- Le geste, en Pointer Events -----------------------------------------
  //
  // UN SEUL CHEMIN pour la souris, le doigt et le stylet. Avec `mouse*` +
  // `touch*` il faudrait deux implémentations qui divergent, et c'est
  // systématiquement celle du doigt qui pourrit — alors que la moitié des
  // organisateurs composeront sur téléphone (ADR-004 §12 : « en commençant par
  // le mobile »).
  //
  // `setPointerCapture` est ce qui rend le glisser fiable : sans lui, sortir
  // du bloc pendant le mouvement fait perdre les événements, et l'objet reste
  // collé au curseur après le relâchement.
  const commencer = useCallback((e, index, poignee = null) => {
    if (lecture) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    onSelection(index);
    setGeste({
      index, poignee, pointerId: e.pointerId,
      depart: { x: e.clientX, y: e.clientY },
      objet: objets[index],
    });
  }, [lecture, objets, onSelection]);

  const bouger = useCallback((e) => {
    if (!geste || e.pointerId !== geste.pointerId) return;
    const rect = surfaceRef.current?.getBoundingClientRect();
    const { dx, dy } = pixelsEnMm(
      e.clientX - geste.depart.x, e.clientY - geste.depart.y, rect, format);
    // Alt tenue : la main redevient libre. Il faut toujours pouvoir désobéir
    // à une aide — sinon le dernier dixième de millimètre est inatteignable.
    const accroche = !e.altKey;
    const r = geste.poignee
      ? redimensionner(geste.objet, geste.poignee, dx, dy, format, cibles, accroche)
      : deplacer(geste.objet, dx, dy, format, cibles, accroche);
    setReperes(r.reperes || { x: null, y: null });
    onChangement(geste.index, r.objet, { transitoire: true });
  }, [geste, format, cibles, onChangement]);

  const finir = useCallback((e) => {
    if (!geste || (e && e.pointerId !== geste.pointerId)) return;
    setGeste(null);
    setReperes({ x: null, y: null });
    onGesteFini();
  }, [geste, onGesteFini]);

  // --- Le clavier ----------------------------------------------------------
  //
  // EXCELLENCE.md §2 exige la navigation clavier, et ici elle n'est pas une
  // case à cocher : c'est le SEUL moyen d'atteindre le dixième de millimètre.
  // Un glisser au doigt vaut, au mieux, un tiers de millimètre sur un
  // téléphone. Les flèches déplacent d'un millimètre, Maj+flèches d'un
  // dixième — le grossier sous la main, le fin sous le doigt.
  const auClavier = useCallback((e, index) => {
    if (lecture) return;
    const pas = e.shiftKey ? 0.1 : 1;
    const d = { ArrowLeft: [-pas, 0], ArrowRight: [pas, 0],
                ArrowUp: [0, -pas], ArrowDown: [0, pas] }[e.key];
    if (!d) {
      if (e.key === "Escape") { onSelection(null); e.currentTarget.blur(); }
      // Entrée sur une boîte = le double-clic du clavier : on écrit dedans.
      // Sans ça, écrire sur la carte serait réservé à la souris.
      else if (e.key === "Enter" && onDoubleClic) { e.preventDefault(); onDoubleClic(index); }
      return;
    }
    e.preventDefault();
    const o = objets[index];
    onChangement(index, {
      ...o,
      x: propre(arrondi(o.x + d[0])),
      y: propre(arrondi(o.y + d[1])),
    }, { transitoire: true });
    // Une rafale de flèches ne doit pas déclencher une rafale de rendus : le
    // parent temporise. On signale simplement que le geste est terminé.
    onGesteFini();
  }, [lecture, objets, onChangement, onGesteFini, onSelection, onDoubleClic]);

  useEffect(() => {
    if (!geste) return;
    const stop = () => finir();
    window.addEventListener("pointercancel", stop);
    // Sécurité : si le pointeur meurt hors de la fenêtre (onglet masqué,
    // appel entrant sur le téléphone), le bloc ne doit pas rester accroché.
    window.addEventListener("blur", stop);
    return () => {
      window.removeEventListener("pointercancel", stop);
      window.removeEventListener("blur", stop);
    };
  }, [geste, finir]);

  if (!format) return null;

  const enCours = geste !== null;

  return (
    <Box
      ref={surfaceRef}
      // LE SENS D'ÉCRITURE NE S'APPLIQUE PAS À LA CARTE.
      // L'interface passe en RTL pour l'arabe, et c'est juste. Mais une carte
      // est un objet physique : sa géométrie ne se reflète pas parce que la
      // langue se lit à l'envers. Sans ce `dir="ltr"`, `left: 12%` deviendrait
      // une distance depuis la DROITE et toute la composition serait
      // retournée — en arabe uniquement, donc invisible à la relecture.
      dir="ltr"
      onPointerMove={bouger}
      onPointerUp={finir}
      onPointerDown={() => !enCours && onSelection(null)}
      sx={{
        position: "relative", width: "100%", userSelect: "none",
        touchAction: "none",   // sinon le navigateur défile au lieu de glisser
        lineHeight: 0, borderRadius: 1, overflow: "hidden",
        boxShadow: 2, bgcolor: "grey.100",
        aspectRatio: `${format.largeur} / ${format.hauteur}`,
      }}
    >
      {/* L'APERÇU DU SERVEUR — le fond, et la vérité.
          `pointer-events: none` : l'image ne doit jamais intercepter un geste
          destiné à une boîte, et le glisser natif d'image la ferait décoller
          du cadre au premier appui long. */}
      {/* Le studio plein écran (ADR-005) passe son propre `fond` : la carte
          dessinée dans le navigateur. Même règle que pour l'image : elle ne
          doit intercepter aucun geste — l'appelant lui donne
          `pointer-events: none`. */}
      {fond}
      {!fond && apercu && (
        <Box component="img" src={apercu} alt=""
             draggable={false}
             sx={{ position: "absolute", inset: 0, width: "100%", height: "100%",
                   pointerEvents: "none", opacity: enCours ? 0.55 : 1,
                   transition: "opacity .12s linear" }} />
      )}

      {/* LA ZONE DU QR — dessinée, et seulement quand on édite.
          On ne demande pas à quelqu'un d'éviter un obstacle qu'on lui cache ;
          mais l'afficher en permanence salirait la carte qu'il est en train
          de juger. Elle apparaît donc pendant le geste et à la sélection. */}
      {zone && (
        <Box aria-hidden sx={{
          position: "absolute", ...styleDe(zone, format),
          pointerEvents: "none",
          opacity: enCours || selection !== null ? 1 : 0,
          transition: "opacity .2s ease",
          border: "1px dashed", borderColor: "error.main",
          bgcolor: "rgba(211,47,47,.08)",
        }} />
      )}

      {/* Ce qui se pose SUR la carte sans en être un objet éditable : le
          calque cadenassé du bloc d'accès, dans le studio plein écran. */}
      {dessus}

      {/* Les repères d'accrochage. Un accrochage qu'on ne voit pas ressemble à
          un bug : le bloc « colle » et on ne sait pas à quoi. */}
      {reperes.x !== null && (
        <Box aria-hidden sx={{
          position: "absolute", top: 0, bottom: 0, pointerEvents: "none",
          left: `${(reperes.x / format.largeur) * 100}%`,
          borderLeft: "1px solid", borderColor: "info.main",
        }} />
      )}
      {reperes.y !== null && (
        <Box aria-hidden sx={{
          position: "absolute", left: 0, right: 0, pointerEvents: "none",
          top: `${(reperes.y / format.hauteur) * 100}%`,
          borderTop: "1px solid", borderColor: "info.main",
        }} />
      )}

      {objets.map((o, i) => {
        const actif = i === selection;
        // `couvreZone` juge l'ENCRE comme le serveur (`couvre.js`) ; sans
        // lui, on retombe sur les boîtes — prudent, mais il voit rouge sur
        // tout cadre qui fait le tour de la carte.
        const interdit = zone && (couvreZone ? couvreZone(o) : chevauche(o, zone));
        return (
          <Box
            key={i}
            role="button"
            data-objet={i}
            tabIndex={lecture ? -1 : 0}
            aria-label={t("studio.objet.aria", {
              n: i + 1, type: t(`studio.type.${o.t}`),
              x: o.x.toFixed(1), y: o.y.toFixed(1),
            })}
            aria-pressed={actif}
            onPointerDown={(e) => commencer(e, i)}
            onKeyDown={(e) => auClavier(e, i)}
            onDoubleClick={onDoubleClic && !lecture ? () => onDoubleClic(i) : undefined}
            onFocus={() => onSelection(i)}
            sx={{
              position: "absolute", ...styleDe(o, format),
              cursor: lecture ? "default" : "move",
              // LA TOUCHE : rien ne se voit tant qu'on ne touche pas. La carte
              // reste une carte ; les prises se révèlent sous le doigt.
              outline: "none",
              border: "1px solid",
              borderColor: interdit ? "error.main"
                : actif ? "primary.main" : "transparent",
              bgcolor: actif ? "rgba(25,118,210,.10)" : "transparent",
              transition: "border-color .15s, background-color .15s",
              "&:hover": { borderColor: interdit ? "error.main" : "primary.light" },
              // Le focus clavier doit se voir AU MOINS aussi bien que le
              // survol : quelqu'un qui tabule n'a pas de curseur pour se
              // repérer.
              "&:focus-visible": {
                borderColor: "primary.main",
                boxShadow: "0 0 0 2px rgba(25,118,210,.45)",
              },
            }}
          >
            {actif && !lecture && POIGNEES.map((p) => (
              <Box
                key={p}
                role="button"
                tabIndex={-1}
                aria-label={t(`studio.poignee.${p}`)}
                onPointerDown={(e) => commencer(e, i, p)}
                sx={{
                  position: "absolute", ...POSITIONS[p],
                  transform: "translate(-50%, -50%)",
                  width: PASTILLE_PX, height: PASTILLE_PX,
                  bgcolor: "background.paper",
                  border: "2px solid", borderColor: "primary.main",
                  borderRadius: "50%", cursor: CURSEURS[p],
                  // La cible tactile de 44 px, invisible, centrée sur la
                  // pastille. On voit petit, on attrape grand.
                  "&::before": {
                    content: '""', position: "absolute",
                    top: "50%", left: "50%",
                    transform: "translate(-50%, -50%)",
                    width: CIBLE_PX, height: CIBLE_PX,
                  },
                }}
              />
            ))}
          </Box>
        );
      })}

      {/* La zone d'écriture (studio, P1·a) : APRÈS les boîtes, donc dessus,
          et hors d'elles — voir `EcritureSurCarte`. */}
      {ecriture}

      {/* La tolérance d'accrochage dépend de la taille affichée : on la
          rappelle au lecteur du code, elle n'a pas d'existence à l'écran. */}
      <Box sx={{ display: "none" }} data-tolerance-mm={TOLERANCE_ACCROCHE_MM} />
    </Box>
  );
}
