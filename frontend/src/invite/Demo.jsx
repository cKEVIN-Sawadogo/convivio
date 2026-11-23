// L'INVITATION DE DÉMONSTRATION — /demo[/:section] (refonte, phase 4).
//
// Le moment « je vis ce que vivront mes invités ». Ce sont les VRAIES pages
// de l'invité (EspaceInvite) avec une source en mémoire (sourceDemo.js) :
// rien n'est écrit, nulle part. Le bandeau le dit, parce qu'un visiteur qui
// croit avoir répondu à des inconnus perd confiance au lieu d'en gagner.
import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { useT } from "../i18n";
import { Bouton, Evitement, Logo, chemins } from "../ui";
import { Chargement, Erreur500 } from "../etats/Etats";
import { demoPaquet, demoDecompte, demoQrUrl } from "../api/client";
import { track } from "../analytics";
import { EspaceInviteAvec } from "./EspaceInvite";
import { creerSourceDemo } from "./sourceDemo";

export default function Demo() {
  const { t, langue } = useT();
  const { section = "" } = useParams();
  const [paquet, setPaquet] = useState(null);
  const [erreur, setErreur] = useState(false);

  useEffect(() => {
    let actif = true;
    setErreur(false);
    demoPaquet(langue).then((p) => { if (actif) setPaquet(p); }).catch(() => { if (actif) setErreur(true); });
    return () => { actif = false; };
  }, [langue]);
  useEffect(() => { track("demo_ouverte", { langue }); }, [langue]);

  const source = useMemo(() => paquet && creerSourceDemo(paquet, {
    // La langue du PAQUET (fr, en ou es), pas celle de l'interface.
    decompte: (m) => demoDecompte(paquet.langue, m),
    qrUrl: demoQrUrl(),
  }), [paquet]);

  if (erreur) return <Erreur500 onReessayer={() => window.location.reload()} />;

  return (
    <>
      {/* Le lien d'évitement AVANT le bandeau (audit visuel du 2026-11-23 :
          après lui, il n'était plus le premier élément atteint au clavier et
          axe le signalait hors de toute zone). L'espace invité n'en ajoute pas. */}
      <Evitement />
      <aside className="iv-demo" data-ambiance="nuit" aria-label={t("dm.bandeau")}>
        <a href={chemins.accueil()} className="iv-demo__logo" aria-label={t("dm.retour")}><Logo trait="or" nom={false} taille={30} titre="" /></a>
        <div className="iv-demo__texte">
          <p className="iv-demo__titre">{t("dm.bandeau")}</p>
          <p className="cv-doux cv-petit">{t("dm.rien")}</p>
        </div>
        <Bouton vers={`${chemins.connexion("creer")}&ref=demo`} taille="petit" onClick={() => track("demo_creer", { langue })}>{t("dm.creer")}</Bouton>
      </aside>
      {source
        ? <EspaceInviteAvec key={paquet.langue} section={section} source={source} demo={{ id: paquet.evenement.id, code: paquet.invite.code }} />
        : <Chargement quoi="" blocs={2} />}
    </>
  );
}
