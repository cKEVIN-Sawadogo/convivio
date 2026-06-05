import { useState } from "react";
import { Box, TextField, Button, Typography, CircularProgress } from "@mui/material";
import PlaceIcon from "@mui/icons-material/Place";

// Champ lieu : saisie manuelle + localisation sur une carte OpenStreetMap.
// Géocodage via Nominatim (gratuit, sans clé). Pour un usage intensif en
// production, prévoir un géocodeur dédié (limite ~1 req/s côté Nominatim).
export default function LieuPicker({ label, value, onChange }) {
  const [coords, setCoords] = useState(null);
  const [charge, setCharge] = useState(false);
  const [err, setErr] = useState("");

  const localiser = async () => {
    if (!value || !value.trim()) return;
    setErr(""); setCharge(true); setCoords(null);
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(value)}`;
      const res = await fetch(url, { headers: { "Accept-Language": "fr" } });
      const data = await res.json();
      if (data && data.length) setCoords({ lat: +data[0].lat, lon: +data[0].lon });
      else setErr("Adresse introuvable — précisez (ville, pays).");
    } catch {
      setErr("Localisation indisponible pour le moment.");
    } finally {
      setCharge(false);
    }
  };

  const d = 0.008;
  const bbox = coords
    ? `${coords.lon - d}%2C${coords.lat - d}%2C${coords.lon + d}%2C${coords.lat + d}`
    : null;

  return (
    <Box>
      <Box sx={{ display: "flex", gap: 1 }}>
        <TextField label={label} value={value || ""} onChange={(e) => onChange(e.target.value)} fullWidth />
        <Button variant="outlined" onClick={localiser} disabled={charge || !value}
          startIcon={charge ? <CircularProgress size={16} /> : <PlaceIcon />}
          sx={{ whiteSpace: "nowrap" }}>
          Carte
        </Button>
      </Box>
      {err && <Typography variant="caption" color="error">{err}</Typography>}
      {coords && (
        <Box sx={{ mt: 1, borderRadius: 2, overflow: "hidden", border: "1px solid #eee" }}>
          <iframe
            title={`Carte ${label}`}
            width="100%"
            height="200"
            style={{ border: 0, display: "block" }}
            loading="lazy"
            src={`https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${coords.lat}%2C${coords.lon}`}
          />
        </Box>
      )}
    </Box>
  );
}
