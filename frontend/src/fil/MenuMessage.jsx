// LE MENU D'UN MESSAGE (ADR-013, 2026-11-24) — un appui long sur une
// publication du fil ou un message de salon, comme dans les messageries.
//
// Décidé avec Christian : en haut, six réactions (👍 ❤️ 😂 😮 😢 🙏, sans « + »
// — six choix suffisent à une fête, et on évite des réactions déplacées) ;
// dessous, Répondre, Copier, Signaler, Supprimer. Les couleurs sont celles
// de l'AMBIANCE de la fête (variables --fond, --texte, --or posées par
// invite/ambiance.js) : sombre sur une ambiance sombre, clair sur une claire.
//
// Accessibilité : l'appui long n'existe ni au clavier ni pour un lecteur
// d'écran ; chaque message garde donc un bouton « ⋯ » qui ouvre le MÊME menu.
// Ouvert, le menu est seul atteignable (ui/modale.js), Échap le ferme, le
// focus revient au bouton d'origine. Le mouvement suit `prefers-reduced-motion`.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useT } from "../i18n";
import { Icone } from "../ui";
import { useModale } from "../ui/modale";

export const REACTIONS = [["pouce", "👍"], ["coeur", "❤️"], ["rire", "😂"], ["wow", "😮"], ["triste", "😢"], ["priere", "🙏"]];
export const emoji = (code) => (REACTIONS.find(([c]) => c === code) || [])[1] || "";

const DELAI = 450;      // l'appui long des messageries (ni trop vif, ni trop lent)
const TOLERANCE = 10;   // au-delà, le doigt fait défiler : ce n'est pas un appui

/** Les gestes d'un message : appui long (doigt), clic droit (souris). */
export function useAppuiLong(ouvrir) {
  const minuterie = useRef(null);
  const depart = useRef(null);
  const annuler = useCallback(() => { clearTimeout(minuterie.current); minuterie.current = null; }, []);
  useEffect(() => annuler, [annuler]);
  return {
    onPointerDown: (e) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      if (e.target.closest("button, a, input, textarea")) return;
      depart.current = { x: e.clientX, y: e.clientY };
      const cible = e.currentTarget;
      annuler();
      minuterie.current = setTimeout(() => {
        minuterie.current = null;
        try { navigator.vibrate?.(12); } catch { /* pas de vibreur */ }
        ouvrir(cible);
      }, DELAI);
    },
    onPointerMove: (e) => {
      if (!depart.current || !minuterie.current) return;
      if (Math.abs(e.clientX - depart.current.x) > TOLERANCE || Math.abs(e.clientY - depart.current.y) > TOLERANCE) annuler();
    },
    onPointerUp: annuler,
    onPointerCancel: annuler,
    onPointerLeave: annuler,
    onContextMenu: (e) => {
      // Le menu du système (copier, rechercher…) laisse place au nôtre.
      if (e.target.closest("a, input, textarea")) return;
      e.preventDefault();
      annuler();
      ouvrir(e.currentTarget);
    },
  };
}

/** Sous un message : les réactions comptées, la mienne marquée. */
export function Reactions({ reactions, ma }) {
  const { t } = useT();
  const liste = REACTIONS.filter(([c]) => reactions?.[c]);
  if (!liste.length) return null;
  const total = liste.reduce((n, [c]) => n + reactions[c], 0);
  return (
    <p className="mm-compte" aria-label={t("mm.reactionsN", { n: total })}>
      {liste.map(([c, e]) => (
        <span key={c} className={c === ma ? "mm-compte__r mm-compte__r--moi" : "mm-compte__r"} aria-hidden="true">
          {e}{reactions[c] > 1 && <span>{reactions[c]}</span>}
        </span>
      ))}
    </p>
  );
}

