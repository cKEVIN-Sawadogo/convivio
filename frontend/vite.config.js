import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: { port: 5173 },
  build: {
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        // Découpe les grosses bibliothèques en chunks séparés
        // (meilleur cache navigateur et plus de warning de taille).
        manualChunks(id) {
          if (!id.includes("node_modules")) return undefined;
          if (id.includes("@mui") || id.includes("@emotion")) return "mui";
          if (id.includes("framer-motion")) return "motion";
          if (id.includes("@mui/x-date-pickers") || id.includes("dayjs")) return "dates";
          if (id.includes("react-dom") || id.includes("react-router") || id.includes("/react/")) return "react";
          return "vendor";
        },
      },
    },
  },
});
