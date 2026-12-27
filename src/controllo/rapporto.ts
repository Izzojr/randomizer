// Controlla una ROM vera direttamente nel browser e scrive un rapporto di solo testo.
// Serve a chi non può usare `npm run serata`, per esempio da un telefono.
import { uguali } from "../core/binario.ts";
import { ErroreRom } from "../core/errori.ts";
import { ispeziona } from "../core/ispezione.ts";
import { apriNarc, salvaNarc } from "../core/narc.ts";
import { idDi, leggiFile } from "../core/nds.ts";
import { generaRom } from "../random/genera.ts";
import { codiceDa, DIFFICOLTA, PREDEFINITE, type Difficolta, type Opzioni } from "../random/opzioni.ts";
import { controllaFormati } from "./formati.ts";
import { studiaPalestre } from "./palestre.ts";

export interface Rapporto { gioco: string; testo: string; errori: number; avvisi: number }

const messaggio = (e: unknown) => (e instanceof ErroreRom ? `${e.codice}: ${e.message}` : String(e));
/** Le partite di prova: sempre le stesse, così due rapporti si possono confrontare. */
const PARTITE: Difficolta[] = ["normale", "hardcore"];

export async function scriviRapporto(file: Blob, passo: (testo: string) => Promise<void> | void = () => {}): Promise<Rapporto> {
  const righe: string[] = [];
  let errori = 0, avvisi = 0;
  const nota = (testo: string) => { righe.push(testo); };
  const verifica = (nome: string, ok: boolean, dettaglio = "", facoltativa = false) => {
    if (!ok) facoltativa ? avvisi++ : errori++;
    nota(`${ok ? "OK    " : facoltativa ? "AVVISO" : "ERRORE"} ${nome}${dettaglio ? ` (${dettaglio})` : ""}`);
  };
  /** Un controllo che si interrompe non deve fermare gli altri. */
  const parte = async (titolo: string, controlli: () => Promise<void>) => {
    await passo(titolo);
    nota(`\n${titolo}`);
    try {
      await controlli();
    } catch (e) {
      verifica(titolo, false, messaggio(e));
    }
  };

  await passo("Riconosco il gioco");
  const { rom, profilo, archivi } = await ispeziona(file);
  nota(`Poké-Forge, rapporto di controllo\n${profilo.nome} [${rom.codice}], ${rom.fat.length} file, ${rom.blob.size} byte`);
  verifica("CRC dell'intestazione", rom.crcValido);

  await parte("Archivi", async () => {
    for (const { nome, percorso, numeroFile } of archivi) {
      const dati = await leggiFile(rom, idDi(rom, percorso));
      verifica(`${percorso} ${nome}: ${numeroFile} elementi, riscrittura identica`, uguali(salvaNarc(apriNarc(dati)), dati));
    }
  });
  await parte("Dati di gioco", () => controllaFormati(rom, profilo, verifica, nota));

  for (const difficolta of PARTITE) {
    await parte(`Partita di prova: ${difficolta}`, async () => {
      const opzioni: Opzioni = { ...PREDEFINITE, ...DIFFICOLTA[difficolta], starter: "equilibrati", seme: "0000C0DE" };
      const nuova = await generaRom(file, opzioni);
      const riletta = await ispeziona(nuova.rom);
      verifica(`Creata e riletta: ${codiceDa(opzioni)}`, riletta.profilo.codice === profilo.codice, `${nuova.rom.size} byte`);
    });
  }
  if (profilo.generazione === 5 && !profilo.regali) {
    await parte("Palestre e regali", async () => { for (const riga of await studiaPalestre(rom, profilo)) nota(riga); });
  }
  nota(`\nFine: ${errori} errori, ${avvisi} avvisi.`);
  return { gioco: rom.codice, testo: righe.join("\n") + "\n", errori, avvisi };
}
