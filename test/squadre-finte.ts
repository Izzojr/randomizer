// Un programma principale inventato con il pezzo che prepara le squadre: stessa struttura di quello dei giochi, funzioni quasi vuote.
import { scriviU16, type Byte } from "../src/core/binario.ts";
import { Montatore } from "../src/core/montatore.ts";

export type Forma = "diamante" | "platino" | "johto" | "unima";
const FINALE: Record<Forma, string> = { diamante: "A", platino: "BPA", johto: "BPFA", unima: "SA" };
const NOMI = ["C", "M", "P", "B", "F", "S", "A", "G", "R", "N", "X"] as const;
const PREPARA = 0x2000;
const GRAFICA = 0x1800;
/** Stessa forma dei giri veri, con altre funzioni. */
const GIRI_DELLA_GRAFICA = [["B", "F", "N"], ["B", "X", "F", "N"], ["B", "A", "F", "N"], ["B", "A", "X", "F", "N"]] as const;

/**
 * Un programma inventato con la stessa struttura: quattro giri, uno per formato, che chiamano funzioni quasi tutte vuote.
 * `R` ricalcola le statistiche, `N` ne fa i conti, `G` legge un dato, `X` è una funzione che non c'entra.
 * `vera`: come nei giochi in commercio. Nella quarta generazione chi crea il Pokémon esce in un altro modo e dopo di lui comincia
 * subito un'altra funzione; nella quinta c'è anche un pezzo di grafica con gli stessi quattro giri.
 * `numeri`: quanti numeri stanno in mezzo al terzo giro e servono al primo, come in Nero, Bianco e seguiti.
 */
export function squadreFinte(forma: Forma, { ordine = ["C", "CM", "CP", "CPM"], livello = 161, estranea = false, salto = false, vera = false, numeri = 0 } = {}) {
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
  if (vera && forma !== "unima") {
    // Mette da parte r0-r3, poi i suoi registri; alla fine: riprende i registri, poi l'uscita, e libera i quattro posti.
    const [CON_ARGOMENTI, RIPRENDI, USCITA, LIBERA, ESCI] = [0xb40f, 0xbc10, 0xbc08, 0xb004, 0x4718];
    const m = new Montatore(posti.C).parola(CON_ARGOMENTI).daParte([4]).copia(4, 0).chiama(f("X"));
    for (const d of [livello, 170, 162, 171]) m.copia(0, 4).metti(1, d).chiama(f("P")).chiama(f("X"));
    m.copia(0, 4).chiama(f("R")).parola(RIPRENDI, USCITA, LIBERA, ESCI);
    scrivi(posti.C, m.daParte([4]).chiama(f("X")).chiama(f("F")).riprendi([4]));
  }
  funzione("R", (m) => m.chiama(f("X")).copia(0, 4).metti(1, livello).metti(2, 0).chiama(f("P")).copia(0, 4).chiama(f("N")));
  if (vera) funzione("R", (m) => m.chiama(f("X")).copia(0, 4).metti(1, livello).metti(2, 0).chiama(f("P")).copia(0, 4).chiama(f("N")).copia(0, 4).chiama(f("B")));
  funzione("N", (m) => { for (const d of [161, 164, 163, 70, 13, 71, 14, 72, 15, 73, 16, 74, 17, 75, 18]) m.copia(0, 4).metti(1, d).metti(2, 0).chiama(f("G")); });
  if (forma === "unima") {
    const m = new Montatore(posti.S).daParte([4]).copia(4, 1);
    for (const [nome, d] of [["G", 5], ["G", 0x36], ["P", 9], ["P", 0x6f]] as const) m.copia(0, 4).metti(1, d).metti(2, 0).chiama(f(nome));
    scrivi(posti.S, m.copia(0, 4).chiama(f("R")).riprendi([4]));
  }
  const m = new Montatore(PREPARA).daParte([4, 5, 6, 7]).chiama(f("X"));
  const fini = new Map<string, number>();
  for (let i = 0; i < numeri; i++) m.leggiQui(1, `numero ${i}`);
  for (const giro of ordine) {
    for (let i = 0; i < 6; i++) {
      // Il giro li scavalca con un salto.
      if (numeri > 0 && giro === "CP" && i === 2) {
        m.salta("oltre");
        for (let n = 0; n < numeri; n++) m.spazio(`numero ${n}`, 0x1234_5678 + n);
        m.qui("oltre");
      }
      m.metti(0, i).chiama(f("X")).somma(1, 0, 1).somma(2, 2, 1).somma(3, 3, 1).somma(5, 5, 1).somma(6, 6, 1);
    }
    for (const lettera of giro + FINALE[forma]) m.copia(0, 5).copia(1, 4).chiama(f(estranea && giro === "CPM" && lettera === "M" ? "X" : lettera));
    fini.set(giro, PREPARA + m.lunghezza);
  }
  scrivi(PREPARA, m.riprendi([4, 5, 6, 7]));
  if (vera && forma === "unima") {
    const grafica = new Montatore(GRAFICA).daParte([4]);
    for (const giro of GIRI_DELLA_GRAFICA) for (const nome of giro) grafica.chiama(f(nome));
    scrivi(GRAFICA, grafica.riprendi([4]));
  }
  // Un salto, dal primo giro, dentro il terzo.
  if (salto) scriviU16(codice, PREPARA + 8, 0xe000 | (fini.get("CP")! - 8 - (PREPARA + 12)) >> 1);
  return { codice, posti, fini };
}
