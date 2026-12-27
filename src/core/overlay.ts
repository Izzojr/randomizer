// Parti di codice che il gioco carica solo quando servono. La tabella ha 32 byte per voce, con il numero dell'overlay in testa.
import { leggi, scriviU32, u32, type Byte } from "./binario.ts";
import { apriBlz, chiudiBlz } from "./compressione.ts";
import { ErroreRom } from "./errori.ts";
import { leggiFile, type Rom } from "./nds.ts";
import { margine, type Pezzo } from "./patch.ts";

export async function voceOverlay(rom: Rom, numero: number): Promise<{ inizio: number; voce: Byte }> {
  const inizio = u32(rom.intestazione, 0x50) + numero * 32;
  const voce = await leggi(rom.blob, inizio, inizio + 32);
  if (numero * 32 + 32 > u32(rom.intestazione, 0x54) || u32(voce, 0) !== numero) {
    throw new ErroreRom("formato_inatteso", `Overlay ${numero} assente.`);
  }
  return { inizio, voce };
}

export const overlayCompresso = (voce: Uint8Array) => (voce[31]! & 1) === 1;
export const idFile = (voce: Uint8Array) => u32(voce, 24);

/** Nella tabella degli overlay, il bit 0 dell'ultimo byte dice al gioco di decomprimere il file. */
export function voceNonCompressa(voce: Uint8Array): Byte {
  const nuova = voce.slice() as Byte;
  nuova[31] = voce[31]! & ~1;
  return nuova;
}
/** La stessa voce con la nuova lunghezza del file compresso. */
export function voceCompressa(voce: Uint8Array, lunghezza: number): Byte {
  const nuova = voce.slice() as Byte;
  scriviU32(nuova, 28, lunghezza | voce[31]! << 24);
  return nuova;
}

/**
 * Cambia il codice di un overlay senza spostarlo. Null se `cambia` non trova quello che cerca o se il
 * risultato, ricompresso, non entra più al suo posto. `fatte`: modifiche già pronte, da cui ripartire.
 */
export async function cambiaOverlay(
  rom: Rom, numero: number, cambia: (codice: Byte) => Byte | null,
  fatte?: { modifiche: ReadonlyMap<number, Byte>; altri: readonly Pezzo[] },
): Promise<{ id: number; dati: Byte; voce: Pezzo } | null> {
  const { inizio, voce: originale } = await voceOverlay(rom, numero);
  const voce = fatte?.altri.find((p) => p.inizio === inizio)?.dati ?? originale;
  const id = idFile(voce);
  const { inizio: da, fine } = rom.fat[id]!;
  const vecchio = fatte?.modifiche.get(id) ?? await leggiFile(rom, id);
  const compresso = overlayCompresso(voce);
  const nuovo = cambia(compresso ? apriBlz(vecchio) : vecchio.slice());
  if (!nuovo) return null;
  const dati = compresso ? chiudiBlz(nuovo) : nuovo;
  if (dati.length > fine - da + await margine(rom, fine)) return null;
  return { id, dati, voce: { inizio, dati: compresso ? voceCompressa(voce, dati.length) : voce } };
}
