// La guida: un passo alla volta per creare la ROM, e accanto quattro stanze sempre aperte: guida, differenze, sfide e partite.
import { riempi, type Testi } from "../i18n/lingua.ts";

export const PASSI = ["gioco", "difficolta", "percorsi", "lotte", "ritocchi", "finale"] as const;
export type Passo = (typeof PASSI)[number];
export const STANZE = ["crea", "manuale", "differenze", "sfide", "diario"] as const;
export type Stanza = (typeof STANZE)[number];
/** `partita`: quella aperta nella stanza delle partite, se ce n'è una. */
export interface Posto { stanza: Stanza; passo: Passo; partita?: string }

/** Fin dove si può arrivare: ci si ferma al primo passo a cui manca qualcosa. */
export function ultimoAperto(manca: (passo: Passo) => unknown): number {
  const fermo = PASSI.findIndex((passo) => manca(passo));
  return fermo < 0 ? PASSI.length - 1 : fermo;
}

/** Il posto ricordato dal browser, riportato a uno che esiste e che si può già raggiungere. */
export function postoDa(stato: unknown, manca: (passo: Passo) => unknown): Posto {
  const s = (stato ?? {}) as Partial<Record<keyof Posto, unknown>>;
  const passo = Math.max(0, PASSI.findIndex((p) => p === s.passo));
  const stanza = STANZE.find((x) => x === s.stanza) ?? "crea";
  return {
    stanza, passo: PASSI[Math.min(passo, ultimoAperto(manca))]!,
    ...(stanza === "diario" && typeof s.partita === "string" && s.partita ? { partita: s.partita } : {}),
  };
}

interface Attrezzi {
  testi: () => Testi;
  crea: (tag: string, testo: string | (() => string), classe?: string) => HTMLElement;
  /** Che cosa manca per lasciare un passo, da dire a chi usa la pagina; null se è a posto. */
  manca: (passo: Passo) => string | null;
  /** Il passo che segue: chi arriva con una partita già pronta salta i dettagli. */
  dopo: (passo: Passo) => Passo;
  /** La partita appena creata: l'ultimo passo porta alla sua pagina. */
  pronta: () => string | null;
  /** È cambiata la partita da mostrare; "" per l'elenco. */
  partita: (chiave: string) => void;
}
export interface Guida {
  vai: (stanza: Stanza, passo?: Passo, partita?: string) => void;
  /** Da chiamare quando cambia una scelta: apre o chiude i passi seguenti. */
  aggiorna: () => void;
}

export function preparaGuida({ testi, crea, manca, dopo, pronta, partita: apri }: Attrezzi): Guida {
  const trova = <T extends HTMLElement>(selettore: string) => document.querySelector<T>(selettore)!;
  const pannelli = [...document.querySelectorAll<HTMLElement>("[data-dove]")];
  const barra = trova(".barra");
  const [indietro, avanti, invia, conto] = [trova<HTMLButtonElement>("#indietro"), trova<HTMLButtonElement>("#avanti"), trova("#crea"), trova("#conto")];
  let posto = postoDa(history.state, manca);

  const stanze = [...document.querySelectorAll<HTMLButtonElement>("[data-stanza]")];
  for (const tasto of stanze) tasto.addEventListener("click", () => vai(tasto.dataset.stanza as Stanza));
  const tacche = PASSI.map((passo, i) => {
    const tasto = crea("button", "") as HTMLButtonElement;
    tasto.type = "button";
    tasto.append(crea("b", String(i + 1)), crea("span", () => testi().guida.passi[passo]));
    tasto.addEventListener("click", () => vai("crea", passo));
    const voce = document.createElement("li");
    voce.append(tasto);
    trova("#passi").append(voce);
    return tasto;
  });
  indietro.addEventListener("click", () => vai("crea", PASSI[Math.max(0, PASSI.indexOf(posto.passo) - 1)]));
  avanti.addEventListener("click", () => (posto.passo === "finale" ? vai("diario", undefined, pronta() ?? "") : vai("crea", dopo(posto.passo))));

  function aggiorna() {
    const aperto = ultimoAperto(manca);
    const qui = PASSI.indexOf(posto.passo);
    tacche.forEach((tasto, i) => {
      tasto.disabled = i > aperto;
      tasto.classList.toggle("fatto", i < qui);
      if (i === qui) tasto.setAttribute("aria-current", "step");
      else tasto.removeAttribute("aria-current");
    });
    const serve = manca(posto.passo);
    const fine = posto.passo === "finale";
    indietro.hidden = qui === 0;
    avanti.hidden = fine && pronta() === null;
    invia.hidden = !fine || pronta() !== null;
    avanti.disabled = serve !== null;
    avanti.textContent = fine ? testi().guida.alDiario : testi().guida.avanti;
    conto.textContent = serve ?? riempi(testi().guida.conto, { numero: qui + 1, passo: testi().guida.passi[posto.passo] });
    conto.classList.toggle("serve", serve !== null);
  }

  function mostra(nuovo: Posto) {
    posto = nuovo;
    const dove = posto.stanza === "crea" ? posto.passo : posto.stanza;
    document.body.dataset.qui = dove;
    for (const p of pannelli) p.hidden = p.dataset.dove !== dove;
    for (const tasto of stanze) {
      if (tasto.dataset.stanza === posto.stanza) tasto.setAttribute("aria-current", "page");
      else tasto.removeAttribute("aria-current");
    }
    barra.hidden = posto.stanza !== "crea";
    if (posto.stanza === "diario") apri(posto.partita ?? "");
    aggiorna();
    return pannelli.find((p) => !p.hidden);
  }

  /** Dopo un cambio si riparte dall'alto, e chi usa un lettore di schermo sente il nuovo titolo. */
  function arriva(nuovo: Posto) {
    const pannello = mostra(nuovo);
    scrollTo({ top: 0, behavior: "instant" });
    const titolo = [...pannello?.querySelectorAll<HTMLElement>("h1, h2, legend") ?? []].find((t) => t.offsetParent);
    if (!titolo) return;
    titolo.tabIndex = -1;
    titolo.focus({ preventScroll: true });
  }

  function vai(stanza: Stanza, passo: Passo = posto.passo, partita = "") {
    const nuovo = postoDa({ stanza, passo, partita }, manca);
    if (nuovo.stanza === posto.stanza && nuovo.passo === posto.passo && nuovo.partita === posto.partita) {
      scrollTo({ top: 0 });
      return;
    }
    // Così il tasto "indietro" del telefono torna al passo prima, invece di chiudere la pagina e perdere la ROM.
    history.pushState(nuovo, "");
    arriva(nuovo);
  }
  addEventListener("popstate", (evento) => arriva(postoDa(evento.state, manca)));

  history.replaceState(posto, "");
  mostra(posto);
  return { vai, aggiorna };
}
