import { scriviU16, scriviU32, type Byte } from "../core/binario.ts";

/** Scrive comandi e argomenti di uno script; i salti si completano quando si conosce l'arrivo. */
export class Script {
  readonly byte: number[] = [];
  private readonly inizio: number;
  /** `inizio`: posizione del blocco nel file. */
  constructor(inizio: number) { this.inizio = inizio; }
  get qui() { return this.inizio + this.byte.length; }
  comando(...parole: number[]) { for (const p of parole) this.byte.push(p & 255, p >> 8); }
  ottetto(b: number) { this.byte.push(b); }
  numero(n: number) { for (let k = 0; k < 4; k++) this.byte.push((n >> (k * 8)) & 255); }
  /** Lascia il posto per un salto e restituisce la funzione che lo completa. */
  salto(): (arrivo: number) => void {
    const pos = this.byte.length;
    this.numero(0);
    return (arrivo) => {
      const distanza = arrivo - (this.inizio + pos + 4);
      for (let k = 0; k < 4; k++) this.byte[pos + k] = (distanza >> (k * 8)) & 255;
    };
  }
}

/** Mette il blocco in fondo al file e scrive in `pos` il salto che ci porta. */
export function devia(script: Byte, pos: number, comandoSalto: number, blocco: Script): Byte {
  const nuovo = new Uint8Array(script.length + blocco.byte.length);
  nuovo.set(script);
  nuovo.set(blocco.byte, script.length);
  scriviU16(nuovo, pos, comandoSalto);
  scriviU32(nuovo, pos + 2, script.length - (pos + 6));
  return nuovo;
}
