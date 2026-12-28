import it from "../i18n/it.json";
import type { Messaggio } from "./lavoro.ts";
import Lavoro from "./lavoro.ts?worker&inline";
import { PARTI, unisciParti, type Parte, type Rapporto } from "./rapporto.ts";

const trova = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const [scelta, stato, fatto, testo, copia, salva] =
  [trova<HTMLInputElement>("rom"), trova("stato"), trova("fatto"), trova<HTMLTextAreaElement>("testo"), trova<HTMLButtonElement>("copia"), trova<HTMLButtonElement>("salva")];
let rapporto: Rapporto | null = null;

const mostra = (riga: string) => { stato.textContent = riga; };
const finito = (riga: string) => {
  mostra(riga);
  scelta.disabled = false;
  scelta.value = "";
};

class Interrotto extends Error {
  readonly codice: string | null;
  constructor(codice: string | null, motivo: string) {
    super(motivo);
    this.codice = codice;
  }
}

/** Una parte del rapporto, in un lavoro a sé; `aperti` serve a chiuderli tutti se uno si ferma. */
const faiParte = (file: File, parte: Parte, aperti: Set<Worker>) => new Promise<Rapporto>((risolvi, rifiuta) => {
  const lavoro = new Lavoro();
  aperti.add(lavoro);
  lavoro.onmessage = ({ data }: MessageEvent<Messaggio>) => {
    lavoro.terminate();
    "fatta" in data ? risolvi(data.fatta) : rifiuta(new Interrotto(data.codice, data.errore));
  };
  lavoro.onerror = (e) => rifiuta(new Interrotto(null, e.message));
  lavoro.postMessage({ file, parte });
});

/** Quante parti insieme: non più di quanti lavori regge il telefono, e almeno due. */
const INSIEME = Math.min(PARTI.length, Math.max(2, navigator.hardwareConcurrency || 2));
/** Prima la parte più lunga, così alla fine non si resta ad aspettare lei. */
const ORDINE: readonly Parte[] = ["hardcore", "novita", "normale", "dati"];

scelta.addEventListener("change", async () => {
  const file = scelta.files?.[0];
  if (!file) return;
  fatto.hidden = true;
  scelta.disabled = true;
  const inizio = performance.now();
  const secondi = () => (performance.now() - inizio) / 1000;
  const fatte = new Map<Parte, Rapporto>();
  const aperti = new Set<Worker>();
  const avanza = () => mostra(`Controllo in corso: ${fatte.size} parti su ${PARTI.length}, ${secondi().toFixed(0)} secondi. Non chiudere la pagina.`);
  avanza();
  const orologio = setInterval(avanza, 1000);
  try {
    const coda = [...ORDINE];
    await Promise.all(Array.from({ length: INSIEME }, async () => {
      for (let parte = coda.shift(); parte; parte = coda.shift()) fatte.set(parte, await faiParte(file, parte, aperti));
    }));
    rapporto = unisciParti(PARTI.map((parte) => fatte.get(parte)!), secondi());
    testo.value = rapporto.testo;
    fatto.hidden = false;
    finito(rapporto.errori ? `Fatto. ${rapporto.errori} controlli non sono passati: il rapporto dice quali.` : "Fatto: la ROM si legge bene.");
  } catch (e) {
    const errori: Record<string, string> = it.errori;
    const codice = e instanceof Interrotto ? e.codice : null;
    finito((codice && errori[codice]) || `Qualcosa non ha funzionato: ${e instanceof Error ? e.message : e}`);
  } finally {
    clearInterval(orologio);
    for (const lavoro of aperti) lavoro.terminate();
  }
});

copia.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(testo.value);
  } catch {
    testo.select();
    document.execCommand("copy");
  }
  copia.textContent = "Copiato!";
});

salva.addEventListener("click", () => {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([testo.value], { type: "text/plain" }));
  link.download = `rapporto-${rapporto!.gioco}.txt`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
});
