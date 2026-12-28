// L'ultimo controllo con cui il gioco decide se ritirare un Pokémon, riscritto da zero per Nero, Bianco e seguiti. Il gioco
// guarda solo l'ultimo colpo preso; qui conta prima di tutto chi c'è davanti, come farebbe una persona: se i suoi tipi sono
// un pericolo si cerca un compagno che regge e che può colpire forte. Mai la mossa che chi gioca ha appena scelto: non la vede.
// Che cosa fanno le funzioni chiamate viene da pokebw2 (GPL-3.0), consultato: nessun codice copiato. Dove stanno funzioni e
// dati si ricava dal gioco stesso; se qualcosa non torna, restano le correzioni più semplici di cambi.ts.
import type { Byte } from "../core/binario.ts";
import { Montatore } from "../core/montatore.ts";
import { chiamateTra } from "../core/thumb.ts";
import { letto, risposta, traccia, type ChiamataLetta } from "../core/tracciatore.ts";
import type { Ritocco } from "./comodita.ts";

const [IO, MIO, SUO, POSTO] = ["client", "mio", "suo", "posto"] as const;
/** Efficacia di un attacco: 2 rende poco, 3 è normale, 4 è superefficace. */
const [NORMALE, SUPEREFFICACE] = [3, 4];
/** Le sette statistiche partono da 6: a 46 sono salite in tutto di 4, e ritirarsi le butterebbe via. */
const [STATISTICHE, POTENZIATO] = [7, 46];
/** Dove sta il tipo in ciò che il gioco ricorda di un colpo preso. */
const TIPO_DEL_COLPO = 4;
/** Su 16: quante volte si ritira anche chi può colpire forte, e quante resta chi dovrebbe andarsene. Sempre uguale sarebbe prevedibile. */
export const [ANCHE_SE_FORTE, RESTA] = [5, 2];

const FUNZIONI = ["colpisceForte", "statistica", "colpoPreso", "quanti", "stile", "inCampo", "prenotato", "compagno", "tipi", "efficacia"] as const;
export interface PuntiCambi {
  inizio: number;
  spazio: number;
  funzioni: Record<typeof FUNZIONI[number], ChiamataLetta>;
  /** Posizioni nei dati di chi comanda la squadra: numeri a caso, squadra, lotta e Pokémon in campo. */
  dati: { caso: number; squadra: number; lotta: number; inCampo: number };
  primaStatistica: number;
}

