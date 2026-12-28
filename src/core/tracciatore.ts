// Legge del codice Thumb un'istruzione alla volta e segue che cosa c'è in ogni registro, senza eseguirlo: serve a sapere con
// quali valori il gioco chiama le sue funzioni e in che posto tiene i dati, anche se cambiano registri e distanze.
import { u16, u32 } from "./binario.ts";
import { arrivoDi, type Chiamata } from "./thumb.ts";

/** Un punto di partenza con un nome, più una distanza. Senza nome è un numero e basta; "a&b<<1" è la somma di due valori. */
export interface Valore { base: string; n: number }
export interface ChiamataLetta extends Chiamata { valori: readonly [Valore, Valore, Valore, Valore] }
/** Una lettura dalla memoria: quanti byte, e a che distanza da che cosa. */
export interface Lettura { pos: number; dove: Valore; byte: 1 | 2 | 4 }

/** Il nome di ciò che si legge da un indirizzo, per esempio "[client+288:4]". */
export const letto = (dove: Valore, byte: number) => `[${dove.base}+${dove.n}:${byte}]`;
/** Il nome della risposta della chiamata che sta in quel punto. */
export const risposta = (pos: number) => `risposta ${pos}`;

const [SP, LR, PC] = [13, 14, 15];
/**
 * `entrata`: che cosa c'è in r0-r3 all'inizio. Si legge tutto in fila, come è scritto. Dove la funzione finisce prima del tempo,
 * ciò che viene dopo è l'altro ramo dell'ultimo salto: si riparte dai registri di quel momento.
 */
