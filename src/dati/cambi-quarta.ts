// Il cambio di Pokémon degli avversari in Diamante, Perla, Platino, HeartGold e SoulSilver, riscritto da zero con la stessa
// idea della quinta generazione (cambi-quinta.ts): conta prima di tutto chi c'è davanti, poi l'ultimo colpo preso. Il gioco
// chiama questa funzione due volte, per chi è immune e per chi resiste: la prima ora decide tutto, la seconda non fa niente.
// Che cosa fanno le funzioni chiamate viene da pokeplatinum e pokediamond (consultati, nessun codice copiato). Dove stanno
// funzioni e dati si ricava dal gioco stesso; se qualcosa non torna, restano le correzioni più semplici di cambi.ts.
import type { Byte } from "../core/binario.ts";
import { Montatore } from "../core/montatore.ts";
import { chiamateTra } from "../core/thumb.ts";
import { letto, risposta, traccia, type ChiamataLetta } from "../core/tracciatore.ts";
import type { Ritocco } from "./comodita.ts";

const [LOTTA, DATI, CHI, QUALE] = ["lotta", "dati", "chi", "quale"] as const;
/** Come il gioco segna l'efficacia di un colpo. */
const [SUPEREFFICACE, POCO, NIENTE] = [2, 4, 8];
/** Botta: per chiedere quanto rende un tipo serve una mossa, e lei va bene per tutti. */
const MOSSA_QUALUNQUE = 1;
const NESSUNO = 0xff;
/** Il numero che il gioco dà alle uova al posto della specie. */
const UOVO = 494;
const MOSSE = 4;
/** Una volta su tante chi dovrebbe andarsene resta. Deve essere una potenza di due. */
export const RESTA_UNA_SU = 8;
/** Chi può colpire forte resta due volte su tre, per ogni mossa forte che ha. Nel gioco erano nove su dieci. */
export const [FORTE_UNA_SU, ERA_FORTE_UNA_SU] = [3, 10];

const FUNZIONI = ["compagno", "quanti", "pokemon", "valore", "tipoMossa", "abilita", "efficacia", "tipoVariabile", "datoInCampo", "caso"] as const;
const VALORI = ["ps", "specie", "abilita", "tipo1", "tipo2", "mossa"] as const;
export interface PuntiCambiQuarta {
  inizio: number;
  spazio: number;
  funzioni: Record<typeof FUNZIONI[number], ChiamataLetta>;
  /** Numeri con cui si chiedono i dati di un Pokémon della squadra e di uno in campo. */
  valori: Record<typeof VALORI[number], number>;
  tipoInCampo: number;
  /** Posizioni nei dati della lotta. */
  dati: { colpo: number; daChi: number; potenza: number; scelto: number; prossimo: number };
}