/** `conto`: la chiamata che legge le statistiche, trovata da cambi.ts. `perche` riceve il primo pezzo che non torna. */
export function puntiCambi(codice: Uint8Array, conto: number, perche: (motivo: string) => void = () => {}): PuntiCambi | null {
  const manca = (motivo: string) => { perche(motivo); return null; };
  const funzioni = new Set(chiamateTra(codice, 0, codice.length).filter((c) => !c.arm && codice[c.arrivo + 1]! >> 1 === 0x5a).map((c) => c.arrivo));
  let inizio = conto;
  while (inizio >= 0 && conto - inizio < 0x100 && !funzioni.has(inizio)) inizio -= 2;
  let fine = conto;
  while (fine < codice.length && fine - conto < 0x300 && !funzioni.has(fine)) fine += 2;
  if (!funzioni.has(inizio) || !funzioni.has(fine) || inizio % 4 !== 0) return manca("inizio e fine");

  const { chiamate, letture } = traccia(codice, inizio, fine, [IO, MIO, SUO, POSTO]);
  const e = (c: ChiamataLetta | undefined, quale: number, base: string, n?: number) => c !== undefined && !c.arm && c.valori[quale]!.base === base && (n === undefined || c.valori[quale]!.n === n);
  const dalClient = (c: ChiamataLetta | undefined, quale: number, byte: number) => {
    const trovato = new RegExp(`^\\[${IO}\\+(\\d+):${byte}\\]$`).exec(c?.valori[quale]!.base ?? "");
    return c && !c.arm && trovato && c.valori[quale]!.n === 0 ? Number(trovato[1]) : -1;
  };
  const colpisceForte = chiamate[0];
  if (!e(colpisceForte, 0, IO, 0) || !e(colpisceForte, 1, MIO, 0) || !e(colpisceForte, 2, SUO, 0) || !e(colpisceForte, 3, "", SUPEREFFICACE)) return manca("mossa superefficace");
  const doveConto = chiamate.findIndex((c) => c.pos === conto);
  const statistica = chiamate[doveConto];
  const primaStatistica = statistica?.valori[1]!.n ?? 0;
  if (!e(statistica, 0, MIO, 0) || !e(statistica, 1, "") || primaStatistica > 8) return manca("statistiche");
  // Il generatore di numeri a caso: tre numeri da otto byte in fila, letti tra il primo controllo e le statistiche.
  const caso = [...new Set(letture.filter((l) => l.dove.base === IO && l.byte === 4 && l.pos > colpisceForte!.pos && l.pos < conto).map((l) => l.dove.n))].sort((x, y) => x - y);
  if (caso.length !== 6 || caso.some((n, i) => n !== caso[0]! + i * 4)) return manca(`numeri a caso (${caso.join(" ")})`);

  const [colpoPreso, quanti, stile, inCampo, prenotato, compagno, ancora, tipi, efficacia] = chiamate.slice(doveConto + 1);
  if (!e(colpoPreso, 0, MIO, 0) || !e(colpoPreso, 1, "", 1) || !e(colpoPreso, 2, "", 0) || !e(colpoPreso, 3, "pila")) return manca("ultimo colpo");
  const dati = { caso: caso[0]!, squadra: dalClient(quanti, 0, 4), lotta: dalClient(stile, 0, 4), inCampo: dalClient(inCampo, 1, 1) };
  if (dati.squadra < 0 || dati.lotta < 0 || dati.inCampo < 0) return manca("squadra");
  if (!e(inCampo, 0, risposta(stile!.pos), 0) || !e(prenotato, 0, IO, 0) || dalClient(compagno, 0, 4) !== dati.squadra) return manca("compagni");
  const chi = risposta(compagno!.pos);
  if (ancora?.arrivo !== colpisceForte!.arrivo || !e(ancora, 0, IO, 0) || !e(ancora, 1, chi, 0) || !e(ancora, 2, SUO, 0) || !e(tipi, 0, chi, 0)) return manca("mosse dei compagni");
  const colpo = colpoPreso!.valori[3];
  if (!e(efficacia, 0, letto({ base: "pila", n: colpo.n + TIPO_DEL_COLPO }, 1), 0) || !e(efficacia, 1, risposta(tipi!.pos))) return manca("efficacia");
  return {
    inizio, spazio: fine - inizio, dati, primaStatistica,
    funzioni: {
      colpisceForte: colpisceForte!, statistica: statistica!, colpoPreso: colpoPreso!, quanti: quanti!, stile: stile!,
      inCampo: inCampo!, prenotato: prenotato!, compagno: compagno!, tipi: tipi!, efficacia: efficacia!,
    },
  };
}

