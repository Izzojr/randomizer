import { leggi, u16, u32, type Byte } from "./binario.ts";
import { apriBlz, chiudiBlzEsatto } from "./compressione.ts";
import type { Rom } from "./nds.ts";
import type { Pezzo } from "./patch.ts";

/** Il codice principale del gioco (ARM9) e la sua posizione nella ROM. Gli indirizzi partono da `BASE`. */
export const BASE = 0x02000000;
export interface Codice {
  inizio: number;
  /** Sempre decompresso. */
  dati: Byte;
  /** Byte che occupa nella ROM. */
  lungo: number;
  compresso: boolean;
}
export async function leggiCodice(rom: Rom): Promise<Codice> {
  const inizio = u32(rom.intestazione, 0x20);
  const lungo = u32(rom.intestazione, 0x2c);
  const dati = await leggi(rom.blob, inizio, inizio + lungo);
  const compresso = sembraCompresso(dati);
  return { inizio, lungo, compresso, dati: compresso ? apriBlz(dati) : dati };
}

/** Parte che la cartuccia legge in modo protetto: non è mai compressa e non si tocca. */
export const PROTETTA = 0x4000;
/** In HeartGold e SoulSilver il codice finisce con la coda di BLZ, che descrive quasi tutto il file. */
function sembraCompresso(dati: Uint8Array): boolean {
  const n = dati.length;
  if (n <= PROTETTA) return false;
  const compressi = u16(dati, n - 8) | dati[n - 6]! << 16;
  const [coda, extra] = [dati[n - 5]!, u32(dati, n - 4)];
  return coda >= 8 && coda <= 40 && extra > 0 && extra < n * 4 && compressi <= n - PROTETTA && compressi >= n * 0.8;
}

/**
 * Modifiche al codice pronte per la ROM: i pezzi hanno la posizione che avrebbero se il codice non fosse compresso.
 * Se lo è, si ricomprime tutto alla stessa lunghezza; null se non ci sta.
 */
export function chiudiCodice({ inizio, dati, lungo, compresso }: Codice, pezzi: readonly Pezzo[]): Pezzo[] | null {
  if (!compresso || pezzi.length === 0) return [...pezzi];
  const nuovo = dati.slice();
  for (const p of pezzi) nuovo.set(p.dati, p.inizio - inizio);
  const chiuso = chiudiBlzEsatto(nuovo, lungo, PROTETTA);
  return chiuso && [{ inizio, dati: chiuso }];
}
