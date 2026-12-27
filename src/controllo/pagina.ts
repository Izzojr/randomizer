import it from "../i18n/it.json";
import type { Messaggio } from "./lavoro.ts";
import Lavoro from "./lavoro.ts?worker&inline";
import type { Rapporto } from "./rapporto.ts";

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

scelta.addEventListener("change", () => {
  const file = scelta.files?.[0];
  if (!file) return;
  fatto.hidden = true;
  scelta.disabled = true;
  const lavoro = new Lavoro();
  lavoro.onmessage = ({ data }: MessageEvent<Messaggio>) => {
    if ("passo" in data) return mostra(`${data.passo}… Può servire qualche minuto: non chiudere la pagina.`);
    lavoro.terminate();
    if ("errore" in data) {
      const errori: Record<string, string> = it.errori;
      return finito((data.codice && errori[data.codice]) || `Qualcosa non ha funzionato: ${data.errore}`);
    }
    rapporto = data.rapporto;
    testo.value = rapporto.testo;
    fatto.hidden = false;
    finito(rapporto.errori ? `Fatto. ${rapporto.errori} controlli non sono passati: il rapporto dice quali.` : "Fatto: la ROM si legge bene.");
  };
  lavoro.onerror = (e) => { lavoro.terminate(); finito(`Qualcosa non ha funzionato: ${e.message}`); };
  lavoro.postMessage(file);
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
