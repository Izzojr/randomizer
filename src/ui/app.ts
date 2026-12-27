// Il sito come app: si installa sulla schermata Home e si apre anche senza internet.
import type { Testi } from "../i18n/lingua.ts";

/** L'invito del browser a installare: esiste in Chrome, Edge e simili, e si può mostrare una volta sola. */
interface InvitoBrowser extends Event { prompt: () => Promise<{ outcome: "accepted" | "dismissed" }> }

const iPhone = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const installata = () => matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;

/** Riempie i riquadri `.installa`; dentro l'app già installata, o dove non si può, restano nascosti. */
export function preparaApp(testi: () => Testi, crea: (tag: string, testo: string | (() => string), classe?: string) => HTMLElement) {
  // Solo nel sito finito: la versione in un file solo e quella di sviluppo non hanno i file da mettere da parte.
  if (import.meta.env.MODE === "production" && "serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js").catch((errore) => console.warn("Senza internet il sito non si aprirà.", errore));
  }
  const riquadri = [...document.querySelectorAll<HTMLElement>(".installa")];
  let invito: InvitoBrowser | null = null;
  function disegna() {
    const telefono = iPhone() || /Android/.test(navigator.userAgent);
    const siPuo = /^https?:$/.test(location.protocol) && !installata() && (invito !== null || telefono);
    for (const riquadro of riquadri) {
      riquadro.hidden = !siPuo;
      if (!siPuo) continue;
      const parti = [crea("strong", () => testi().app.titolo), crea("span", () => (invito ? testi().app.testo : iPhone() ? testi().app.iphone : testi().app.menu))];
      if (invito) {
        const tasto = crea("button", () => testi().app.tasto) as HTMLButtonElement;
        tasto.type = "button";
        tasto.addEventListener("click", async () => {
          await invito?.prompt();
          invito = null;
          disegna();
        });
        parti.push(tasto);
      }
      riquadro.replaceChildren(...parti);
    }
  }
  addEventListener("beforeinstallprompt", (evento) => {
    evento.preventDefault();
    invito = evento as InvitoBrowser;
    disegna();
  });
  addEventListener("appinstalled", () => { invito = null; disegna(); });
  matchMedia("(display-mode: standalone)").addEventListener("change", disegna);
  disegna();
}
