import { leggi, u32, type Byte } from "./binario.ts";
import type { Rom } from "./nds.ts";

/** Il codice principale del gioco (ARM9) e la sua posizione nella ROM. Gli indirizzi partono da `BASE`. */
export const BASE = 0x02000000;
export async function leggiCodice(rom: Rom): Promise<{ inizio: number; dati: Byte }> {
  const inizio = u32(rom.intestazione, 0x20);
  return { inizio, dati: await leggi(rom.blob, inizio, inizio + u32(rom.intestazione, 0x2c)) };
}
