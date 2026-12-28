// Come scelgono le mosse gli avversari di Diamante, Perla e Platino. Lo script è uno solo, dentro il codice del gioco:
// parole da 32 bit, con salti contati in parole. Si riscrive al suo posto, senza allungarlo.
// Significato dei comandi verificato su https://github.com/pret/pokeplatinum (consultato, nessun codice copiato).
import { u32, type Byte } from "../core/binario.ts";
import { ErroreRom } from "../core/errori.ts";
import type { Rom } from "../core/nds.ts";
import { cambiaOverlay, voceOverlay } from "../core/overlay.ts";
import type { Pezzo } from "../core/patch.ts";
import { cambiQuarta, cambiRagionatiQuarta } from "./cambi.ts";
import { applica } from "./comodita.ts";
import { assemblaBlocchi, assemblaParole, distribuisci, type Voce } from "./script.ts";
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

/**
 * L'attacco che fa più danno guadagna punti contro ogni debolezza, non solo quadrupla. Lo spazio viene da due controlli
 * inutili: il gioco non calcola mai se Centripugno e Sbigoattacco mandano KO.
 */
const NUOVI_ATTACCHI = assemblaParole([
  [C.seEffetto, ESPLODE, "rischiosa"], [C.seEffetto, CENTRIPUGNO, "rischiosa"], [C.seEffetto, SBIGOATTACCO, "rischiosa"],
  "valuta:", [C.seDiverso, DANNO_MAGGIORE, "fine"], [C.seEfficacia, QUADRUPLA, "premio"], [C.seEfficacia, DOPPIA, "premio"], [C.fine],
  "premio:", [C.seCaso, SENZA_PREMIO, "fine"], [C.punti, PREMIO], [C.fine],
  "rischiosa:", [C.seCaso, 51, "valuta"], [C.punti, -2], [C.salta, "valuta"],
  "ko:", [C.seEffetto, ESPLODE, "fine"], [C.seEffetto, IN_TRE_TURNI, "forse"], [C.seEffetto, PRIORITA, "subito"], [C.salta, "quattro"],
  "forse:", [C.seCaso, 170, "fine"], [C.salta, "quattro"],
  "subito:", [C.punti, 2], "quattro:", [C.punti, 4], "fine:", [C.fine],
]);
/** Vale per chiunque sia appena entrato: prima clima e Distortozona, poi schermi e trappole, poi i potenziamenti. */
const NUOVE_APERTURE = assemblaParole([
  [C.appenaEntrato, CHI_ATTACCA], [C.seUguale, 0, "fine"], [C.effetto],
  [C.seNonInElenco, "forti", "campo"], [C.punti, PUNTI.clima], [C.fine],
  "campo:", [C.seNonInElenco, "campi", "potenzia"], [C.punti, PUNTI.campo], [C.fine],
  "potenzia:", [C.seNonInElenco, "potenti", "fine"], [C.seCaso, NON_SI_POTENZIA, "fine"], [C.punti, PUNTI.potenzia], "fine:", [C.fine],
  "forti:", { elenco: [...EFFETTI_CLIMA.map(([effetto]) => effetto), DISTORTOZONA] },
  "campi:", { elenco: EFFETTI_CAMPO },
  // Gli ultimi tre sono mosse della quinta generazione.
  "potenti:", { elenco: EFFETTI_POTENZIANTI.slice(0, 6) },
]);

/** Routine dello script, nell'ordine dei bit di intelligenza; dall'undicesimo in poi alcune sono vuote. */
const TABELLA = 32;
const [VALUTA, CLIMA_INIZIALE, PRIMA_VUOTA, ULTIMA_VUOTA] = [1, 9, 11, 28];
/**
 * Controllo dei PS, Staffetta e disturbo: nel gioco le usano due allenatori in tutto, che qui ricevono comunque mosse
 * nuove. Il loro spazio serve al ragionamento, e chi le chiedeva trova una routine vuota.
 */
const DA_RIUSARE = [8, 6, 10];
/** Quanti valori seguono ogni comando, da 0 a 108; con una lettera (a = 1, b = 2…) l'ultimo è un salto. */
const VALORI_COMANDI = "bbbb1ccccccccccccbbbbbbbbbbaa01011bbbb10010bcc0bbddddbbcccccb01011111010001aa0baaa22bcb2bb10b0011bac12ccc1bb1";
/** Le parole a cui si arriva partendo da quei punti; null se si incontra qualcosa che non è un comando. */
function raggiunte(parole: Int32Array, partenze: readonly number[]): Set<number> | null {
  const viste = new Set<number>();
  const daVedere = [...partenze];
  for (let qui = daVedere.pop(); qui !== undefined; qui = daVedere.pop()) {
    while (!viste.has(qui)) {
      const comando = parole[qui] ?? -1;
      const lettera = VALORI_COMANDI.charCodeAt(comando);
      if (!(lettera >= 0)) return null;
      const salto = lettera >= 97;
      const dopo: number = qui + 1 + (salto ? lettera - 96 : lettera - 48);
      for (let k: number = qui; k < dopo; k++) viste.add(k);
      if (salto) daVedere.push(dopo + parole[dopo - 1]!);
      if (comando === C.fine || comando === C.salta) break;
      qui = dopo;
    }
  }
  return viste;
}

/**
 * Mette il ragionamento nuovo al posto di quelle routine, e lo fa partire dove cominciava la valutazione dei danni.
 * Falso, senza toccare niente, se lo script non è fatto come previsto o se quello spazio serve anche alle altre routine.
 */
