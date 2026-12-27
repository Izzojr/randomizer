import { scriviU16, u16 } from "../core/binario.ts";
import { ErroreRom } from "../core/errori.ts";
import type { Narc } from "../core/narc.ts";
import { DIM_EVOLUZIONI, METODO, ULTIMA_SPECIE } from "../dati/specie.ts";

export const LIVELLO_SCAMBIO = 37;
const PIETRAIDRICA = 84;
/**
 * Evoluzioni che chiedono un posto preciso (campo magnetico, Roccia Muschio, Roccia Ghiaccio) e la pietra che le
 * sostituisce dove quel posto non c'è: Pietratuono, Pietrafoglia, Pietralbore.
 */
const IN_UN_LUOGO: Readonly<Record<number, number>> = { 25: 83, 26: 85, 27: 109 };
/** Karrablast e Shelmet si scambiano tra loro: serve avere l'altro in squadra. */
const COMPAGNI: Record<number, number> = { 588: 616, 616: 588 };

export interface EvoluzioneCambiata {
  da: number;
  a: number;
  come: "livello" | "strumento" | "pietra" | "compagno";
  /** Livello, numero dello strumento o specie del compagno. */
  valore: number;
}

/** Gli strumenti che servono per le evoluzioni cambiate, ognuno una volta sola. */
export const strumentiPerEvolvere = (cambiate: readonly EvoluzioneCambiata[]): number[] =>
  [...new Set(cambiate.filter((e) => e.come === "strumento" || e.come === "pietra").map((e) => e.valore))];

/**
 * Sostituisce ogni evoluzione per scambio con una ottenibile da soli. Modifica `narc.file`.
 * `senzaLuoghi`: in quel gioco mancano i posti che servono ad alcune evoluzioni, quindi cambiano anche quelle.
 */
export function senzaScambi(narc: Narc, senzaLuoghi = false): EvoluzioneCambiata[] {
  const cambiate: EvoluzioneCambiata[] = [];
  for (let id = 1; id <= ULTIMA_SPECIE && id < narc.file.length; id++) {
    const originale = narc.file[id]!;
    if (originale.length < DIM_EVOLUZIONI) continue;
    const dati = originale.slice();
    const posizioni = Array.from({ length: DIM_EVOLUZIONI / 6 }, (_, i) => i * 6);
    const metodo = (pos: number) => u16(dati, pos);
    const scrivi = (pos: number, m: number, parametro: number, specie: number) => {
      scriviU16(dati, pos, m);
      scriviU16(dati, pos + 2, parametro);
      scriviU16(dati, pos + 4, specie);
    };
    const haLivello = posizioni.some((p) => metodo(p) === METODO.livello);
    let cambiata = false;

    for (const pos of posizioni) {
      const m = metodo(pos);
      const parametro = u16(dati, pos + 2);
      const a = u16(dati, pos + 4);
      if (m === METODO.scambio) {
        scrivi(pos, METODO.livello, LIVELLO_SCAMBIO, a);
        cambiate.push({ da: id, a, come: "livello", valore: LIVELLO_SCAMBIO });
      } else if (m === METODO.scambioReciproco) {
        const compagno = COMPAGNI[id];
        if (compagno === undefined) {
          throw new ErroreRom("formato_inatteso", `Scambio reciproco inatteso: specie ${id}.`);
        }
        scrivi(pos, METODO.conCompagno, compagno, a);
        cambiate.push({ da: id, a, come: "compagno", valore: compagno });
      } else if (m === METODO.scambioConStrumento && haLivello) {
        // Slowpoke evolve già salendo di livello: con uno strumento in mano vincerebbe
        // sempre una sola delle due evoluzioni. Per Slowking si usa la Pietraidrica.
        scrivi(pos, METODO.pietra, PIETRAIDRICA, a);
        cambiate.push({ da: id, a, come: "pietra", valore: PIETRAIDRICA });
      } else if (m === METODO.scambioConStrumento) {
        const libero = posizioni.find((p) => metodo(p) === METODO.nessuno);
        if (libero === undefined) {
          throw new ErroreRom("formato_inatteso", `Troppe evoluzioni: specie ${id}.`);
        }
        // Due voci, giorno e notte: funziona a qualsiasi ora.
        scrivi(pos, METODO.strumentoDiGiorno, parametro, a);
        scrivi(libero, METODO.strumentoDiNotte, parametro, a);
        cambiate.push({ da: id, a, come: "strumento", valore: parametro });
      } else if (senzaLuoghi && IN_UN_LUOGO[m] !== undefined) {
        const pietra = IN_UN_LUOGO[m]!;
        scrivi(pos, METODO.pietra, pietra, a);
        cambiate.push({ da: id, a, come: "pietra", valore: pietra });
      } else continue;
      cambiata = true;
    }
    if (cambiata) narc.file[id] = dati;
  }
  return cambiate;
}
