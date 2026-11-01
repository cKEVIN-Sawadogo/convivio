// Les deux dialogues de l'édition — partagés par les deux éditeurs.
import {
  Button, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle,
} from "@mui/material";
import { useT } from "../i18n";

// Deux onglets sur la même carte est un cas NORMAL. On ne réessaie pas en
// écrasant : on le dit, et on laisse choisir.
export function DialogueConflit({ conflit, onFermer }) {
  const { t } = useT();
  return (
    <Dialog open={!!conflit} onClose={onFermer}>
      <DialogTitle>{t("studio.conflit.titre")}</DialogTitle>
      <DialogContent>
        <DialogContentText>{conflit}</DialogContentText>
      </DialogContent>
      <DialogActions>
        <Button onClick={onFermer}>{t("studio.conflit.garder")}</Button>
        <Button variant="contained" onClick={() => window.location.reload()}>
          {t("studio.conflit.recharger")}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

// Partir avec des modifications non enregistrées. « Enregistrer et fermer »
// ne ferme que si l'enregistrement a RÉUSSI : un échec (conflit, réseau)
// fermait l'éditeur quand même, et le travail était perdu.
export function DialogueQuitter({ ouvert, onRester, onPartir, enregistrer }) {
  const { t } = useT();
  return (
    <Dialog open={ouvert} onClose={onRester}>
      <DialogTitle>{t("studio.quitter.titre")}</DialogTitle>
      <DialogContent>
        <DialogContentText>{t("studio.quitter.texte")}</DialogContentText>
      </DialogContent>
      <DialogActions>
        <Button onClick={onRester}>{t("studio.quitter.rester")}</Button>
        <Button color="error" onClick={onPartir}>{t("studio.quitter.partir")}</Button>
        <Button variant="contained"
                onClick={async () => { const ok = await enregistrer(); onRester(); if (ok) onPartir(); }}>
          {t("studio.quitter.enregistrer")}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
