// Scrive codice Thumb da zero: ogni metodo aggiunge un'istruzione, i salti usano dei nomi e si risolvono alla fine.
import { scriviU16, type Byte } from "./binario.ts";
import { chiama, chiamaArm } from "./thumb.ts";

const CONDIZIONI = { uguale: 0, diverso: 1, riporto: 2, senzaRiporto: 3, negativo: 4, positivo: 5, oltre: 8, maggioreUguale: 10, minoreUguale: 13, nonOltre: 9, minore: 11 } as const;

export class Montatore {
  private readonly parole: number[] = [];
  private readonly posti = new Map<string, number>();
  private readonly daRisolvere: (() => void)[] = [];
  private readonly numeri: { pos: number; registro: number; valore: number }[] = [];
  private readonly inizio: number;
  /** `inizio`: posizione nel codice del gioco, per calcolare le chiamate. Deve essere un multiplo di quattro. */
  constructor(inizio: number) { this.inizio = inizio; }

  get lunghezza() { return this.parole.length * 2; }
  parola(...n: number[]) { this.parole.push(...n); return this; }
  /** Dà un nome a questo punto. */
  qui(nome: string) { this.posti.set(nome, this.lunghezza); return this; }
  posto(nome: string): number {
    const p = this.posti.get(nome);
    if (p === undefined) throw new Error(`Manca il punto "${nome}".`);
    return p;
  }

  metti(r: number, n: number) { return this.parola(0x2000 | r << 8 | n); }
  copia(a: number, da: number) { return this.parola(0x1c00 | da << 3 | a); }
  confronta(r: number, n: number) { return this.parola(0x2800 | r << 8 | n); }
  confrontaCon(a: number, b: number) { return this.parola(0x4280 | b << 3 | a); }
  aggiungi(r: number, n: number) { return this.parola(0x3000 | r << 8 | n); }
  togli(r: number, n: number) { return this.parola(0x3800 | r << 8 | n); }
  somma(a: number, b: number, c: number) { return this.parola(0x1800 | c << 6 | b << 3 | a); }
  sottrai(a: number, b: number, c: number) { return this.parola(0x1a00 | c << 6 | b << 3 | a); }
  sinistra(a: number, da: number, n: number) { return this.parola(n << 6 | da << 3 | a); }
  destra(a: number, da: number, n: number) { return this.parola(0x0800 | n << 6 | da << 3 | a); }
  /** Memoria: parole intere, a una distanza multipla di quattro. */
  leggi(r: number, base: number, distanza = 0) { return this.parola(0x6800 | distanza << 4 | base << 3 | r); }
  scrivi(r: number, base: number, distanza = 0) { return this.parola(0x6000 | distanza << 4 | base << 3 | r); }
  dallaPila(r: number, distanza: number) { return this.parola(0x9800 | r << 8 | distanza >> 2); }
  sullaPila(r: number, distanza: number) { return this.parola(0x9000 | r << 8 | distanza >> 2); }
  moltiplica(a: number, b: number) { return this.parola(0x4340 | b << 3 | a); }
  /** Posto in più sulla pila, in byte, e l'indirizzo di un suo punto. */
  allargaPila(byte: number) { return this.parola(0xb080 | byte >> 2); }
  restringiPila(byte: number) { return this.parola(0xb000 | byte >> 2); }
  indirizzoPila(r: number, distanza: number) { return this.parola(0xa800 | r << 8 | distanza >> 2); }
  /** Mette da parte i registri indicati (r0-r7) e, se serve, il punto di ritorno. */
  daParte(registri: number[], ritorno = true) { return this.parola(registri.reduce((x, r) => x | 1 << r, ritorno ? 0xb500 : 0xb400)); }
  /** Li riprende; con `ritorna` la funzione finisce qui. */
  riprendi(registri: number[], ritorna = true) { return this.parola(registri.reduce((x, r) => x | 1 << r, ritorna ? 0xbd00 : 0xbc00)); }

  salta(nome: string) {
    const pos = this.lunghezza;
    this.daRisolvere.push(() => {
      const d = this.posto(nome) - pos - 4;
      if (d < -2048 || d > 2046) throw new Error(`Salto troppo lungo verso "${nome}".`);
      this.parole[pos / 2] = 0xe000 | d >> 1 & 0x7ff;
    });
    return this.parola(0);
  }
  saltaSe(condizione: keyof typeof CONDIZIONI, nome: string) {
    const pos = this.lunghezza;
    this.daRisolvere.push(() => {
      const d = this.posto(nome) - pos - 4;
      if (d < -256 || d > 254) throw new Error(`Salto troppo lungo verso "${nome}".`);
      this.parole[pos / 2] = 0xd000 | CONDIZIONI[condizione] << 8 | d >> 1 & 0xff;
    });
    return this.parola(0);
  }
  /** Chiama una funzione del gioco; `arm` se è scritta con istruzioni da quattro byte. */
  chiama({ arrivo, arm }: { arrivo: number; arm: boolean }) {
    const qui = this.inizio + this.lunghezza;
    const dati = (arm ? chiamaArm : chiama)(qui, arrivo);
    return this.parola(dati[0]! | dati[1]! << 8, dati[2]! | dati[3]! << 8);
  }
  chiamaQui(nome: string) {
    const pos = this.lunghezza;
    this.daRisolvere.push(() => {
      const dati = chiama(pos, this.posto(nome));
      this.parole[pos / 2] = dati[0]! | dati[1]! << 8;
      this.parole[pos / 2 + 1] = dati[2]! | dati[3]! << 8;
    });
    return this.parola(0, 0);
  }
  /** Un numero grande: finisce in fondo al codice, e da lì si legge. */
  numero(registro: number, valore: number) {
    this.numeri.push({ pos: this.lunghezza, registro, valore });
    return this.parola(0);
  }
  /** Legge una parola che sta più avanti in questo stesso codice, in un posto con un nome. */
  leggiQui(registro: number, nome: string) {
    const pos = this.lunghezza;
    this.daRisolvere.push(() => { this.parole[pos / 2] = this.lettura(registro, pos, this.posto(nome)); });
    return this.parola(0);
  }
  /** L'indirizzo di un posto più avanti. */
  indirizzo(registro: number, nome: string) {
    const pos = this.lunghezza;
    this.daRisolvere.push(() => { this.parole[pos / 2] = 0xa000 | this.lettura(registro, pos, this.posto(nome)) & 0x7ff; });
    return this.parola(0);
  }
  private lettura(registro: number, pos: number, dove: number) {
    const d = dove - ((pos + 4) & ~3);
    if (d < 0 || d > 1020 || d % 4 !== 0) throw new Error("Numero fuori portata.");
    return 0x4800 | registro << 8 | d >> 2;
  }
  /** Una parola di quattro byte, allineata. */
  spazio(nome: string, valore = 0) {
    if (this.lunghezza % 4 !== 0) this.parola(0x46c0);
    return this.qui(nome).parola(valore & 0xffff, valore >>> 16);
  }

  finisci(): Byte {
    const diversi = [...new Set(this.numeri.map((n) => n.valore))];
    for (const v of diversi) this.spazio(`numero ${v}`, v);
    for (const { pos, registro, valore } of this.numeri) this.parole[pos / 2] = this.lettura(registro, pos, this.posto(`numero ${valore}`));
    for (const risolvi of this.daRisolvere) risolvi();
    const b = new Uint8Array((this.lunghezza + 3) & ~3);
    this.parole.forEach((n, i) => scriviU16(b, i * 2, n));
    return b;
  }
}
