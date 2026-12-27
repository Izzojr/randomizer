// Fa aprire il sito anche senza internet: la prima volta mette da parte i file della pagina, poi li ridà quando la rete manca.
// Tocca solo i file del sito, mai le ROM, e non spedisce niente. L'elenco e la versione li scrive `vite.config.ts`.
const FILE = __FILE__;
const SCORTA = "poke-forge-__VERSIONE__";
const PAZIENZA = 4000;

self.addEventListener("install", (evento) => {
  // "reload": la scorta deve avere i file nuovi, non quelli rimasti nella memoria del browser.
  evento.waitUntil(caches.open(SCORTA).then((scorta) => scorta.addAll(FILE.map((f) => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (evento) => {
  evento.waitUntil(
    caches.keys()
      .then((nomi) => Promise.all(nomi.filter((n) => n.startsWith("poke-forge-") && n !== SCORTA).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (evento) => {
  const { request } = evento;
  if (request.method !== "GET" || !request.url.startsWith(self.registration.scope)) return;
  evento.respondWith(request.mode === "navigate" ? pagina(request) : risorsa(request));
});

/** La pagina arriva dalla rete, così è sempre aggiornata; se la rete manca o è troppo lenta vale quella da parte. */
async function pagina(request) {
  const daParte = async () => (await caches.match("./", { cacheName: SCORTA })) ?? fetch(request);
  try {
    // "no-cache": chiede sempre al sito se c'è una versione nuova, senza aspettare che scada quella vecchia.
    return await fetch(request, { cache: "no-cache", signal: AbortSignal.timeout(PAZIENZA) });
  } catch {
    return daParte();
  }
}

/** Gli altri file hanno un nome nuovo quando cambiano: quello da parte è sempre giusto. */
const risorsa = async (request) => (await caches.match(request, { cacheName: SCORTA })) ?? fetch(request);
