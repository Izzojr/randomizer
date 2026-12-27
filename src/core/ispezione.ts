import { METODO } from "../dati/specie.ts";
import { riconosci, type NomeArchivio, type Profilo } from "../giochi/profili.ts";
import { u16 } from "./binario.ts";
import { apriNarc, type Narc } from "./narc.ts";
import { apriRom, idDi, leggiFile, type Rom } from "./nds.ts";

export interface Ispezione {
  rom: Rom;
  profilo: Profilo;
  archivi: { nome: NomeArchivio; percorso: string; numeroFile: number }[];
  /** Falso se la ROM è già passata da un altro strumento: le istruzioni non saprebbero dire cosa è cambiato prima. */
  originale: boolean;
}

/** Tutti i randomizer che tolgono gli scambi cambiano Kadabra, che nel gioco evolve solo così. */
const KADABRA = 64;
const evolveConLoScambio = (evoluzioni: Narc) => {
  const dati = evoluzioni.file[KADABRA];
  return dati === undefined || dati.length < 2 || u16(dati, 0) === METODO.scambio;
};

/** Riconosce il gioco e controlla che ogni archivio previsto esista e si legga. */
export async function ispeziona(blob: Blob): Promise<Ispezione> {
  const rom = await apriRom(blob);
  const profilo = riconosci(rom);
  const archivi: Ispezione["archivi"] = [];
  let originale = rom.crcValido;
  for (const [nome, percorso] of Object.entries(profilo.archivi) as [NomeArchivio, string][]) {
    const narc = apriNarc(await leggiFile(rom, idDi(rom, percorso)));
    if (nome === "evoluzioni") originale &&= evolveConLoScambio(narc);
    archivi.push({ nome, percorso, numeroFile: narc.file.length });
  }
  return { rom, profilo, archivi, originale };
}
