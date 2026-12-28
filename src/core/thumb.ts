// Il codice dei giochi DS è quasi tutto in istruzioni Thumb da due byte. Qui si riconosce una funzione dalla sua forma,
// così la stessa modifica vale in ogni lingua anche se la posizione cambia.
import { u16, type Byte } from "./binario.ts";

/** Un modello è scritto come byte esadecimali; `..` vale qualunque byte, `BL` una chiamata (4 byte). */
export type Modello = readonly (number | null | "f" | "8")[];
export const modello = (testo: string): Modello => testo.trim().split(/\s+/).flatMap<number | null | "f" | "8">((t) => (
  t === "BL" ? [null, "f", null, "8"] : t === ".." ? [null] : [parseInt(t, 16)]));

/** Le due metà di una chiamata si riconoscono dai cinque bit alti: 11110 e 11111. */
const combacia = (byte: number, atteso: Modello[number]) => (
  atteso === null || (atteso === "f" ? byte >> 3 === 0x1e : atteso === "8" ? byte >> 3 === 0x1f : byte === atteso));
export const combaciaQui = (codice: Uint8Array, pos: number, m: Modello) => (
  pos >= 0 && pos + m.length <= codice.length && m.every((atteso, k) => combacia(codice[pos + k]!, atteso)));

/** Tutte le posizioni pari in cui il codice ha quella forma. */
export function trovaTutti(codice: Uint8Array, m: Modello): number[] {
  const trovati: number[] = [];
  const primo = m.findIndex((x) => typeof x === "number");
  for (let i = 0; i + m.length <= codice.length; i += 2) {
    if ((primo < 0 || codice[i + primo] === m[primo]) && combaciaQui(codice, i, m)) trovati.push(i);
  }
  return trovati;
}
/** L'unica posizione; -1 se non c'è o se ce n'è più di una: allora non si sa quale sia quella giusta. */
export function trovaUno(codice: Uint8Array, m: Modello): number {
  const trovati = trovaTutti(codice, m);
  return trovati.length === 1 ? trovati[0]! : -1;
}

/** Dove salta la chiamata che sta in `pos`, contando dall'inizio dello stesso codice. */
export function arrivoDi(codice: Uint8Array, pos: number): number {
  const [alta, bassa] = [u16(codice, pos) & 0x7ff, u16(codice, pos + 2) & 0x7ff];
  return pos + 4 + (((alta << 21) >> 9) | (bassa << 1));
}
/** Una chiamata da `pos` ad `arrivo`. */
export function chiama(pos: number, arrivo: number): Byte {
  const salto = arrivo - pos - 4;
  const [alta, bassa] = [0xf000 | ((salto >> 12) & 0x7ff), 0xf800 | ((salto >> 1) & 0x7ff)];
  return new Uint8Array([alta & 0xff, alta >> 8, bassa & 0xff, bassa >> 8]);
}
/** Una chiamata a una funzione scritta con istruzioni da quattro byte (ARM): si parte da un multiplo di quattro. */
export function chiamaArm(pos: number, arrivo: number): Byte {
  const salto = arrivo - ((pos + 4) & ~3);
  const [alta, bassa] = [0xf000 | ((salto >> 12) & 0x7ff), 0xe800 | ((salto >> 1) & 0x7fe)];
  return new Uint8Array([alta & 0xff, alta >> 8, bassa & 0xff, bassa >> 8]);
}

export interface Chiamata { pos: number; arrivo: number; arm: boolean }
/** Tutte le chiamate tra due posizioni, nell'ordine in cui sono scritte. */
export function chiamateTra(codice: Uint8Array, da: number, a: number): Chiamata[] {
  const trovate: Chiamata[] = [];
  for (let pos = da; pos + 4 <= Math.min(a, codice.length); pos += 2) {
    if (codice[pos + 1]! >> 3 !== 0x1e) continue;
    const seconda = codice[pos + 3]! >> 3;
    if (seconda !== 0x1f && seconda !== 0x1d) continue;
    const arm = seconda === 0x1d;
    const arrivo = arrivoDi(codice, pos);
    trovate.push({ pos, arrivo: arm ? arrivo & ~3 : arrivo, arm });
    pos += 2;
  }
  return trovate;
}
