import { u16 } from "../core/binario.ts";
import { ErroreRom } from "../core/errori.ts";
import type { Narc } from "../core/narc.ts";

export const ULTIMA_SPECIE = 649;
export const DIM_EVOLUZIONI = 42;

/** Metodi di evoluzione della quinta generazione (da confermare sulla ROM reale). */
export const METODO = {
  nessuno: 0, livello: 4, scambio: 5, scambioConStrumento: 6, scambioReciproco: 7, pietra: 8,
  strumentoDiGiorno: 19, strumentoDiNotte: 20, conCompagno: 22,
} as const;

export const LEGGENDARI: ReadonlySet<number> = new Set([
  144, 145, 146, 150, 151, 243, 244, 245, 249, 250, 251,
  377, 378, 379, 380, 381, 382, 383, 384, 385, 386,
  480, 481, 482, 483, 484, 485, 486, 487, 488, 489, 490, 491, 492, 493, 494,
  638, 639, 640, 641, 642, 643, 644, 645, 646, 647, 648, 649,
]);

/** Pokémon baby: troppo deboli per una squadra avversaria. */
export const BABY: ReadonlySet<number> = new Set([
  172, 173, 174, 175, 236, 238, 239, 240, 298, 360, 406, 433, 438, 439, 440, 446, 447, 458,
]);

/** Pesci e altre creature che non possono stare fuori dall'acqua. */
export const SOLO_ACQUA: ReadonlySet<number> = new Set([
  72, 73, 86, 87, 90, 91, 116, 117, 118, 119, 120, 121, 129, 130, 131, 138, 139, 170, 171, 211, 222,
  223, 224, 226, 230, 318, 319, 320, 321, 339, 340, 349, 350, 366, 367, 368, 369, 370, 382, 456, 457,
  458, 489, 490, 535, 550, 592, 593, 594,
]);
const TIPO_ACQUA = 10;
/** Nuotano anche senza essere di tipo Acqua: la linea di Dratini e Stunfisk, come nel gioco originale. */
const NUOTATORI: ReadonlySet<number> = new Set([147, 148, 149, 618]);
/** I tipi che la specie ha nel gioco originale, anche quando quelli casuali li hanno cambiati. */
export const tipiVeri = (s: Pick<Specie, "tipi" | "tipiOriginali">) => s.tipiOriginali ?? s.tipi;
export const nuota = (s: Pick<Specie, "id" | "tipi" | "tipiOriginali">) => tipiVeri(s).includes(TIPO_ACQUA) || NUOTATORI.has(s.id);

export interface Evoluzione {
  metodo: number;
  parametro: number;
  specie: number;
}

export interface Specie {
  id: number;
  /** Somma delle sei statistiche di base: la nostra misura di forza. */
  forza: number;
  /** Tasso di cattura: più è basso, più è difficile. */
  cattura: number;
  ps: number;
  attacco: number;
  difesa: number;
  velocita: number;
  attaccoSpeciale: number;
  difesaSpeciale: number;
  tipi: number[];
  /** Solo con i tipi casuali. Servono dove conta il gioco vero: tema delle zone, tipo delle palestre, chi sa nuotare. */
  tipiOriginali?: number[];
  /** Le due abilità normali e quella nascosta; 0 se manca. */
  abilita: number[];
  evoluzioni: Evoluzione[];
  /** Compatibilità MT/MN, un bit per macchina. */
  macchine: Uint8Array;
}

const inatteso = (motivo: string) => new ErroreRom("formato_inatteso", motivo);

export function leggiEvoluzioni(dati: Uint8Array): Evoluzione[] {
  const evoluzioni: Evoluzione[] = [];
  for (let pos = 0; pos < DIM_EVOLUZIONI; pos += 6) {
    const metodo = u16(dati, pos);
    const specie = u16(dati, pos + 4);
    if (metodo !== METODO.nessuno && specie >= 1 && specie <= ULTIMA_SPECIE) {
      evoluzioni.push({ metodo, parametro: u16(dati, pos + 2), specie });
    }
  }
  return evoluzioni;
}

/** Elenco indicizzato per numero di specie; la posizione 0 non si usa. */
export function leggiSpecie(statistiche: Narc, evoluzioni: Narc): Specie[] {
  if (statistiche.file.length <= ULTIMA_SPECIE || evoluzioni.file.length <= ULTIMA_SPECIE) {
    throw inatteso("Meno specie del previsto.");
  }
  return Array.from({ length: ULTIMA_SPECIE + 1 }, (_, id) => {
    const s = statistiche.file[id]!;
    const e = evoluzioni.file[id]!;
    if (s.length < 0x38 || e.length < DIM_EVOLUZIONI) throw inatteso(`Dati corti: specie ${id}.`);
    return {
      id,
      forza: s[0]! + s[1]! + s[2]! + s[3]! + s[4]! + s[5]!,
      cattura: s[8]!,
      ps: s[0]!,
      attacco: s[1]!,
      difesa: s[2]!,
      velocita: s[3]!,
      attaccoSpeciale: s[4]!,
      difesaSpeciale: s[5]!,
      tipi: [...new Set([s[6]!, s[7]!])],
      abilita: [s[24]!, s[25]!, s[26]!],
      evoluzioni: leggiEvoluzioni(e),
      macchine: s.slice(0x28, 0x38),
    };
  });
}

/** Bit delle MN nella tabella di compatibilità: MT01-95, poi MN01-06 (confermato su Nero 2 italiana). */
export const MN = { taglio: 95, surf: 97, forza: 98 } as const;

export const impara = (s: Specie, bit: number) => ((s.macchine[bit >> 3]! >> (bit & 7)) & 1) === 1;