/** `inizio`: la funzione chiamata due volte, trovata da cambi.ts. `perche` riceve il primo pezzo che non torna. */
export function puntiCambiQuarta(codice: Uint8Array, inizio: number, perche: (motivo: string) => void = () => {}): PuntiCambiQuarta | null {
  const manca = (motivo: string) => { perche(motivo); return null; };
  const arrivi = chiamateTra(codice, 0, codice.length).filter((c) => !c.arm && codice[c.arrivo + 1]! >> 1 === 0x5a && c.arrivo > inizio).map((c) => c.arrivo);
  const fine = Math.min(...arrivi);
  if (inizio % 4 !== 0 || !(fine - inizio < 0x400)) return manca("inizio e fine");

  const { chiamate, letture } = traccia(codice, inizio, fine, [LOTTA, DATI, CHI, QUALE]);
  const e = (c: ChiamataLetta | undefined, quale: number, base: string, n?: number) => c !== undefined && c.valori[quale]!.base === base && (n === undefined || c.valori[quale]!.n === n);
  const vicino = `${CHI}<<1&${DATI}`;
  const dove = (base: string, byte: number) => [...new Set(letture.filter((l) => l.dove.base === base && l.byte === byte).map((l) => l.dove.n))];
  // Le due liste lette subito: la mossa presa e chi l'ha fatta; poi la potenza di quella mossa.
  const doppie = dove(vicino, 2);
  if (doppie.length !== 2) return manca(`ultimo colpo (${doppie.join(" ")})`);
  const [colpo, daChi] = doppie as [number, number];
  const [mossaPresa, chiHaColpito] = [letto({ base: vicino, n: colpo }, 2), letto({ base: vicino, n: daChi }, 2)];
  const potenza = dove([`${mossaPresa}<<4`, DATI].sort().join("&"), 1);
  if (potenza.length !== 1) return manca(`potenza (${potenza.join(" ")})`);
  const slot = dove([CHI, DATI].sort().join("&"), 1);
  if (slot.length !== 2 || slot[1]! - slot[0]! !== 8) return manca(`posti in squadra (${slot.join(" ")})`);

  const [stile, stile2, compagno, quanti, pokemon, ps, specie, uovo, tipoMossa, abilita, abilitaSua, strumento, , tipo1, tipo2, efficacia,
    mossa, tipoVariabile, , , , inCampo1, inCampo2, colpisce, caso] = chiamate;
  if (stile?.arrivo !== stile2?.arrivo || !e(compagno, 0, LOTTA, 0) || !e(compagno, 1, CHI, 0) || !e(quanti, 0, LOTTA, 0) || !e(quanti, 1, CHI, 0)) return manca("squadra");
  if (!e(pokemon, 0, LOTTA, 0) || !e(pokemon, 1, CHI, 0) || !caso) return manca("compagni");
  const chi = risposta(pokemon!.pos);
  const chiesti = [ps, specie, uovo, abilitaSua, strumento, tipo1, tipo2, mossa];
  if (chiesti.some((c) => c!.arrivo !== ps!.arrivo || !e(c, 0, chi, 0) || !e(c, 1, "") || !e(c, 2, "", 0) || c!.valori[1].n > 255)) return manca("dati dei compagni");
  const [nPs, nSpecie, nUovo, nAbilita, , nTipo1, nTipo2, nMossa] = chiesti.map((c) => c!.valori[1].n) as [number, number, number, number, number, number, number, number];
  if (nSpecie !== nUovo || nTipo2 !== nTipo1 + 1) return manca("specie e tipi");
  if (!e(tipoMossa, 0, LOTTA, 0) || !e(tipoMossa, 1, DATI, 0) || !e(tipoMossa, 2, chiHaColpito, 0) || !e(tipoMossa, 3, mossaPresa, 0)) return manca("tipo del colpo");
  if (!e(abilita, 0, DATI, 0) || !e(abilita, 1, chiHaColpito, 0) || abilita!.arrivo === ps!.arrivo) return manca("abilità");
  if (!e(efficacia, 0, DATI, 0) || !e(efficacia, 1, mossaPresa, 0) || !e(efficacia, 2, risposta(tipoMossa!.pos)) || !e(efficacia, 3, risposta(abilita!.pos))) return manca("efficacia");
  if (!e(tipoVariabile, 0, LOTTA, 0) || !e(tipoVariabile, 1, DATI, 0) || !e(tipoVariabile, 2, chi, 0) || !e(tipoVariabile, 3, risposta(mossa!.pos))) return manca("tipo delle mosse");
  if (inCampo1!.arrivo !== inCampo2!.arrivo || [inCampo1, inCampo2].some((c) => !e(c, 0, DATI, 0) || !e(c, 1, chiHaColpito, 0)) || !e(inCampo1, 2, "") || !e(inCampo2, 2, "", inCampo1!.valori[2].n + 1)) return manca("tipi in campo");
  if (colpisce!.arrivo !== efficacia!.arrivo || !e(colpisce, 0, DATI, 0)) return manca("mossa superefficace");
  return {
    inizio, spazio: fine - inizio, tipoInCampo: inCampo1!.valori[2].n,
    valori: { ps: nPs, specie: nSpecie, abilita: nAbilita, tipo1: nTipo1, tipo2: nTipo2, mossa: nMossa },
    dati: { colpo, daChi, potenza: potenza[0]!, scelto: slot[0]!, prossimo: slot[1]! },
    funzioni: {
      compagno: compagno!, quanti: quanti!, pokemon: pokemon!, valore: ps!, tipoMossa: tipoMossa!, abilita: abilita!, efficacia: efficacia!,
      tipoVariabile: tipoVariabile!, datoInCampo: inCampo1!, caso: caso!,
    },
  };
}

