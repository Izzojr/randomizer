import { riconosci, type NomeArchivio, type Profilo } from "../giochi/profili.ts";
import { apriNarc } from "./narc.ts";
import { apriRom, idDi, leggiFile, type Rom } from "./nds.ts";

export interface Ispezione {
  rom: Rom;
  profilo: Profilo;
  archivi: { nome: NomeArchivio; percorso: string; numeroFile: number }[];
}

/** Riconosce il gioco e controlla che ogni archivio previsto esista e si legga. */
export async function ispeziona(blob: Blob): Promise<Ispezione> {
  const rom = await apriRom(blob);
  const profilo = riconosci(rom);
  const archivi: Ispezione["archivi"] = [];
  for (const [nome, percorso] of Object.entries(profilo.archivi) as [NomeArchivio, string][]) {
    const narc = apriNarc(await leggiFile(rom, idDi(rom, percorso)));
    archivi.push({ nome, percorso, numeroFile: narc.file.length });
  }
  return { rom, profilo, archivi };
}
