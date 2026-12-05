import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// GitHub Pages serves the site under /<repo>/; override with VITE_BASE for other hosts.
// Only VITE_* variables reach the browser; the Supabase service key must never carry that prefix.
export default defineConfig({
  envDir: "../segredos",
  base: process.env.VITE_BASE ?? "/hf-lucro-seguro/",
  plugins: [react()],
});
