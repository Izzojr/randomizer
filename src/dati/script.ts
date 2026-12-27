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

/**
 * Una riga di script scritta con le etichette: `"a:"` segna un punto, `[comando, valori…, "a"]` ci porta, `elenco` è una
 * tabella di numeri chiusa da -1.
 */
export type Voce = string | readonly (number | string)[] | { elenco: readonly number[] };
const FINE_ELENCO = -1;

function arriviDi(voci: readonly Voce[], lunghezza: (v: Exclude<Voce, string>) => number): Map<string, number> {
  const arrivi = new Map<string, number>();
  let qui = 0;
  for (const v of voci) {
    if (typeof v !== "string") qui += lunghezza(v);
    else if (arrivi.has(v)) throw new Error(`Etichetta doppia: ${v}`);
    else arrivi.set(v, qui);
  }
  return arrivi;
}
function arrivoDi(arrivi: ReadonlyMap<string, number>, nome: string): number {
  const arrivo = arrivi.get(`${nome}:`);
  if (arrivo === undefined) throw new Error(`Etichetta mancante: ${nome}`);
  return arrivo;
}

const lungaParole = (v: Exclude<Voce, string>) => ("elenco" in v ? v.elenco.length + 1 : v.length);
/**
 * Divide lo script in pezzi che si possono mettere lontani tra loro: dopo ogni comando di `chiudono` lo script non
 * prosegue da solo. Riempie gli spazi nell'ordine dato, con il primo pezzo in testa al primo; null se non ci sta.
 */
export function distribuisci(voci: readonly Voce[], chiudono: ReadonlySet<number>, spazi: readonly { inizio: number; posto: number }[]): { inizio: number; voci: Voce[] }[] | null {
  const pezzi: Voce[][] = [[]];
  for (const v of voci) {
    pezzi.at(-1)!.push(v);
    if (typeof v !== "string" && ("elenco" in v || chiudono.has(v[0] as number))) pezzi.push([]);
  }
  const pieni = spazi.map((s) => ({ ...s, voci: [] as Voce[] }));
  const lungo = (p: readonly Voce[]) => p.reduce((t, v) => t + (typeof v === "string" ? 0 : lungaParole(v)), 0);
  const [primo, ...altri] = pezzi.filter((p) => p.length > 0);
  // Prima i pezzi grandi: quelli piccoli entrano negli avanzi.
  for (const p of [primo!, ...altri.sort((a, b) => lungo(b) - lungo(a))]) {
    const dove = pieni.find((s) => s.posto >= lungo(p));
    if (!dove || (p === primo && dove !== pieni[0])) return null;
    dove.posto -= lungo(p);
    dove.voci.push(...p);
  }
  return pieni.map(({ inizio, voci }) => ({ inizio, voci }));
}

/** Più blocchi di parole, ognuno al suo posto, che si richiamano con le stesse etichette. */
export function assemblaBlocchi(blocchi: readonly { inizio: number; voci: readonly Voce[] }[]): { inizio: number; parole: number[] }[] {
  const arrivi = new Map(blocchi.flatMap(({ inizio, voci }) => [...arriviDi(voci, lungaParole)].map(([nome, n]) => [nome, inizio + n] as const)));
  return blocchi.map(({ inizio, voci }) => {
    const parole: number[] = [];
    for (const v of voci) {
      if (typeof v === "string") continue;
      const dopo = inizio + parole.length + lungaParole(v);
      if ("elenco" in v) parole.push(...v.elenco, FINE_ELENCO);
      else parole.push(...v.map((p) => (typeof p === "string" ? arrivoDi(arrivi, p) - dopo : p)));
    }
    return { inizio, parole };
  });
}

/** Quarta generazione: parole da 32 bit, distanze in parole contate da dopo il comando. */
export function assemblaParole(voci: readonly Voce[]): { parole: number[]; dove: Map<string, number> } {
  const { parole } = assemblaBlocchi([{ inizio: 0, voci }])[0]!;
  return { parole, dove: new Map([...arriviDi(voci, lungaParole)].map(([nome, n]) => [nome.slice(0, -1), n])) };
}

/** Quinta generazione: comandi da 16 bit e valori da 32, distanze in byte contate da dopo ogni valore. */
export function assemblaByte(voci: readonly Voce[]): Byte {
  const b = new Script(0);
  const salti: [string, (arrivo: number) => void][] = [];
  const dove = new Map<string, number>();
  for (const v of voci) {
    if (typeof v === "string") {
      if (dove.has(v)) throw new Error(`Etichetta doppia: ${v}`);
      dove.set(v, b.qui);
    } else if ("elenco" in v) {
      for (const n of [...v.elenco, FINE_ELENCO]) b.numero(n);
    } else {
      b.comando(v[0] as number);
      for (const p of v.slice(1)) {
        if (typeof p === "number") b.numero(p);
        else salti.push([p, b.salto()]);
      }
    }
  }
  for (const [nome, completa] of salti) completa(arrivoDi(dove, nome));
  while (b.byte.length % 4 !== 0) b.ottetto(0);
  return Uint8Array.from(b.byte);
}
