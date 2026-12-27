import { readFileSync } from "node:fs";
import { defineConfig, type Plugin } from "vitest/config";

/** Il progetto pubblico. Su GitHub Actions il nome arriva da solo, così chi ne fa una copia ha i propri link. */
const PROGETTO = `https://github.com/${process.env.GITHUB_REPOSITORY ?? "Izzojr/randomizer"}`;

const AVVISO = `
  Poké-Forge, randomizer per i giochi Pokémon: versione di prova in un file solo.
  Licenza GPL-3.0-or-later. Codice sorgente: ${PROGETTO}
  Comprende dati ricavati da Universal Pokémon Randomizer FVX (GPL-3.0): https://github.com/upr-fvx/universal-pokemon-randomizer-fvx
`;

/**
 * Il browser stesso impedisce alla pagina di inviare dati: nessuna connessione, nessun modulo spedito.
 * Solo nel sito finito, perché durante lo sviluppo Vite ha bisogno di collegarsi.
 */
const nessunInvio = (unico: boolean): Plugin => ({
  name: "nessun-invio",
  apply: "build",
  transformIndexHtml: () => [{
    tag: "meta",
    attrs: {
      "http-equiv": "Content-Security-Policy",
      content: [
        "default-src 'none'", `script-src ${unico ? "'unsafe-inline'" : "'self'"} blob:`, "worker-src blob:",
        "style-src 'self' 'unsafe-inline'", "font-src 'self' data:", "img-src 'self' data:",
        "connect-src 'none'", "form-action 'none'", "base-uri 'none'",
      ].join("; "),
    },
    injectTo: "head-prepend",
  }],
});

const IN_UN_FILE = ["unico", "controllo"];
/** Mette codice, stile e caratteri dentro la pagina: si apre con un doppio clic, senza server. */
const unFileSolo = (conCaratteri: boolean): Plugin => ({
  name: "un-file-solo",
  enforce: "post",
  generateBundle(_, file) {
    const pagina = Object.values(file).find((f) => f.type === "asset" && f.fileName.endsWith(".html"));
    if (pagina?.type !== "asset") throw new Error("Pagina assente.");
    let html = String(pagina.source);
    for (const f of Object.values(file)) {
      if (f === pagina) continue;
      const nome = f.fileName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const [cerca, testo] = f.type === "chunk"
        ? [`<script[^>]*src="[^"]*${nome}"[^>]*></script>`, `<script type="module">${f.code.replaceAll("</script", "<\\/script")}</script>`]
        : [`<link[^>]*href="[^"]*${nome}"[^>]*>`, `<style>${String(f.source)}</style>`];
      const prima = html;
      html = html.replace(new RegExp(cerca), () => testo);
      if (html === prima) throw new Error(`${f.fileName} non è entrato nella pagina.`);
      delete file[f.fileName];
    }
    pagina.source = html.replace(/<html[^>]*>/, (tag) => `${tag}\n<!--${AVVISO}-->`);
    if (!conCaratteri) return;
    // La licenza dei caratteri deve viaggiare con loro.
    const caratteri = readFileSync("public/licenze-caratteri.txt", "utf8").replaceAll("<", "&lt;");
    pagina.source = pagina.source.replace("</body>", () => `<template id="licenze-caratteri">${caratteri}</template></body>`);
  },
});

/** "unico": tutta la pagina in un file. "controllo": la paginetta che esamina una ROM e scrive un rapporto. */
export default defineConfig(({ mode }) => ({
  // Percorsi relativi: il sito funziona anche in una sottocartella (GitHub Pages).
  base: "./",
  worker: { format: "iife" as const },
  define: { __PROGETTO__: JSON.stringify(PROGETTO) },
  plugins: [nessunInvio(IN_UN_FILE.includes(mode)), ...(IN_UN_FILE.includes(mode) ? [unFileSolo(mode === "unico")] : [])],
  build: IN_UN_FILE.includes(mode)
    ? { outDir: `dist-${mode}`, copyPublicDir: false, assetsInlineLimit: () => true, modulePreload: false,
        ...(mode === "controllo" ? { rolldownOptions: { input: "controllo.html" } } : {}) }
    // TEMPORANEO: la pagina di controllo sta anche sul sito finché servono i rapporti. Poi qui torna `{}`.
    : { rolldownOptions: { input: ["index.html", "controllo.html"] } },
  test: { testTimeout: 20_000, include: ["test/**/*.test.ts"] },
}));
