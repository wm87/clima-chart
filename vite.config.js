import { defineConfig } from "vite";

export default defineConfig({
  publicDir: "public",
  server: {
    proxy: {
      "/data": "http://localhost:8081",
    },
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
  },
});
