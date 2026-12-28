// Un programma principale inventato con il pezzo che prepara le squadre: stessa struttura di quello dei giochi, funzioni quasi vuote.
import { scriviU16, type Byte } from "../src/core/binario.ts";
import { Montatore } from "../src/core/montatore.ts";

export type Forma = "diamante" | "platino" | "johto" | "unima";
const FINALE: Record<Forma, string> = { diamante: "A", platino: "BPA", johto: "BPFA", unima: "SA" };
const NOMI = ["C", "M", "P", "B", "F", "S", "A", "G", "R", "N", "X"] as const;
const PREPARA = 0x2000;

/**
 * Un programma inventato con la stessa struttura: quattro giri, uno per formato, che chiamano funzioni quasi tutte vuote.
 * `R` ricalcola le statistiche, `N` ne fa i conti, `G` legge un dato, `X` è una funzione che non c'entra.
 */
export function squadreFinte(forma: Forma, { ordine = ["C", "CM", "CP", "CPM"], livello = 161, estranea = false, salto = false } = {}) {
  const codice = new Uint8Array(0x6000) as Byte;
  for (let i = 0, n = 99; i < codice.length; i += 2) {
    n = (Math.imul(n, 1103515245) + 12345) >>> 0;
    scriviU16(codice, i, 0x1800 | n >>> 20 & 0x7ff);
  }
  const posti = Object.fromEntries(NOMI.map((nome, i) => [nome, 0x200 + i * 0x100])) as Record<typeof NOMI[number], number>;
  const f = (nome: string) => ({ arrivo: posti[nome as "C"], arm: false });
  const scrivi = (dove: number, m: Montatore) => codice.set(m.finisci(), dove);
  const funzione = (nome: typeof NOMI[number], corpo: (m: Montatore) => unknown = () => {}) => {
    const m = new Montatore(posti[nome]).daParte([4]).copia(4, 0);
    corpo(m);
    scrivi(posti[nome], m.riprendi([4]));
  };
  for (const nome of NOMI) funzione(nome);
  funzione("C", (m) => m.chiama(f("X")).copia(0, 4).chiama(f("R")));
  funzione("R", (m) => m.chiama(f("X")).copia(0, 4).metti(1, livello).metti(2, 0).chiama(f("P")).copia(0, 4).chiama(f("N")));
  funzione("N", (m) => { for (const d of [161, 164, 163, 70, 13, 71, 14, 72, 15, 73, 16, 74, 17, 75, 18]) m.copia(0, 4).metti(1, d).metti(2, 0).chiama(f("G")); });
  if (forma === "unima") {
    const m = new Montatore(posti.S).daParte([4]).copia(4, 1);
    for (const [nome, d] of [["G", 5], ["G", 0x36], ["P", 9], ["P", 0x6f]] as const) m.copia(0, 4).metti(1, d).metti(2, 0).chiama(f(nome));
    scrivi(posti.S, m.copia(0, 4).chiama(f("R")).riprendi([4]));
  }
  const m = new Montatore(PREPARA).daParte([4, 5, 6, 7]).chiama(f("X"));
  const fini = new Map<string, number>();
  for (const giro of ordine) {
    for (let i = 0; i < 6; i++) m.metti(0, i).chiama(f("X")).somma(1, 0, 1).somma(2, 2, 1).somma(3, 3, 1).somma(5, 5, 1).somma(6, 6, 1);
    for (const lettera of giro + FINALE[forma]) m.copia(0, 5).copia(1, 4).chiama(f(estranea && giro === "CPM" && lettera === "M" ? "X" : lettera));
    fini.set(giro, PREPARA + m.lunghezza);
  }
  scrivi(PREPARA, m.riprendi([4, 5, 6, 7]));
  // Un salto, dal primo giro, dentro il terzo.
  if (salto) scriviU16(codice, PREPARA + 8, 0xe000 | (fini.get("CP")! - 8 - (PREPARA + 12)) >> 1);
  return { codice, posti, fini };
}
