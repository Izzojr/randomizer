// Dove si trova ogni zona di incontri in Diamante, Perla e Platino: la tabella delle mappe sta nel codice.
import { u16 } from "../core/binario.ts";
import type { Narc } from "../core/narc.ts";
import type { ProfiloQuarta } from "../giochi/profili.ts";

const DIM_MAPPA = 24;
const [POS_SELVATICI, POS_LUOGO] = [14, 18];
const NESSUNA = 0xffff;
/** Nell'elenco delle mappe ogni nome occupa 16 byte. */
const DIM_NOME = 16;

/** Come `luoghiDelleZone`; vuoto se la tabella non è dove dovrebbe. */
export function luoghiQuarta(
  codice: Uint8Array, elenco: Uint8Array, { mappe, zone }: Pick<ProfiloQuarta, "mappe" | "zone">,
): Map<number, number[]> {
  const quante = Math.floor(elenco.length / DIM_NOME);
  const trovati = new Map<number, number[]>();
  if (quante === 0 || mappe.tabella + quante * DIM_MAPPA > codice.length) return trovati;
  for (let i = 0; i < quante; i++) {
    const pos = mappe.tabella + i * DIM_MAPPA;
    const zona = u16(codice, pos + POS_SELVATICI);
    if (zona === NESSUNA) continue;
    if (zona >= zone.quante) return new Map();
    const luogo = mappe.byteNome === 1 ? codice[pos + POS_LUOGO]! : u16(codice, pos + POS_LUOGO);
    const suoi = trovati.get(zona) ?? [];
    if (!suoi.includes(luogo)) trovati.set(zona, [...suoi, luogo]);
  }
  return trovati;
}

/** Vero se le zone sono quelle previste: numero giusto e livelli credibili dove li conosciamo. */
export function zonePreviste(selvatici: Narc, zone: ProfiloQuarta["zone"]): boolean {
  return selvatici.file.length === zone.quante && zone.riscontri.every(([zona, minimo, massimo]) => {
    const livello = selvatici.file[zona]?.[4] ?? 0; // primo posto nell'erba
    return livello >= minimo && livello <= massimo;
  });
}