/** Place le menu près du message, toujours dans l'écran (16 px de marge). */
function placer(ancre, menu) {
  const marge = 16;
  const vw = window.innerWidth, vh = window.innerHeight;
  const a = ancre?.getBoundingClientRect?.() || { top: vh / 2, bottom: vh / 2, left: marge, width: 0 };
  const h = menu.offsetHeight, w = menu.offsetWidth;
  let top = a.bottom + 8;
  let dessus = false;
  if (top + h > vh - marge) { top = a.top - h - 8; dessus = true; }
  if (top < marge) { top = Math.max(marge, Math.min(vh - h - marge, (vh - h) / 2)); }
  const left = Math.max(marge, Math.min(vw - w - marge, a.left));
  return { top, left, dessus };
}

/**
 * actions : [{ cle, icone, libelle, danger?, confirmer?, onClick }]
 * onReagir : (code | null) => void — absent : pas de barre de réactions.
 */
export default function MenuMessage({ ancre, titre, maReaction, onReagir, actions = [], onFermer, statut }) {
  const { t } = useT();
  const enveloppe = useRef(null);
  const menu = useRef(null);
  const [pos, setPos] = useState(null);
  const [aConfirmer, setAConfirmer] = useState(null);
  useModale(enveloppe, true);

  useLayoutEffect(() => { if (menu.current) setPos(placer(ancre, menu.current)); }, [ancre, actions.length, aConfirmer]);
  useEffect(() => {
    const premier = menu.current?.querySelector("button");
    premier?.focus();
    const echap = (e) => { if (e.key === "Escape") { e.stopPropagation(); onFermer(); } };
    document.addEventListener("keydown", echap, true);
    return () => {
      document.removeEventListener("keydown", echap, true);
      // Le focus revient là où il était : le bouton « ⋯ » ou le message.
      (ancre?.querySelector?.(".mm-ouvrir") || ancre)?.focus?.();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div ref={enveloppe} className="mm">
      <div className="mm-voile" onClick={onFermer} aria-hidden="true" />
      <div ref={menu} role="dialog" aria-modal="true" aria-label={titre || t("mm.actions")}
        className={`mm-menu ${pos?.dessus ? "mm-menu--dessus" : ""}`}
        style={pos ? { top: pos.top, left: pos.left } : { visibility: "hidden", top: 0, left: 0 }}>
        {onReagir && (
          <div className="mm-reactions" role="group" aria-label={t("mm.reagir")}>
            {REACTIONS.map(([c, e]) => (
              <button key={c} type="button" className="mm-reaction" aria-pressed={maReaction === c}
                aria-label={t(`mm.r.${c}`)} onClick={() => { onReagir(maReaction === c ? null : c); onFermer(); }}>
                <span aria-hidden="true">{e}</span>
              </button>
            ))}
          </div>
        )}
        {actions.length > 0 && (
          <ul className="mm-actions">
            {actions.map((a) => {
              const confirme = aConfirmer === a.cle;
              return (
                <li key={a.cle}>
                  <button type="button" className={`mm-action ${a.danger ? "mm-action--danger" : ""}`}
                    onClick={() => {
                      if (a.confirmer && !confirme) { setAConfirmer(a.cle); return; }
                      a.onClick();
                    }}>
                    <span>{confirme ? a.confirmer : a.libelle}</span>
                    <Icone nom={a.icone} taille={20} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {statut && <p role="status" className="mm-statut cv-petit">{statut}</p>}
      </div>
    </div>
  );
}

/** Copier un texte : le presse-papiers, sinon l'ancienne méthode. */
export async function copier(texte) {
  try {
    if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(texte); return true; }
  } catch { /* refusé : on tente l'ancienne méthode */ }
  try {
    const zone = document.createElement("textarea");
    zone.value = texte;
    zone.setAttribute("readonly", "");
    zone.style.position = "fixed";
    zone.style.opacity = "0";
    document.body.appendChild(zone);
    zone.select();
    const ok = document.execCommand?.("copy");
    zone.remove();
    return Boolean(ok);
  } catch { return false; }
}
