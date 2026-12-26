// Dove si trova ogni zona di incontri. Struttura della tabella delle mappe dalla decompilazione pokebw2
// (GPL-3.0): https://github.com/fuddlesworth/pokebw2
import { u16 } from "../core/binario.ts";

const DIM_MAPPA = 48;
const POS_SELVATICI = 20;
const POS_LUOGO = 26;

/**
 * Per ogni file degli incontri, i luoghi (numeri nell'elenco dei nomi) le cui mappe lo usano.
 * `bit`: quanti bit bassi contengono il numero del file; tutti a 1 vuol dire nessun incontro.
 */
export function luoghiDelleZone(mappe: Uint8Array, bit: number): Map<number, number[]> {
  const nessuno = 2 ** bit - 1;
  const zone = new Map<number, number[]>();
  for (let pos = 0; pos + DIM_MAPPA <= mappe.length; pos += DIM_MAPPA) {
    const zona = u16(mappe, pos + POS_SELVATICI) & nessuno;
    if (zona === nessuno) continue;
    const luogo = u16(mappe, pos + POS_LUOGO) & 0x3ff;
    const suoi = zone.get(zona) ?? [];
    if (!suoi.includes(luogo)) zone.set(zona, [...suoi, luogo]);
  }
  return zone;
}