/** La funzione nuova, al posto di quella del gioco. Null se non ci sta. */
export function ritocchiCambiQuarta({ inizio, spazio, funzioni: f, valori: v, dati, tipoInCampo }: PuntiCambiQuarta): Ritocco[] | null {
  const m = new Montatore(inizio);
  const [lotta, io, i, mon] = [4, 5, 6, 7];
  // `davanti`, `mio` e `lui` sono Pokémon in una parola sola: abilità, primo tipo, secondo tipo.
  const PILA = { chi: 0, suo: 4, mossa: 8, tipo: 12, davanti: 16, mio: 20, lui: 24, quanti: 28, k: 32, compagno: 36, sua: 40, tutto: 48 };
  const byteDa = (r: number, base: number, distanza: number) => m.parola(0x5c00 | distanza << 6 | base << 3 | r);
  const mezzaDa = (r: number, base: number, distanza: number) => m.parola(0x5a00 | distanza << 6 | base << 3 | r);
  const valore = (quale: number) => m.copia(0, mon).metti(1, quale).metti(2, 0).chiama(f.valore);
  const tipoDavanti = (primo: boolean) => m.dallaPila(2, PILA.davanti).sinistra(2, 2, primo ? 16 : 24).destra(2, 2, 24);
  /** Il segno "superefficace" va nel bit più alto: poi basta guardare se il numero è negativo. */
  const segno = () => m.chiamaQui("prova").sinistra(0, 0, 31 - Math.log2(SUPEREFFICACE)).confronta(0, 0);

  m.daParte([4, 5, 6, 7]).parola(0xb080 | PILA.tutto >> 2 | 1);
  m.copia(lotta, 0).copia(io, 1).sullaPila(2, PILA.chi);
  m.confronta(3, NIENTE).saltaSe("diverso", "resta");
  // Nella lotta i posti pari sono di un lato e quelli dispari dell'altro: chi sta di fronte è il vicino di numero.
  m.metti(0, 1).parola(0x4040 | 2 << 3).sullaPila(0, PILA.suo);
  m.copia(0, lotta).chiama(f.caso).sinistra(0, 0, 32 - Math.log2(RESTA_UNA_SU)).confronta(0, 0).saltaSe("uguale", "resta");
  m.copia(0, lotta).dallaPila(1, PILA.chi).chiama(f.compagno).sullaPila(0, PILA.compagno);
  m.dallaPila(mon, PILA.suo).chiamaQui("riassumi").sullaPila(0, PILA.davanti);
  m.dallaPila(mon, PILA.chi).chiamaQui("riassumi").sullaPila(0, PILA.mio);

  // Il tipo da reggere: quello di chi c'è davanti, se fa male a chi è in campo; altrimenti quello dell'ultimo colpo.
  m.metti(1, MOSSA_QUALUNQUE).sullaPila(1, PILA.mossa);
  for (const primo of [true, false]) {
    tipoDavanti(primo).sullaPila(2, PILA.tipo).metti(1, MOSSA_QUALUNQUE).dallaPila(3, PILA.mio);
    segno().saltaSe("negativo", "cerca");
  }
  m.dallaPila(2, PILA.chi).sinistra(2, 2, 1).somma(2, io, 2).numero(1, dati.colpo);
  mezzaDa(3, 2, 1).sullaPila(3, PILA.mossa).confronta(3, 0).saltaSe("uguale", "resta");
  m.sinistra(0, 3, 4).somma(0, io, 0).numero(1, dati.potenza);
  byteDa(0, 0, 1).confronta(0, 0).saltaSe("uguale", "resta").numero(1, dati.daChi);
  mezzaDa(2, 2, 1).confronta(2, NESSUNO).saltaSe("diverso", "colpito");
  m.qui("resta").metti(0, 0).salta("fine");
  m.qui("colpito").copia(0, lotta).copia(1, io).chiama(f.tipoMossa).sullaPila(0, PILA.tipo);

  m.qui("cerca").copia(0, lotta).dallaPila(1, PILA.chi).chiama(f.quanti).sullaPila(0, PILA.quanti).metti(i, 0);
  m.qui("giro").dallaPila(0, PILA.quanti).confrontaCon(i, 0).saltaSe("maggioreUguale", "resta");
  // Chi è già in campo o sta già per entrare non si può mandare.
  for (const chi of [PILA.chi, PILA.compagno]) {
    for (const distanza of [dati.scelto, dati.prossimo]) {
      m.numero(1, distanza).dallaPila(2, chi).somma(1, io, 1);
      byteDa(0, 1, 2).confrontaCon(0, i).saltaSe("uguale", "avanti");
    }
  }
  m.copia(0, lotta).dallaPila(1, PILA.chi).copia(2, i).chiama(f.pokemon).copia(mon, 0);
  valore(v.ps).confronta(0, 0).saltaSe("uguale", "avanti");
  valore(v.specie).confronta(0, 0).saltaSe("uguale", "avanti");
  m.numero(1, UOVO).confrontaCon(0, 1).saltaSe("diverso", "sano");
  m.qui("avanti").aggiungi(i, 1).salta("giro");
  m.qui("sano");
  valore(v.abilita).sinistra(0, 0, 16).sullaPila(0, PILA.lui);
  valore(v.tipo1).sinistra(0, 0, 8).dallaPila(1, PILA.lui).somma(0, 0, 1).sullaPila(0, PILA.lui);
  valore(v.tipo2).dallaPila(1, PILA.lui).somma(3, 0, 1).sullaPila(3, PILA.lui);
  m.dallaPila(1, PILA.mossa).dallaPila(2, PILA.tipo).chiamaQui("prova").metti(1, POCO | NIENTE).parola(0x4200 | 1 << 3).saltaSe("uguale", "avanti");
  // Chi regge quel tipo ma teme l'altro sarebbe da ritirare il turno dopo.
  for (const primo of [true, false]) {
    tipoDavanti(primo).metti(1, MOSSA_QUALUNQUE).dallaPila(3, PILA.lui);
    segno().saltaSe("negativo", "avanti");
  }
  m.metti(0, 0).sullaPila(0, PILA.k);
  m.qui("mosse").dallaPila(1, PILA.k).aggiungi(1, v.mossa).copia(0, mon).metti(2, 0).chiama(f.valore).sullaPila(0, PILA.sua);
  // Serve una mossa che fa danni, altrimenti anche Tossina varrebbe come colpo superefficace.
  m.sinistra(1, 0, 4).somma(1, io, 1).numero(2, dati.potenza);
  byteDa(1, 1, 2).confronta(1, 0).saltaSe("uguale", "prossima");
  m.copia(3, 0).copia(0, lotta).copia(1, io).copia(2, mon).chiama(f.tipoVariabile);
  m.copia(2, 0).dallaPila(1, PILA.sua).dallaPila(3, PILA.davanti);
  segno().saltaSe("negativo", "trovato");
  m.qui("prossima").dallaPila(0, PILA.k).aggiungi(0, 1).sullaPila(0, PILA.k).confronta(0, MOSSE).saltaSe("diverso", "mosse").salta("avanti");
  m.qui("trovato").numero(1, dati.prossimo).dallaPila(2, PILA.chi).somma(1, io, 1).parola(0x5400 | 2 << 6 | 1 << 3 | i).metti(0, 1);
  m.qui("fine").parola(0xb000 | PILA.tutto >> 2 | 1).riprendi([4, 5, 6, 7]);

  // Quanto rende un colpo: r1 la mossa, r2 il suo tipo, r3 chi lo prende. Strumenti e abilità di chi colpisce non contano.
  m.qui("prova").daParte([4]).parola(0xb080 | 24 >> 2).metti(4, 0).sullaPila(4, 4).sullaPila(4, 20);
  m.destra(4, 3, 16).sullaPila(4, 0).sinistra(4, 3, 16).destra(4, 4, 24).sullaPila(4, 8).sinistra(4, 3, 24).destra(4, 4, 24).sullaPila(4, 12);
  m.parola(0xa800 | 4 << 8 | 20 >> 2).sullaPila(4, 16).copia(0, io).metti(3, 0).chiama(f.efficacia);
  m.dallaPila(0, 20).parola(0xb000 | 24 >> 2).riprendi([4]);
  // Abilità e tipi del Pokémon in campo al posto r7, in una parola sola.
  m.qui("riassumi").daParte([6]).copia(0, io).copia(1, mon).chiama(f.abilita).sinistra(i, 0, 16);
  for (const primo of [true, false]) {
    m.copia(0, io).copia(1, mon).metti(2, tipoInCampo + (primo ? 0 : 1)).metti(3, 0).chiama(f.datoInCampo);
    if (primo) m.sinistra(0, 0, 8);
    m.somma(i, i, 0);
  }
  m.copia(0, i).riprendi([6]);

  const nuovo = m.finisci();
  if (nuovo.length > spazio) return null;
  const intero = new Uint8Array(spazio) as Byte;
  intero.set(nuovo);
  return [[inizio, intero]];
}

/** Quante volte resta chi può già colpire forte: il gioco lo decide nel controllo appena prima, che si cerca dalle chiamate. */
export function ritocchiForte(codice: Uint8Array, inizio: number, primaChiamata: number): Ritocco[] | null {
  const DIVIDI = 0x2100 | ERA_FORTE_UNA_SU;
  const prima = chiamateTra(codice, Math.max(0, primaChiamata - 0x60), primaChiamata).filter((c) => !c.arm && c.arrivo < inizio && codice[c.arrivo + 1]! >> 1 === 0x5a);
  for (const { arrivo } of prima) {
    // Due volte la stessa domanda: una per chi c'è davanti e una per il suo compagno nelle lotte doppie.
    const posti: number[] = [];
    for (const c of chiamateTra(codice, arrivo, Math.min(inizio, arrivo + 0x180))) if (codice[c.pos - 2]! | codice[c.pos - 1]! << 8) if ((codice[c.pos - 2]! | codice[c.pos - 1]! << 8) === DIVIDI) posti.push(c.pos - 2);
    if (posti.length === 2) return posti.map((p) => [p, new Uint8Array([FORTE_UNA_SU])]);
  }
  return null;
}