/** La funzione nuova, al posto di quella del gioco. Null se non ci sta. */
export function ritocchiCambi({ inizio, spazio, funzioni: f, dati, primaStatistica }: PuntiCambi): Ritocco[] | null {
  const m = new Montatore(inizio);
  const [io, mio, i, altro] = [4, 5, 6, 7];
  // Sulla pila: dove scrivere la scelta, chi c'è davanti, l'ultimo colpo (otto byte), il tipo da reggere, quanti compagni, i due tipi di chi c'è davanti.
  const PILA = { posto: 0, suo: 4, colpo: 8, tipo: 16, quanti: 20, tipi: 24, tutto: 28 };
  const SCRIVI_BYTE = 0x7000;
  const LEGGI_BYTE = 0x7800;
  /** Legge un dato di chi comanda la squadra: è lontano, quindi la distanza passa da un registro. */
  const dato = (r: number, distanza: number, byte = false) => {
    m.numero(r, distanza);
    m.parola((byte ? 0x5c00 : 0x5800) | r << 6 | io << 3 | r);
  };
  /** Un numero da 0 a 15, preso dai bit più alti dell'ultimo numero a caso; `salta` ne usa altri quattro. */
  const aCaso = (salta = 0) => {
    dato(0, dati.caso + 4);
    if (salta) m.sinistra(0, 0, salta);
    m.destra(0, 0, 28);
  };
  /** I tipi di chi c'è davanti stanno in due byte: il primo in quello alto. */
  const suoTipo = (primo: boolean) => {
    m.dallaPila(0, PILA.tipi).sinistra(0, 0, primo ? 16 : 24).destra(0, 0, 24);
  };

  m.daParte([4, 5, 6, 7]).parola(0xb080 | PILA.tutto >> 2);
  m.copia(io, 0).copia(mio, 1).sullaPila(3, PILA.posto).sullaPila(2, PILA.suo);
  m.metti(3, SUPEREFFICACE).chiama(f.colpisceForte).confronta(0, 0).saltaSe("uguale", "puoAndare");
  aCaso();
  m.confronta(0, ANCHE_SE_FORTE).saltaSe("riporto", "resta");
  m.qui("puoAndare");
  aCaso(4);
  m.confronta(0, RESTA).saltaSe("senzaRiporto", "resta");

  m.metti(i, primaStatistica).metti(altro, 0);
  m.qui("somma").copia(0, mio).copia(1, i).chiama(f.statistica).somma(altro, altro, 0).aggiungi(i, 1);
  m.confronta(i, primaStatistica + STATISTICHE).saltaSe("diverso", "somma");
  m.confronta(altro, POTENZIATO).saltaSe("riporto", "resta");

  // Il tipo da reggere: quello di chi c'è davanti, se fa male a chi è in campo; altrimenti quello dell'ultimo colpo.
  m.dallaPila(0, PILA.suo).chiama(f.tipi).sullaPila(0, PILA.tipi);
  m.copia(0, mio).chiama(f.tipi).copia(altro, 0);
  for (const primo of [true, false]) {
    suoTipo(primo);
    m.sullaPila(0, PILA.tipo).copia(1, altro).chiama(f.efficacia).confronta(0, SUPEREFFICACE).saltaSe("maggioreUguale", "cerca");
  }
  m.copia(0, mio).metti(1, 1).metti(2, 0).parola(0xa800 | 3 << 8 | PILA.colpo >> 2).chiama(f.colpoPreso).confronta(0, 0).saltaSe("uguale", "resta");
  m.parola(0xa800 | PILA.colpo >> 2).parola(LEGGI_BYTE | TIPO_DEL_COLPO << 6).sullaPila(0, PILA.tipo);

  m.qui("cerca");
  dato(0, dati.squadra);
  m.chiama(f.quanti).sullaPila(0, PILA.quanti);
  dato(0, dati.lotta);
  m.chiama(f.stile);
  dato(1, dati.inCampo, true);
  m.chiama(f.inCampo).copia(i, 0);
  m.qui("giro").dallaPila(0, PILA.quanti).confrontaCon(i, 0).saltaSe("riporto", "resta");
  m.copia(0, io).copia(1, i).chiama(f.prenotato).confronta(0, 0).saltaSe("diverso", "prossimo");
  dato(0, dati.squadra);
  m.copia(1, i).chiama(f.compagno).copia(altro, 0);
  m.copia(1, altro).copia(0, io).dallaPila(2, PILA.suo).metti(3, SUPEREFFICACE).chiama(f.colpisceForte).confronta(0, 0).saltaSe("uguale", "prossimo");
  m.copia(0, altro).chiama(f.tipi).copia(altro, 0);
  m.dallaPila(0, PILA.tipo).copia(1, altro).chiama(f.efficacia).confronta(0, NORMALE).saltaSe("maggioreUguale", "prossimo");
  // Chi regge quel tipo ma teme l'altro sarebbe da ritirare il turno dopo.
  for (const primo of [true, false]) {
    suoTipo(primo);
    m.copia(1, altro).chiama(f.efficacia).confronta(0, SUPEREFFICACE).saltaSe("maggioreUguale", "prossimo");
  }
  m.dallaPila(0, PILA.posto).parola(SCRIVI_BYTE | i).metti(0, 1).salta("fine");
  m.qui("prossimo").aggiungi(i, 1).salta("giro");
  m.qui("resta").metti(0, 0);
  m.qui("fine").parola(0xb000 | PILA.tutto >> 2).riprendi([4, 5, 6, 7]);

  const nuovo = m.finisci();
  if (nuovo.length > spazio) return null;
  const intero = new Uint8Array(spazio) as Byte;
  intero.set(nuovo);
  return [[inizio, intero]];
}
