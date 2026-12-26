// Come scelgono le mosse gli avversari di Diamante, Perla e Platino. Lo script è uno solo, dentro il codice del gioco:
// parole da 32 bit, con salti contati in parole. Si riscrive al suo posto, senza allungarlo.
// Significato dei comandi verificato su https://github.com/pret/pokeplatinum (consultato, nessun codice copiato).
import { u32, type Byte } from "../core/binario.ts";
import { ErroreRom } from "../core/errori.ts";
import type { Rom } from "../core/nds.ts";
import { cambiaOverlay, voceOverlay } from "../core/overlay.ts";
import type { Pezzo } from "../core/patch.ts";
import {
  CHI_ATTACCA, DANNO_MAGGIORE, DISTORTOZONA, EFFETTI_CAMPO, EFFETTI_CLIMA, EFFETTI_POTENZIANTI, NON_SI_POTENZIA, PREMIO, PUNTI, SENZA_PREMIO,
} from "./intelligenza.ts";

const C = {
  seCaso: 0, punti: 4, seUguale: 19, seDiverso: 20, seNonInElenco: 26, effetto: 40, seEfficacia: 43, seEffetto: 47,
  appenaEntrato: 67, salta: 76, fine: 77,
} as const;
/** Efficacia di una mossa, partendo da 40. */
const [DOPPIA, QUADRUPLA] = [80, 160];
/** Effetti di Esplosione, Centripugno, Sbigoattacco, Divinazione e Attacco Rapido. */
const [ESPLODE, CENTRIPUGNO, SBIGOATTACCO, IN_TRE_TURNI, PRIORITA] = [7, 170, 248, 148, 103];
const FINE_ELENCO = -1;

/** Una parola qualunque: i salti verso il resto dello script cambiano da un gioco all'altro. */
const X = null;
const PER_KO = 31;
/** Valuta i danni (esportato per le prove). Il premio per l'efficacia c'è solo contro una debolezza quadrupla. */
export const ATTACCHI: readonly (number | null)[] = [
  81, X, 53, 0, PER_KO, 32, 0, 19, 1, X,
  47, 7, 8, 47, 170, 5, 47, 248, 2, 76, 5, 0, 51, 2, 4, -2, 43, 160, 1, 77, 0, 80, 29, 4, 2, 77,
  47, 7, 23, 47, 170, 11, 47, 248, 8, 47, 148, 5, 47, 103, 7, 76, 7, 0, 170, 6, 76, 2, 4, 2, 4, 4, 77,
];
/** Prepara il clima, ma solo nel primissimo turno della lotta. */
export const CLIMA: readonly (number | null)[] = [
  81, X, 29, 20, 0, 43, 47, 137, 9, 47, 136, 12, 47, 115, 15, 47, 164, 18,
  46, 19, 1, 27, 76, 18, 46, 19, 2, 21, 76, 12, 46, 19, 3, 15, 76, 6, 46, 19, 4, 9, 76, 0,
  67, 1, 19, 0, 2, 4, 5, 77,
];
/** Parole da lasciare in testa: valgono anche per lo script nuovo. */
const [TESTA_ATTACCHI, TESTA_CLIMA] = [10, 2];

type Parola = number | string;
/** Sostituisce le etichette con la distanza dalla prima parola dopo il comando. `"a:"` segna un punto, `"a"` ci porta. */
function assembla(comandi: readonly (readonly Parola[] | string)[]): { parole: number[]; dove: Map<string, number> } {
  const dove = new Map<string, number>();
  let qui = 0;
  for (const c of comandi) {
    if (typeof c === "string") dove.set(c.slice(0, -1), qui);
    else qui += c.length;
  }
  qui = 0;
  const parole = comandi.flatMap((c) => {
    if (typeof c === "string") return [];
    qui += c.length;
    return c.map((p) => (typeof p === "string" ? dove.get(p)! - qui : p));
  });
  return { parole, dove };
}

/**
 * L'attacco che fa più danno guadagna punti contro ogni debolezza, non solo quadrupla. Lo spazio viene da due controlli
 * inutili: il gioco non calcola mai se Centripugno e Sbigoattacco mandano KO.
 */
