// LES ÉLÉMENTS D'INTERFACE DE LA REFONTE (REFONTE.md §5 ; ADR-007).
//
// Chaque élément porte sa règle d'accessibilité, pour que les pages
// n'aient pas à la reposer :
// - zones tactiles de 44 px au moins ;
// - un <label> pour chaque champ, un fieldset/legend pour chaque groupe ;
// - un interrupteur est une vraie case (role=switch) ;
// - les onglets suivent le motif ARIA tablist, flèches comprises ;
// - les images décoratives sont cachées aux lecteurs d'écran ;
// - les erreurs sont reliées à leur champ (aria-invalid, aria-describedby).
// Les styles sont dans convivio.css, et les couleurs dans jetons.css.
import { Children, cloneElement, isValidElement, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import Icone from "./Icone";
import { couleurAvatar, initiales } from "./outils";

const classes = (...l) => l.filter(Boolean).join(" ");

/* ---------- Bouton ---------- */
// `vers` : une route du site (lien React Router) ; `href` : une adresse
// externe ou un téléchargement ; sinon, un vrai <button>. Un lien qui
// ressemble à un bouton reste un lien : le lecteur d'écran annonce ce qui se
// passera vraiment.
export function Bouton({ variante = "or", taille, large, vers, href, icone, iconeFin, children, className, type = "button", ...reste }) {
  const cls = classes("cv-bouton", `cv-bouton--${variante}`, taille && `cv-bouton--${taille}`, large && "cv-bouton--large", className);
  const contenu = (
    <>
      {icone && <Icone nom={icone} taille={18} />}
      {children}
      {iconeFin && <Icone nom={iconeFin} taille={18} />}
    </>
  );
  if (vers) return <Link to={vers} className={cls} {...reste}>{contenu}</Link>;
  if (href) return <a href={href} className={cls} {...reste}>{contenu}</a>;
  return <button type={type} className={cls} {...reste}>{contenu}</button>;
}

/* ---------- Pastille ---------- */
export function Pastille({ ton, children, className, ...reste }) {
  return <span className={classes("cv-pastille", ton && `cv-pastille--${ton}`, className)} {...reste}>{children}</span>;
}

/* ---------- Carte (section titrée) ---------- */
// Une section porte toujours un titre, relié par aria-labelledby. `action`
// se place à droite du titre (« Voir tout », une date limite…).
export function Carte({ titre, niveau = 2, action, sombre, children, className, style, ...reste }) {
  const id = useId();
  const Titre = `h${niveau}`;
  return (
    <section aria-labelledby={titre ? id : undefined} className={classes("cv-carte", sombre && "cv-carte--sombre", className)} style={style} {...reste}>
      {(titre || action) && (
        <div className="cv-carte__tete">
          {titre && <Titre id={id} className="cv-titre--section">{titre}</Titre>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

/* ---------- Champs ---------- */
// `erreur` : le message affiché sous le champ, et annoncé avec lui.
// `aide` : une précision permanente, également reliée au champ.
export function Champ({ label, erreur, aide, multiligne, choix, id: idDonne, className, children, ...reste }) {
  const auto = useId();
  const id = idDonne || `c${auto}`;
  const idErreur = `${id}-e`;
  const idAide = `${id}-a`;
  // On ne décrit le champ que par ce qui est affiché : l'aide s'efface devant
  // l'erreur, et une référence vers un élément absent ne serait pas lue.
  const decrit = erreur ? idErreur : aide ? idAide : undefined;
  const commun = { id, className: "cv-saisie", "aria-invalid": erreur ? "true" : undefined, "aria-describedby": decrit, ...reste };
  let saisie;
  if (multiligne) saisie = <textarea rows={3} {...commun} />;
  else if (choix) {
    saisie = (
      <select {...commun}>
        {choix.map((o) => (typeof o === "string"
          ? <option key={o} value={o}>{o}</option>
          : <option key={o.valeur} value={o.valeur} disabled={o.desactive}>{o.libelle}</option>))}
      </select>
    );
  } else saisie = <input type="text" {...commun} />;
  return (
    <label htmlFor={id} className={classes("cv-champ", className)}>
      {label}
      {saisie}
      {children}
      {aide && !erreur && <span id={idAide} className="cv-champ__aide">{aide}</span>}
      {erreur && (
        <span id={idErreur} className="cv-champ__erreur">
          <Icone nom="fermer" taille={16} />{erreur}
        </span>
      )}
    </label>
  );
}

export function Groupe({ legende, children, className, ...reste }) {
  return (
    <fieldset className={classes("cv-groupe", className)} {...reste}>
      <legend>{legende}</legend>
      {children}
    </fieldset>
  );
}

// Case à cocher ou bouton radio (`type="radio"`), avec une précision facultative.
export function Case({ libelle, precision, type = "checkbox", className, ...reste }) {
  return (
    <label className={classes("cv-case", className)}>
      <input type={type} {...reste} />
      <span className="cv-case__texte">
        <span>{libelle}</span>
        {precision && <span className="cv-doux cv-petit">{precision}</span>}
      </span>
    </label>
  );
}

// Interrupteur : une vraie case à cocher annoncée comme « interrupteur ».
// Comme dans les maquettes, le libellé est à gauche et la piste à droite.
export function Interrupteur({ libelle, precision, actif, onChange, desactive, className, ...reste }) {
  return (
    <label className={classes("cv-interrupteur", className)}>
      <span className="cv-case__texte">
        <span>{libelle}</span>
        {precision && <span className="cv-doux cv-petit">{precision}</span>}
      </span>
      <input type="checkbox" role="switch" checked={!!actif} disabled={desactive}
        onChange={(e) => onChange?.(e.target.checked)} {...reste} />
      <span className="cv-interrupteur__piste" aria-hidden="true" />
    </label>
  );
}

// Le résumé en tête de formulaire (Etats-erreurs) : chaque erreur est un lien
// vers son champ. Il reçoit le focus quand il apparaît, pour qu'un lecteur
// d'écran l'annonce et qu'un clavier y soit déjà.
export function AlerteFormulaire({ erreurs, titre }) {
  const ref = useRef(null);
  const liste = Object.entries(erreurs || {}).filter(([, v]) => v);
  useEffect(() => { if (liste.length) ref.current?.focus(); }, [liste.length]);
  if (!liste.length) return null;
  return (
    <div ref={ref} role="alert" tabIndex={-1} className="cv-alerte">
      <span className="cv-alerte__titre">{titre(liste.length)}</span>
      {liste.map(([id, { libelle }]) => <a key={id} href={`#${id}`}>{libelle}</a>)}
    </div>
  );
}

/* ---------- Onglets ---------- */
// Motif ARIA « tablist » : un seul onglet dans l'ordre de tabulation (le
// sélectionné) ; les flèches, Début et Fin déplacent le choix.
export function Onglets({ onglets, actif, onChange, libelle, defile, idPanneau, className }) {
  const refs = useRef([]);
  const index = Math.max(0, onglets.findIndex((o) => o.cle === actif));
  const aller = (i) => {
    const n = (i + onglets.length) % onglets.length;
    onChange(onglets[n].cle);
    refs.current[n]?.focus();
  };
  const touche = (e) => {
    const sens = document?.dir === "rtl" ? -1 : 1;
    if (e.key === "ArrowRight") { e.preventDefault(); aller(index + sens); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); aller(index - sens); }
    else if (e.key === "Home") { e.preventDefault(); aller(0); }
    else if (e.key === "End") { e.preventDefault(); aller(onglets.length - 1); }
  };
  return (
    <div role="tablist" aria-label={libelle} className={classes("cv-onglets", defile && "cv-onglets--defile", className)} onKeyDown={touche}>
      {onglets.map((o, i) => (
        <button key={o.cle} ref={(el) => { refs.current[i] = el; }} type="button" role="tab"
          id={`onglet-${o.cle}`} aria-selected={o.cle === actif} tabIndex={o.cle === actif ? 0 : -1}
          aria-controls={idPanneau} className="cv-onglet" onClick={() => onChange(o.cle)}>
          {o.libelle}{o.compte != null && <span> · {o.compte}</span>}
        </button>
      ))}
    </div>
  );
}

/* ---------- Avatar à initiales ---------- */
// La même personne garde la même couleur partout (couleur tirée du nom).
// Décoratif : le nom est toujours écrit à côté.
export function Avatar({ nom, photo, taille = 38, className }) {
  return (
    <span aria-hidden="true" className={classes("cv-avatar", className)}
      style={{ "--taille": `${taille}px`, "--avatar-fond": `var(--avatar-${couleurAvatar(nom)})` }}>
      {photo ? <img src={photo} alt="" /> : initiales(nom)}
    </span>
  );
}

/* ---------- Emplacement photo ---------- */
// Tant que l'image charge (ou si elle manque), le dégradé des maquettes la
// remplace. `libelle` : une vraie photo est décrite ; sans libellé, elle est
// décorative.
export function Photo({ src, libelle, hauteur, ratio, floue, className, style, enfants }) {
  const [chargee, setChargee] = useState(false);
  const decrite = Boolean(libelle);
  return (
    <span className={classes("cv-photo", floue && "cv-photo--floue", className)}
      {...(decrite ? { role: "img", "aria-label": libelle } : { "aria-hidden": "true" })}
      style={{ height: hauteur, aspectRatio: ratio, ...style }}>
      {src && <img src={src} alt="" loading="lazy" data-chargee={chargee ? "oui" : "non"} onLoad={() => setChargee(true)} />}
      {enfants}
    </span>
  );
}

/* ---------- Barre de progression ---------- */
// Une barre en segments (acceptées / sans réponse / déclinées…). Elle est
// lue comme une image dont le texte dit toute la répartition.
export function Progression({ segments, libelle, legende = true }) {
  return (
    <>
      <div role="img" aria-label={libelle} className="cv-progression">
        {segments.filter((s) => s.valeur > 0).map((s) => (
          <span key={s.cle} style={{ flex: s.valeur, background: `var(${s.couleur})` }} />
        ))}
      </div>
      {legende && (
        <div className="cv-legende" aria-hidden="true">
          {segments.map((s) => (
            <span key={s.cle}><span className="cv-legende__puce" style={{ background: `var(${s.couleur})` }} />{s.libelle}</span>
          ))}
        </div>
      )}
    </>
  );
}

/* ---------- Bandeau d'état ---------- */
// attente | retire | hors-ligne | succes. Il est annoncé poliment
// (role=status) : il informe sans interrompre.
const ICONE_BANDEAU = { attente: "horloge", retire: "oeil", "hors-ligne": "hors-ligne", succes: "valider" };
export function Bandeau({ ton = "attente", children, className }) {
  return (
    <div role="status" className={classes("cv-bandeau", `cv-bandeau--${ton}`, className)}>
      <Icone nom={ICONE_BANDEAU[ton] || "horloge"} taille={18} />
      <div>{children}</div>
    </div>
  );
}

/* ---------- Feuille du bas (menu, signalement) ---------- */
// Une fenêtre modale qui monte du bas. Elle garde le focus en elle, se ferme
// avec Échap ou en touchant le voile, et rend le focus au bouton qui l'avait
// ouverte.
export function FeuilleBas({ ouverte, onFermer, titre, ambiance = "nuit", children }) {
  const id = useId();
  const ref = useRef(null);
  useEffect(() => {
    if (!ouverte) return undefined;
    const avant = document.activeElement;
    const focusables = () => ref.current?.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])') || [];
    (focusables()[0] || ref.current)?.focus();
    const touche = (e) => {
      if (e.key === "Escape") { e.preventDefault(); onFermer(); return; }
      if (e.key !== "Tab") return;
      const f = [...focusables()];
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    };
    document.addEventListener("keydown", touche);
    return () => { document.removeEventListener("keydown", touche); avant?.focus?.(); };
  }, [ouverte, onFermer]);
  if (!ouverte) return null;
  return createPortal(
    <div className="cv-voile cv-portail" data-ambiance={ambiance} onMouseDown={(e) => { if (e.target === e.currentTarget) onFermer(); }}>
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={id} tabIndex={-1} className="cv-feuille">
        <span className="cv-feuille__poignee" aria-hidden="true" />
        <h2 id={id} className="cv-titre--section">{titre}</h2>
        {children}
      </div>
    </div>,
    document.body,
  );
}

// Une ligne d'action dans une feuille du bas.
export function ActionFeuille({ icone, danger, children, ...reste }) {
  const cls = classes("cv-feuille__action", danger && "cv-feuille__action--danger");
  const contenu = <>{icone && <Icone nom={icone} taille={22} />}<span>{children}</span></>;
  if (reste.vers) { const { vers, ...r } = reste; return <Link to={vers} className={cls} {...r}>{contenu}</Link>; }
  return <button type="button" className={cls} {...reste}>{contenu}</button>;
}

/* ---------- QR code ---------- */
// L'image vient du serveur, qui signe le code (registre A) : le navigateur ne
// fabrique jamais de QR lui-même.
export function QR({ src, libelle, taille = 220 }) {
  return (
    <span className="cv-qr" style={{ "--taille": `${taille}px` }}>
      <img src={src} alt={libelle} width={taille} height={taille} />
    </span>
  );
}

// Utilitaire : poser une ambiance (nuit / ivoire) sur un sous-arbre sans
// ajouter d'élément, par exemple autour d'une carte sombre.
export function Ambiance({ valeur, children }) {
  const seul = Children.only(children);
  return isValidElement(seul) ? cloneElement(seul, { "data-ambiance": valeur }) : seul;
}

/* ---------- Lanterne ---------- */
// Décor des pages de nuit. `couleur` : or | anniversaire | bapteme | gala | rose.
export function Lanterne({ couleur = "or", x, y, largeur = 30, halo = 60, duree = 8 }) {
  return (
    <span aria-hidden="true" className="cv-lanterne" style={{
      left: x, top: y, width: largeur, height: Math.round(largeur * 1.35), "--halo": `${halo}px`, "--duree": `${duree}s`,
      "--l1": `var(--flamme-${couleur}-1)`, "--l2": `var(--flamme-${couleur}-2)`, "--l3": `var(--flamme-${couleur}-3)`,
    }} />
  );
}
