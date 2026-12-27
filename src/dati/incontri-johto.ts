// Incontri di HeartGold e SoulSilver: una zona ha tre elenchi per l'erba (mattina, giorno, notte), la radio, le
// apparizioni di massa e la rottura delle rocce. Qui diventa due blocchi nella forma della quinta generazione.
// Posizioni dei dati da Universal Pokémon Randomizer FVX (GPL-3.0), Gen4RomHandler.java:
// https://github.com/upr-fvx/universal-pokemon-randomizer-fvx
import { scriviU16, u16, uguali, type Byte } from "../core/binario.ts";
import { ErroreRom } from "../core/errori.ts";
import { DIM_BLOCCO } from "./incontri.ts";
import { postoIn, ULTIMA_QUARTA, type FormaZone } from "./quarta.ts";

const DIM_ZONA = 196;
const POSTI_ERBA = 12;
/** Le frequenze, un byte l'una: con zero quel tipo di incontro non esiste e i suoi posti non contano. */
const FREQUENZA = { erba: 0, surf: 1, rocce: 2, amoVecchio: 3, amoBuono: 4, superAmo: 5 } as const;
const LIVELLI_ERBA = 8;
/** Da qui 12 specie; i livelli sono gli stessi a tutte le ore. */
const MATTINA = 20, GIORNO = 44, NOTTE = 68;

/** Dove finisce un posto: blocco, gruppo e indice. */
type Arrivo = readonly [blocco: 0 | 1, gruppo: number, indice: number];
const posizione = ([blocco, gruppo, indice]: Arrivo) => blocco * DIM_BLOCCO + postoIn(gruppo, indice);

/** Elenchi con livello minimo, massimo e specie per ogni posto. */
const CON_LIVELLI = [
  { frequenza: FREQUENZA.surf, pos: 100, quanti: 5, blocco: 0, gruppo: 3 },
  { frequenza: FREQUENZA.rocce, pos: 120, quanti: 2, blocco: 1, gruppo: 1 },
  { frequenza: FREQUENZA.amoVecchio, pos: 128, quanti: 5, blocco: 0, gruppo: 5 },
  { frequenza: FREQUENZA.amoBuono, pos: 148, quanti: 5, blocco: 0, gruppo: 4 },
  { frequenza: FREQUENZA.superAmo, pos: 168, quanti: 5, blocco: 0, gruppo: 6 },
] as const;

/** Specie che in certi momenti prendono il posto di altre: hanno i livelli del posto che occupano. */
interface Alternativa { frequenza: number; pos: number; livelli: readonly [minimo: number, massimo: number]; arrivo: Arrivo }
const erba = (posto: number) => [LIVELLI_ERBA + posto, LIVELLI_ERBA + posto] as const;
const ALTERNATIVE: readonly Alternativa[] = [
  // Musica di Hoenn e di Sinnoh alla radio, apparizioni di massa.
  { frequenza: FREQUENZA.erba, pos: 92, livelli: erba(2), arrivo: [0, 2, 2] },
  { frequenza: FREQUENZA.erba, pos: 94, livelli: erba(4), arrivo: [0, 2, 4] },
  { frequenza: FREQUENZA.erba, pos: 96, livelli: erba(3), arrivo: [0, 2, 3] },
  { frequenza: FREQUENZA.erba, pos: 98, livelli: erba(5), arrivo: [0, 2, 5] },
  { frequenza: FREQUENZA.erba, pos: 188, livelli: erba(0), arrivo: [0, 2, 0] },
  { frequenza: FREQUENZA.surf, pos: 190, livelli: [100, 101], arrivo: [1, 3, 0] },
  // Pesca di notte e pesci in massa.
  { frequenza: FREQUENZA.amoBuono, pos: 192, livelli: [160, 161], arrivo: [1, 5, 0] },
  { frequenza: FREQUENZA.amoVecchio, pos: 194, livelli: [128, 129], arrivo: [1, 5, 1] },
];
const ORE = [[GIORNO, 0, 0], [MATTINA, 0, 1], [NOTTE, 1, 0]] as const;

/** Una zona con dati senza senso risulta vuota, e quindi resta com'è. */
function traduci(z: Uint8Array, numero: number): Byte {
  if (z.length !== DIM_ZONA) throw new ErroreRom("formato_inatteso", `Zona ${numero} di ${z.length} byte.`);
  const d = new Uint8Array(DIM_BLOCCO * 2);
  let sensata = true;
  const metti = (arrivo: Arrivo, specie: number, minimo: number, massimo: number) => {
    sensata &&= specie <= ULTIMA_QUARTA;
    const pos = posizione(arrivo);
    scriviU16(d, pos, specie);
    d[pos + 2] = minimo;
    d[pos + 3] = massimo;
  };
  if (z[FREQUENZA.erba]! > 0) {
    for (const [pos, blocco, gruppo] of ORE) {
      for (let i = 0; i < POSTI_ERBA; i++) {
        metti([blocco, gruppo, i], u16(z, pos + i * 2), z[LIVELLI_ERBA + i]!, z[LIVELLI_ERBA + i]!);
      }
    }
  }
  for (const e of CON_LIVELLI) {
    if (z[e.frequenza] === 0) continue;
    for (let i = 0; i < e.quanti; i++) {
      const p = e.pos + i * 4;
      metti([e.blocco, e.gruppo, i], u16(z, p + 2), z[p]!, z[p + 1]!);
    }
  }
  for (const { frequenza, pos, livelli: [minimo, massimo], arrivo } of ALTERNATIVE) {
    if (z[frequenza]! > 0) metti(arrivo, u16(z, pos), z[minimo]!, z[massimo]!);
  }
  return sensata ? d : new Uint8Array(DIM_BLOCCO * 2);
}

function riporta(originale: Byte, nuova: Uint8Array, numero: number): Byte {
  if (uguali(traduci(originale, numero), nuova)) return originale;
  const z = originale.slice();
  const specie = (pos: number, arrivo: Arrivo) => scriviU16(z, pos, u16(nuova, posizione(arrivo)));
  if (z[FREQUENZA.erba]! > 0) {
    for (const [pos, blocco, gruppo] of ORE) {
      for (let i = 0; i < POSTI_ERBA; i++) specie(pos + i * 2, [blocco, gruppo, i]);
    }
    for (let i = 0; i < POSTI_ERBA; i++) z[LIVELLI_ERBA + i] = nuova[posizione([0, 0, i]) + 2]!;
  }
  for (const e of CON_LIVELLI) {
    if (z[e.frequenza] === 0) continue;
    for (let i = 0; i < e.quanti; i++) {
      const [p, arrivo] = [e.pos + i * 4, [e.blocco, e.gruppo, i] as const];
      specie(p + 2, arrivo);
      z.set(nuova.subarray(posizione(arrivo) + 2, posizione(arrivo) + 4), p);
    }
  }
  for (const { frequenza, pos, arrivo } of ALTERNATIVE) if (z[frequenza]! > 0) specie(pos, arrivo);
  return z;
}

export const ZONE_JOHTO: FormaZone = { traduci, riporta, lunga: DIM_BLOCCO * 2 };