function mettiRagionamento(parole: Int32Array, attacchi: number, clima: number, voci: readonly Voce[]): boolean {
  const t = parole.findIndex((_, i) => parole[i + VALUTA] === attacchi - i && parole[i + CLIMA_INIZIALE] === clima - i);
  if (t < 0) return false;
  const inizi = Array.from(parole.slice(t, t + TABELLA), (n) => n + t);
  const vuota = inizi[PRIMA_VUOTA]!;
  if (inizi.length < TABELLA || inizi.slice(PRIMA_VUOTA, ULTIMA_VUOTA + 1).some((n) => n !== vuota)) return false;
  const libere = [DA_RIUSARE[0]!, VALUTA, ...DA_RIUSARE.slice(1)];
  const ancoraUsate = raggiunte(parole, inizi.filter((_, i) => !libere.includes(i)));
  const spazi = libere.map((quale) => {
    const inizio = inizi[quale]!;
    return { inizio, posto: Math.min(...inizi.filter((n) => n > inizio)) - inizio };
  });
  if (!ancoraUsate || spazi.some(({ inizio, posto }) => !(posto > 0) || Array.from({ length: posto }, (_, k) => inizio + k).some((k) => ancoraUsate.has(k)))) return false;
  const pezzi = distribuisci(voci, new Set([C.fine, C.salta]), spazi);
  if (!pezzi) return false;
  for (const { inizio, posto } of spazi) parole.fill(C.fine, inizio, inizio + posto);
  for (const { inizio, parole: nuove } of assemblaBlocchi(pezzi)) parole.set(nuove, inizio);
  for (const quale of DA_RIUSARE) parole[t + quale] = vuota - t;
  parole[t + VALUTA] = spazi[0]!.inizio - t;
  return true;
}

/** Cambia lo script dentro il codice; null se una delle due parti non è quella prevista. */
export function correggiScript(codice: Byte, ragionamento: readonly Voce[] | null = null): { codice: Byte; ragiona: boolean } | null {
  const parole = new Int32Array(codice.length >> 2).map((_, i) => u32(codice, i * 4) | 0);
  const trova = (modello: readonly (number | null)[]) => {
    for (let i = 0; i + modello.length <= parole.length; i++) {
      if (modello.every((p, k) => p === X || parole[i + k] === p)) return i;
    }
    return -1;
  };
  const [attacchi, clima] = [trova(ATTACCHI), trova(CLIMA)];
  if (attacchi < 0 || clima < 0) return null;
  const ragiona = ragionamento !== null && mettiRagionamento(parole, attacchi, clima, ragionamento);
  const nuovo = codice.slice();
  const v = new DataView(nuovo.buffer, nuovo.byteOffset, nuovo.byteLength);
  if (ragiona) parole.forEach((p, i) => v.setInt32(i * 4, p, true));
  const scrivi = (inizio: number, dati: readonly number[], posto: number) => {
    if (dati.length > posto) throw new ErroreRom("modifica_non_valida", "Script degli avversari troppo lungo.");
    for (let i = 0; i < posto; i++) v.setInt32((inizio + i) * 4, dati[i] ?? C.fine, true);
  };
  if (!ragiona) {
    // Il salto per chi manda KO parte dalla quinta parola.
    v.setInt32((attacchi + 4) * 4, TESTA_ATTACCHI + NUOVI_ATTACCHI.dove.get("ko")! - 5, true);
    scrivi(attacchi + TESTA_ATTACCHI, NUOVI_ATTACCHI.parole, ATTACCHI.length - TESTA_ATTACCHI);
  }
  scrivi(clima + TESTA_CLIMA, NUOVE_APERTURE.parole, CLIMA.length - TESTA_CLIMA);
  return { codice: nuovo, ragiona };
}

/** Lo script da solo occupa più di 40 KB: gli overlay più piccoli si saltano. */
const MINIMO = 0xa000;
/**
 * Cerca lo script negli overlay, perché il numero cambia da un gioco all'altro. Null se non c'è o se non entra più al suo posto.
 * `riscriviCambi`: anche la decisione nuova su quando ritirarsi, dalla versione 7.
 */
export async function correggiIntelligenzaQuarta(
  rom: Rom, ragionamento: readonly Voce[] | null = null, riscriviCambi = false,
): Promise<{ id: number; dati: Byte; voce: Pezzo; ragiona: boolean; cambi: boolean; cambiRagionati: boolean } | null> {
  const quanti = u32(rom.intestazione, 0x54) >> 5;
  for (let numero = 0; numero < quanti; numero++) {
    try {
      const { voce } = await voceOverlay(rom, numero);
      if (u32(voce, 8) < MINIMO) continue;
      let fatta: ReturnType<typeof correggiScript> = null;
      let [cambi, cambiRagionati] = [false, false];
      const fatto = await cambiaOverlay(rom, numero, (codice) => {
        fatta = correggiScript(codice, ragionamento);
        if (!fatta || !ragionamento) return fatta?.codice ?? null;
        const nuovi = riscriviCambi ? cambiRagionatiQuarta(fatta.codice) : null;
        cambiRagionati = nuovi !== null;
        const ritocchi = nuovi ?? cambiQuarta(fatta.codice);
        cambi = ritocchi !== null;
        return applica(fatta.codice, ritocchi ?? []);
      });
      const { ragiona } = fatta ?? { ragiona: null };
      if (fatto && ragiona !== null) return { ...fatto, ragiona, cambi, cambiRagionati };
    } catch (e) {
      if (!(e instanceof ErroreRom)) throw e;
    }
  }
  return null;
}
