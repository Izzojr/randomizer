// La tabella delle mappe della quarta generazione, che sta nel codice: per ogni mappa dice zona di incontri, script,
// testi e luogo. Tra Sinnoh e Johto cambia l'ordine dei dati.
import { u16 } from "../core/binario.ts";
import type { Narc } from "../core/narc.ts";
import type { ProfiloQuarta, Regione } from "../giochi/profili.ts";

const DIM_MAPPA = 24;
const FORMA: Record<Regione, { zona: number; nessuna: number; script: number; testo: number; luogo: number; livello: number }> = {
  // `livello`: dove si trova, nei dati di una zona, quello del primo posto nell'erba.
  sinnoh: { zona: 14, nessuna: 0xffff, script: 4, testo: 8, luogo: 18, livello: 4 },
  johto: { zona: 0, nessuna: 0xff, script: 6, testo: 10, luogo: 18, livello: 8 },
};
/** Nell'elenco delle mappe ogni nome occupa 16 byte. */
const DIM_NOME = 16;

/** Una mappa del gioco; `zona` è null se non ci sono Pokémon selvatici. */
export interface Mappa { zona: number | null; script: number; testo: number; luogo: number }

/** Tutte le mappe, nell'ordine del gioco; vuoto se la tabella non è dove dovrebbe. */
export function leggiMappe(
  codice: Uint8Array, elenco: Uint8Array, { mappe, zone, regione }: Pick<ProfiloQuarta, "mappe" | "zone" | "regione">,
): Mappa[] {
  const quante = Math.floor(elenco.length / DIM_NOME);
  const forma = FORMA[regione];
  if (quante === 0 || mappe.tabella + quante * DIM_MAPPA > codice.length) return [];
  const trovate: Mappa[] = [];
  for (let pos = mappe.tabella; trovate.length < quante; pos += DIM_MAPPA) {
    const numero = regione === "johto" ? codice[pos + forma.zona]! : u16(codice, pos + forma.zona);
    const zona = numero === forma.nessuna ? null : numero;
    if (zona !== null && zona >= zone.quante) return [];
    trovate.push({
      zona, script: u16(codice, pos + forma.script), testo: u16(codice, pos + forma.testo),
      luogo: mappe.byteNome === 1 ? codice[pos + forma.luogo]! : u16(codice, pos + forma.luogo),
    });
  }
  return trovate;
}

/** Luoghi di ogni zona di incontri, come `luoghiDelleZone`. */
export function luoghiQuarta(mappe: readonly Mappa[]): Map<number, number[]> {
  const trovati = new Map<number, number[]>();
  for (const { zona, luogo } of mappe) {
    if (zona === null) continue;
    const suoi = trovati.get(zona) ?? [];
    if (!suoi.includes(luogo)) trovati.set(zona, [...suoi, luogo]);
  }
  return trovati;
}

/** File di testo usato da uno script; null se la tabella non lo dice o dà più risposte. */
export function testoDelloScript(mappe: readonly Mappa[], script: number): number | null {
  const trovati = new Set(mappe.filter((m) => m.script === script).map((m) => m.testo));
  return trovati.size === 1 ? [...trovati][0]! : null;
}

/** Vero se le zone sono quelle previste: numero giusto e livelli credibili dove li conosciamo. */
export function zonePreviste(selvatici: Narc, { zone, regione }: Pick<ProfiloQuarta, "zone" | "regione">): boolean {
  return selvatici.file.length === zone.quante && zone.riscontri.every(([zona, minimo, massimo]) => {
    const livello = selvatici.file[zona]?.[FORMA[regione].livello] ?? 0;
    return livello >= minimo && livello <= massimo;
  });
}
