import { useEffect, useRef, useState } from "react";
import { Box, Button, Typography, Alert, Stack } from "@mui/material";
import PhotoCameraIcon from "@mui/icons-material/PhotoCamera";
import { televerserPhoto, fetchImageObjectURL } from "../api/client";

export default function PhotoUpload({ eventId }) {
  const inputRef = useRef(null);
  const [url, setUrl] = useState(null);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [charge, setCharge] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let actif = true, obj;
    fetchImageObjectURL(`/api/evenements/${eventId}/photo`)
      .then((u) => { if (actif) { obj = u; setUrl(u); } })
      .catch(() => actif && setUrl(null));
    return () => { actif = false; if (obj) URL.revokeObjectURL(obj); };
  }, [eventId, version]);

  const choisir = () => inputRef.current?.click();

  const onFichier = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErr(""); setMsg(""); setCharge(true);
    try {
      await televerserPhoto(eventId, file);
      setMsg("Photo enregistrée.");
      setVersion((v) => v + 1);
    } catch (x) { setErr(x.message); }
    finally { setCharge(false); }
  };

  return (
    <Box>
      <Typography variant="subtitle2" gutterBottom>Photo de l'événement</Typography>
      <Typography variant="body2" color="text.secondary" mb={1}>
        Utilisée en haut des invitations. Format paysage conseillé.
      </Typography>
      {msg && <Alert severity="success" sx={{ mb: 1 }}>{msg}</Alert>}
      {err && <Alert severity="error" sx={{ mb: 1 }}>{err}</Alert>}
      <Stack direction="row" spacing={2} alignItems="center">
        <Box sx={{ width: 160, height: 100, borderRadius: 1, overflow: "hidden",
          bgcolor: "#F1F5F9", display: "flex", alignItems: "center", justifyContent: "center" }}>
          {url ? (
            <Box component="img" src={url} alt="Photo" sx={{ width: "100%", height: "100%", objectFit: "cover" }} />
          ) : (
            <Typography variant="caption" color="text.secondary">Aucune photo</Typography>
          )}
        </Box>
        <Button variant="outlined" startIcon={<PhotoCameraIcon />} onClick={choisir} disabled={charge}>
          {charge ? "Envoi…" : url ? "Changer la photo" : "Ajouter une photo"}
        </Button>
      </Stack>
      <input ref={inputRef} type="file" accept="image/*" hidden onChange={onFichier} />
    </Box>
  );
}
