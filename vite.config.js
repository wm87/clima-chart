import { defineConfig } from "vite";

/**
 * Gilt für jedes Hosting, auch ohne eigene HTTP-Header wie bei GitHub Pages.
 * Nginx setzt dieselbe Richtlinie zusätzlich als Header, siehe deploy/nginx/default.conf.
 */
const CONTENT_SECURITY_POLICY = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "font-src 'self'",
  "img-src 'self' data: https://tile.openstreetmap.org",
  "connect-src 'self' https://nominatim.openstreetmap.org",
  "base-uri 'none'",
  "form-action 'self'",
].join("; ");

const contentSecurityPolicy = {
  name: "klimachart-content-security-policy",
  apply: "build",
  transformIndexHtml: () => [
    {
      tag: "meta",
      attrs: { "http-equiv": "Content-Security-Policy", content: CONTENT_SECURITY_POLICY },
      injectTo: "head-prepend",
    },
  ],
};

export default defineConfig({
  // Relative Pfade: Derselbe Build läuft im Wurzelverzeichnis und unter /clima-chart/
  base: "./",
  plugins: [contentSecurityPolicy],
  server: {
    proxy: {
      "/data": "http://localhost:8081",
    },
  },
});