export function traccia(
  codice: Uint8Array, da: number, a: number, entrata: readonly string[],
): { chiamate: ChiamataLetta[]; letture: Lettura[] } {
  let ignoti = 0;
  const ignoto = (): Valore => ({ base: `? ${ignoti++}`, n: 0 });
  const numero = (n: number): Valore => ({ base: "", n: n >>> 0 });
  const r: Valore[] = Array.from({ length: 16 }, (_, i) => (i < entrata.length ? { base: entrata[i]!, n: 0 } : i === SP ? { base: "pila", n: 0 } : ignoto()));
  let alSalto: Valore[] | null = null;
  const pila = new Map<string, Valore>();
  const chiamate: ChiamataLetta[] = [];
  const letture: Lettura[] = [];
  const somma = (x: Valore, y: Valore): Valore => {
    if (x.base === "") return { base: y.base, n: y.base ? y.n + (x.n | 0) : (x.n + y.n) >>> 0 };
    if (y.base === "") return { base: x.base, n: x.n + (y.n | 0) };
    return { base: [x.base, y.base].sort().join("&"), n: x.n + y.n };
  };
  /** Spostare a sinistra e poi a destra di 16 o 24 bit accorcia un numero: qui il valore resta quello. */
  const sposta = (v: Valore, tipo: number, imm: number): Valore => {
    if (v.base === "") return numero(tipo === 0 ? v.n << imm : tipo === 1 ? v.n >>> (imm || 32) : (v.n | 0) >> (imm || 31));
    if (tipo === 0 && imm === 0) return v;
    if (tipo === 0 && v.n === 0) return { base: `${v.base}<<${imm}`, n: 0 };
    return tipo === 1 && imm >= 16 && v.base.endsWith(`<<${imm}`) ? { base: v.base.slice(0, -4), n: 0 } : ignoto();
  };
  const meno = (x: Valore, n: number): Valore => (x.base ? { base: x.base, n: x.n - n } : numero(x.n - n));
  const carica = (pos: number, dove: Valore, byte: 1 | 2 | 4): Valore => {
    letture.push({ pos, dove, byte });
    return (dove.base === "pila" && byte === 4 ? pila.get(letto(dove, 4)) : undefined) ?? { base: letto(dove, byte), n: 0 };
  };
  const salva = (dove: Valore, cosa: Valore) => { if (dove.base === "pila") pila.set(letto(dove, 4), cosa); };

  for (let pos = da; pos + 2 <= Math.min(a, codice.length); pos += 2) {
    const x = u16(codice, pos);
    const [d, m, terzo, basso, imm5, imm8] = [x & 7, x >> 3 & 7, x >> 6 & 7, x >> 8 & 7, x >> 6 & 31, x & 255];
    const tipo = x >> 11;
    if (tipo === 0b11110 && pos + 4 <= codice.length && [0x1d, 0x1f].includes(codice[pos + 3]! >> 3)) {
      const arm = codice[pos + 3]! >> 3 === 0x1d;
      const arrivo = arrivoDi(codice, pos);
      chiamate.push({ pos, arrivo: arm ? arrivo & ~3 : arrivo, arm, valori: [r[0]!, r[1]!, r[2]!, r[3]!] });
      r[0] = { base: risposta(pos), n: 0 };
      for (const i of [1, 2, 3, 12, LR]) r[i] = ignoto();
      pos += 2;
    } else if (tipo <= 2) r[d] = sposta(r[m]!, tipo, imm5);
    else if (tipo === 3) {
      const altro = x & 0x400 ? numero(terzo) : r[terzo]!;
      r[d] = x & 0x200 ? (altro.base ? ignoto() : meno(r[m]!, altro.n)) : somma(r[m]!, altro);
    } else if (tipo === 4) r[basso] = numero(imm8);
    else if (tipo === 6) r[basso] = somma(r[basso]!, numero(imm8));
    else if (tipo === 7) r[basso] = meno(r[basso]!, imm8);
    else if (x >> 10 === 0x10) {
      // Confronti e prove non cambiano nessun registro.
      if (![8, 10, 11].includes(x >> 6 & 15)) r[d] = ignoto();
    } else if (x >> 10 === 0x11) {
      const [alto, da2] = [d | x >> 4 & 8, x >> 3 & 15];
      const v = da2 === PC ? ignoto() : r[da2]!;
      if ((x >> 8 & 3) === 2) r[alto] = v;
      else if ((x >> 8 & 3) === 0) r[alto] = somma(r[alto]!, v);
    } else if (tipo === 9) {
      const dove = ((pos + 4) & ~3) + imm8 * 4;
      r[basso] = dove + 4 <= codice.length ? numero(u32(codice, dove)) : ignoto();
    } else if (x >> 12 === 5) {
      const [dove, quale] = [somma(r[m]!, r[terzo]!), x >> 9 & 7];
      if (quale === 0) salva(dove, r[d]!);
      else if (quale > 2) r[d] = carica(pos, dove, quale === 4 ? 4 : quale === 5 || quale === 7 ? 2 : 1);
    } else if (x >> 13 === 3 || x >> 12 === 8) {
      const byte = x >> 12 === 8 ? 2 : x & 0x1000 ? 1 : 4;
      const dove = somma(r[m]!, numero(imm5 * byte));
      if (x & 0x800) r[d] = carica(pos, dove, byte);
      else if (byte === 4) salva(dove, r[d]!);
    } else if (x >> 12 === 9) {
      const dove = somma(r[SP]!, numero(imm8 * 4));
      if (x & 0x800) r[basso] = carica(pos, dove, 4);
      else salva(dove, r[basso]!);
    } else if (x >> 12 === 10) r[basso] = x & 0x800 ? somma(r[SP]!, numero(imm8 * 4)) : ignoto();
    // La pila si riprende solo per uscire: chi legge in fila non deve accorgersene.
    else if (x >> 8 === 0xb0) r[SP] = { base: "pila", n: r[SP]!.n - (x & 0x80 ? (x & 127) * 4 : 0) };
    else if (x >> 9 === 0x5a) {
      let quanti = x >> 8 & 1;
      for (let i = 0; i < 8; i++) quanti += x >> i & 1;
      r[SP] = { base: "pila", n: r[SP]!.n - quanti * 4 };
    }
    else if (x >> 12 === 13 && (x >> 8 & 15) < 14) alSalto = [...r];
    else if ((x >> 8 === 0xbd || x === 0x4770) && alSalto) for (let i = 0; i < 16; i++) r[i] = alSalto[i]!;
  }
  return { chiamate, letture };
}