const NUOVI_ATTACCHI = assembla([
  [C.seEffetto, ESPLODE, "rischiosa"], [C.seEffetto, CENTRIPUGNO, "rischiosa"], [C.seEffetto, SBIGOATTACCO, "rischiosa"],
  "valuta:", [C.seDiverso, DANNO_MAGGIORE, "fine"], [C.seEfficacia, QUADRUPLA, "premio"], [C.seEfficacia, DOPPIA, "premio"], [C.fine],
  "premio:", [C.seCaso, SENZA_PREMIO, "fine"], [C.punti, PREMIO], [C.fine],
  "rischiosa:", [C.seCaso, 51, "valuta"], [C.punti, -2], [C.salta, "valuta"],
  "ko:", [C.seEffetto, ESPLODE, "fine"], [C.seEffetto, IN_TRE_TURNI, "forse"], [C.seEffetto, PRIORITA, "subito"], [C.salta, "quattro"],
  "forse:", [C.seCaso, 170, "fine"], [C.salta, "quattro"],
  "subito:", [C.punti, 2], "quattro:", [C.punti, 4], "fine:", [C.fine],
]);
/** Vale per chiunque sia appena entrato: prima clima e Distortozona, poi schermi e trappole, poi i potenziamenti. */
const NUOVE_APERTURE = assembla([
  [C.appenaEntrato, CHI_ATTACCA], [C.seUguale, 0, "fine"], [C.effetto],
  [C.seNonInElenco, "forti", "campo"], [C.punti, PUNTI.clima], [C.fine],
  "campo:", [C.seNonInElenco, "campi", "potenzia"], [C.punti, PUNTI.campo], [C.fine],
  "potenzia:", [C.seNonInElenco, "potenti", "fine"], [C.seCaso, NON_SI_POTENZIA, "fine"], [C.punti, PUNTI.potenzia], "fine:", [C.fine],
  "forti:", [...EFFETTI_CLIMA.map(([effetto]) => effetto), DISTORTOZONA, FINE_ELENCO],
  "campi:", [...EFFETTI_CAMPO, FINE_ELENCO],
  // Gli ultimi tre sono mosse della quinta generazione.
  "potenti:", [...EFFETTI_POTENZIANTI.slice(0, 6), FINE_ELENCO],
]);

/** Cambia lo script dentro il codice; null se una delle due parti non è quella prevista. */
export function correggiScript(codice: Byte): Byte | null {
  const parole = new Int32Array(codice.length >> 2).map((_, i) => u32(codice, i * 4) | 0);
  const trova = (modello: readonly (number | null)[]) => {
    for (let i = 0; i + modello.length <= parole.length; i++) {
      if (modello.every((p, k) => p === X || parole[i + k] === p)) return i;
    }
    return -1;
  };
  const [attacchi, clima] = [trova(ATTACCHI), trova(CLIMA)];
  if (attacchi < 0 || clima < 0) return null;
  const nuovo = codice.slice();
  const v = new DataView(nuovo.buffer, nuovo.byteOffset, nuovo.byteLength);
  const scrivi = (inizio: number, dati: readonly number[], posto: number) => {
    if (dati.length > posto) throw new ErroreRom("modifica_non_valida", "Script degli avversari troppo lungo.");
    for (let i = 0; i < posto; i++) v.setInt32((inizio + i) * 4, dati[i] ?? C.fine, true);
  };
  // Il salto per chi manda KO parte dalla quinta parola.
  v.setInt32((attacchi + 4) * 4, TESTA_ATTACCHI + NUOVI_ATTACCHI.dove.get("ko")! - 5, true);
  scrivi(attacchi + TESTA_ATTACCHI, NUOVI_ATTACCHI.parole, ATTACCHI.length - TESTA_ATTACCHI);
  scrivi(clima + TESTA_CLIMA, NUOVE_APERTURE.parole, CLIMA.length - TESTA_CLIMA);
  return nuovo;
}

/** Lo script da solo occupa più di 40 KB: gli overlay più piccoli si saltano. */
const MINIMO = 0xa000;
/** Cerca lo script negli overlay, perché il numero cambia da un gioco all'altro. Null se non c'è o se non entra più al suo posto. */
export async function correggiIntelligenzaQuarta(rom: Rom): Promise<{ id: number; dati: Byte; voce: Pezzo } | null> {
  const quanti = u32(rom.intestazione, 0x54) >> 5;
  for (let numero = 0; numero < quanti; numero++) {
    try {
      const { voce } = await voceOverlay(rom, numero);
      if (u32(voce, 8) < MINIMO) continue;
      let trovato = false;
      const fatto = await cambiaOverlay(rom, numero, (codice) => {
        const nuovo = correggiScript(codice);
        trovato = nuovo !== null;
        return nuovo;
      });
      if (trovato) return fatto;
    } catch (e) {
      if (!(e instanceof ErroreRom)) throw e;
    }
  }
  return null;
}
