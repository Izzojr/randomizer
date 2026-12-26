import { BABY, METODO, type Evoluzione, type Specie } from "../dati/specie.ts";
import { LIVELLO_SCAMBIO } from "./evoluzioni.ts";
import type { Casuale } from "./rng.ts";

/** Livello da cui consideriamo plausibile un'evoluzione; null = non si applica in automatico. */
export function soglia(e: Evoluzione): number | null {
  switch (e.metodo) {
    case METODO.livello: case 9: case 10: case 11: case 12: case 13: case 14:
      return e.parametro;
    case 1: case 2: case 3: // amicizia
      return 25;
    case METODO.scambio: case METODO.scambioConStrumento: case METODO.scambioReciproco:
      return LIVELLO_SCAMBIO;
    case 15: case 17: case 18: case 23: case 24: // Shedinja e casi legati al sesso
      return null;
    default: // pietre e condizioni particolari
      return 30;
  }
}

/** Come sarebbe quel Pokémon a quel livello, dopo tutte le evoluzioni possibili. */
export function evolvi(
  id: number, livello: number, specie: readonly Specie[], caso: Casuale,
): number {
  for (let passi = 0; passi < 3; passi++) {
    const possibili = specie[id]!.evoluzioni.filter((e) => {
      const s = soglia(e);
      return s !== null && s <= livello;
    });
    if (possibili.length === 0) break;
    id = caso.scegli(possibili).specie;
  }
  return id;
}

const CATTURA_DIFFICILE = 45;

export interface Famiglie {
  /** Livello più basso a cui ha senso incontrare la specie. */
  livelloMinimo: number[];
  /** Specie della stessa famiglia hanno lo stesso numero. */
  famiglia: number[];
  /** Forme base deboli che diventano molto forti: incontri ambiti. */
  gemme: Set<number>;
  /** Famiglie difficili da catturare (Ditto, Eevee, gli starter…): mai incontri comuni. */
  speciali: Set<number>;
  /** Forza dell'evoluzione più forte della stessa famiglia. */
  forzaFinale: number[];
}

export function analizzaFamiglie(specie: readonly Specie[]): Famiglie {
  const livelloMinimo = specie.map(() => 1);
  const famiglia = specie.map((s) => s.id);
  const radice = (id: number): number =>
    famiglia[id] === id ? id : (famiglia[id] = radice(famiglia[id]!));
  const evoluto = new Set<number>();

  // Tre passate bastano per le catene più lunghe (base, intermedia, finale).
  for (let passata = 0; passata < 3; passata++) {
    for (const s of specie) {
      for (const e of s.evoluzioni) {
        if (!specie[e.specie]) continue;
        famiglia[radice(e.specie)] = radice(s.id);
        evoluto.add(e.specie);
        const minimo = Math.max(livelloMinimo[s.id]!, soglia(e) ?? 30);
        livelloMinimo[e.specie] = Math.max(livelloMinimo[e.specie]!, minimo);
      }
    }
  }
  specie.forEach((s) => radice(s.id));

  const massimo = new Map<number, number>();
  for (const s of specie) {
    massimo.set(famiglia[s.id]!, Math.max(massimo.get(famiglia[s.id]!) ?? 0, s.forza));
  }
  const gemme = new Set(specie
    .filter((s) => s.id > 0 && !evoluto.has(s.id) && s.evoluzioni.length > 0 &&
      s.forza <= 360 && massimo.get(famiglia[s.id]!)! >= 500)
    .map((s) => s.id));
  const forzaFinale = specie.map((s) => massimo.get(famiglia[s.id]!)!);
  // Conta la forma base; se è un baby, quella che lo segue (Snorlax, non Munchlax).
  const difficili = new Set<number>();
  for (const s of specie) {
    if (s.id === 0 || evoluto.has(s.id)) continue;
    const prime = BABY.has(s.id) ? s.evoluzioni.flatMap((e) => specie[e.specie] ?? []) : [s];
    if (prime.some((p) => p.cattura <= CATTURA_DIFFICILE)) difficili.add(famiglia[s.id]!);
  }
  const speciali = new Set(specie.filter((s) => difficili.has(famiglia[s.id]!)).map((s) => s.id));
  return { livelloMinimo, famiglia, gemme, speciali, forzaFinale };
}

/** Forza massima (somma delle statistiche) per un Pokémon di quel livello. */
export const tettoForza = (livello: number) => 330 + 7 * livello;

/**
 * Potenza massima delle mosse avversarie all'inizio, quando chi gioca ha solo Azione (50).
 * Senza questo limite un Exeggcute al livello 6 userebbe Baraonda, potenza 90. Nel gioco
 * originale i primi allenatori arrivano a Morso (60) dal livello 6.
 */
export const tettoPotenza = (livello: number) => (livello < 6 ? 50 : livello < 16 ? 65 : Infinity);

/** Sotto questa potenza un avversario non è una minaccia. */
export const pisoPotenza = (livello: number) => (livello < 10 ? 35 : livello < 20 ? 40 : livello < 30 ? 50 : 60);

/** Forza minima di un avversario, circa un decimo sotto la media del gioco originale a quel livello. */
export const pisoForza = (livello: number) => Math.min(420, 248 + 2.9 * livello);
