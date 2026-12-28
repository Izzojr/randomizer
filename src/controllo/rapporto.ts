// Controlla una ROM vera direttamente nel browser e scrive un rapporto di solo testo.
// Serve a chi non può usare `npm run serata`, per esempio da un telefono.
// Le parti non dipendono l'una dall'altra: la pagina le fa andare insieme, così si aspetta solo la più lunga.
import { uguali } from "../core/binario.ts";
import { ErroreRom } from "../core/errori.ts";
import { ispeziona } from "../core/ispezione.ts";
import { apriNarc, salvaNarc } from "../core/narc.ts";
import { idDi, leggiFile } from "../core/nds.ts";
import { generaRom } from "../random/genera.ts";
import { codiceDa, DIFFICOLTA, PREDEFINITE, type Difficolta, type Opzioni } from "../random/opzioni.ts";
import { controllaFormati } from "./formati.ts";
import { controllaNovita } from "./novita.ts";
import { studiaPalestre } from "./palestre.ts";

export interface Rapporto { gioco: string; testo: string; errori: number; avvisi: number }
/** La prima parte apre anche il rapporto. Le partite di prova sono sempre le stesse, così due rapporti si possono confrontare. */
export const PARTI = ["dati", "normale", "hardcore", "novita"] as const;
export type Parte = (typeof PARTI)[number];

const messaggio = (e: unknown) => (e instanceof ErroreRom ? `${e.codice}: ${e.message}` : String(e));

export async function scriviParte(file: Blob, parte: Parte): Promise<Rapporto> {
  const righe: string[] = [];
  let errori = 0, avvisi = 0;
  const nota = (testo: string) => { righe.push(testo); };
  const verifica = (nome: string, ok: boolean, dettaglio = "", facoltativa = false) => {
    if (!ok) facoltativa ? avvisi++ : errori++;
    nota(`${ok ? "OK    " : facoltativa ? "AVVISO" : "ERRORE"} ${nome}${dettaglio ? ` (${dettaglio})` : ""}`);
  };
  /** Un controllo che si interrompe non deve fermare gli altri. */
  const sezione = async (titolo: string, controlli: () => Promise<void>) => {
    const posto = righe.push("") - 1;
    const inizio = performance.now();
    try {
      await controlli();
    } catch (e) {
      verifica(titolo, false, messaggio(e));
    }
    righe[posto] = `\n${titolo} [${((performance.now() - inizio) / 1000).toFixed(1)} s]`;
  };

  const { rom, profilo, archivi, originale } = await ispeziona(file);
  let regali = 0;
  const partita = (difficolta: Difficolta) => sezione(`Partita di prova: ${difficolta}`, async () => {
    const opzioni: Opzioni = { ...PREDEFINITE, ...DIFFICOLTA[difficolta], starter: "equilibrati", regali: true, seme: "0000C0DE" };
    const nuova = await generaRom(file, opzioni);
    const riletta = await ispeziona(nuova.rom);
    verifica(`Creata e riletta: ${codiceDa(opzioni)}`, riletta.profilo.codice === profilo.codice, `${nuova.rom.size} byte`);
    regali = nuova.riepilogo.regali.length;
    verifica("Regali dopo le palestre", regali === 4, `${regali} su 4`, true);
  });
  const prove: Record<Parte, () => Promise<void>> = {
    dati: async () => {
      nota(`Poké-Forge, rapporto di controllo\n${profilo.nome} [${rom.codice}], ${rom.fat.length} file, ${rom.blob.size} byte`);
      if (!originale) nota("ATTENZIONE: questa ROM è già stata modificata. Per un controllo completo serve quella originale.");
      verifica("CRC dell'intestazione", rom.crcValido);
      await sezione("Archivi", async () => {
        for (const { nome, percorso, numeroFile } of archivi) {
          const dati = await leggiFile(rom, idDi(rom, percorso));
          verifica(`${percorso} ${nome}: ${numeroFile} elementi, riscrittura identica`, uguali(salvaNarc(apriNarc(dati)), dati));
        }
      });
      await sezione("Dati di gioco", () => controllaFormati(rom, profilo, verifica, nota));
    },
    normale: () => partita("normale"),
    hardcore: async () => {
      await partita("hardcore");
      // Se i regali non entrano, serve vedere come sono fatte le palestre di quella versione.
      if (regali < 4 && profilo.generazione === 5) {
        await sezione("Palestre e regali", async () => { for (const riga of await studiaPalestre(rom, profilo)) nota(riga); });
      }
    },
    novita: () => sezione("Novità", () => controllaNovita(file, verifica, nota)),
  };
  await prove[parte]();
  return { gioco: rom.codice, testo: righe.join("\n"), errori, avvisi };
}

/** Mette in fila le parti; `secondi`: quanto si è aspettato in tutto. */
export function unisciParti(parti: readonly Rapporto[], secondi: number): Rapporto {
  const somma = (quale: "errori" | "avvisi") => parti.reduce((t, p) => t + p[quale], 0);
  const [errori, avvisi] = [somma("errori"), somma("avvisi")];
  const testo = `${parti.map((p) => p.testo).join("\n")}\n\nFine: ${errori} errori, ${avvisi} avvisi, in ${secondi.toFixed(0)} secondi.\n`;
  return { gioco: parti[0]!.gioco, testo, errori, avvisi };
}

/** Il rapporto intero, una parte dopo l'altra: per i test e per chi lo scrive senza la pagina. */
export async function scriviRapporto(file: Blob): Promise<Rapporto> {
  const inizio = performance.now();
  const fatte: Rapporto[] = [];
  for (const parte of PARTI) fatte.push(await scriviParte(file, parte));
  return unisciParti(fatte, (performance.now() - inizio) / 1000);
}
