import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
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
        "default-src 'none'", `script-src ${unico ? "'unsafe-inline'" : "'self'"} blob:`,
        // Nel sito servono anche le istruzioni per l'app e il programma che lo apre senza internet.
        ...(unico ? ["worker-src blob:"] : ["worker-src 'self' blob:", "manifest-src 'self'"]),
        "style-src 'self' 'unsafe-inline'", "font-src 'self' data:", "img-src 'self' data:",
        "connect-src 'none'", "form-action 'none'", "base-uri 'none'",
      ].join("; "),
    },
    injectTo: "head-prepend",
  }],
});

/** Rende il sito installabile: collega icone e descrizione, e scrive il programma che lo apre senza internet. */
const comeApp = (): Plugin => ({
  name: "come-app",
  apply: "build",
  transformIndexHtml: () => [
    { tag: "link", attrs: { rel: "manifest", href: "./manifest.webmanifest" }, injectTo: "head" },
    { tag: "link", attrs: { rel: "apple-touch-icon", href: "./icone/icona-180.png" }, injectTo: "head" },
    { tag: "meta", attrs: { name: "theme-color", content: "#0f4630" }, injectTo: "head" },
  ],
  generateBundle: {
    order: "post",
    handler(_, file) {
      const pubblici = readdirSync("public", { recursive: true, withFileTypes: true }).filter((f) => f.isFile())
        .map((f) => `${f.parentPath}/${f.name}`.replaceAll("\\", "/"))
        // La pagina di controllo è temporanea: non serve a chi gioca e non va messa da parte.
        .filter((f) => !f.startsWith("public/controllo"));
      const impronta = createHash("sha256");
      for (const f of Object.values(file)) impronta.update(f.fileName).update(f.type === "chunk" ? f.code : f.source);
      for (const f of pubblici) impronta.update(f).update(readFileSync(f));
      // I caratteri di altri alfabeti non servono: se mai mancassero, si usano quelli del telefono.
      const nomi = [...Object.keys(file), ...pubblici.map((f) => f.replace("public/", ""))].filter((f) => !/cyrillic|index\.html/.test(f));
      const programma = readFileSync("src/app/senza-internet.js", "utf8")
        .replace("__FILE__", JSON.stringify(["./", ...nomi.map((f) => `./${f}`)])).replace("__VERSIONE__", impronta.digest("hex").slice(0, 12));
      this.emitFile({ type: "asset", fileName: "sw.js", source: programma });
    },
  },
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
  plugins: [nessunInvio(IN_UN_FILE.includes(mode)), IN_UN_FILE.includes(mode) ? unFileSolo(mode === "unico") : comeApp()],
  build: IN_UN_FILE.includes(mode)
    ? { outDir: `dist-${mode}`, copyPublicDir: false, assetsInlineLimit: () => true, modulePreload: false,
        ...(mode === "controllo" ? { rolldownOptions: { input: "controllo.html" } } : {}) }
    : {},
  test: { testTimeout: 20_000, include: ["test/**/*.test.ts"] },
}));
