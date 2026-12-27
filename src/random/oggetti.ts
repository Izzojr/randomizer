// Oggetti a terra casuali. Ognuno viene sostituito da uno di valore simile, così all'inizio non si trovano tesori e più
// avanti non si trovano solo Pozioni. Tutto ciò che si può avere una volta sola resta ottenibile, in un altro posto.
import type { Posto } from "../dati/oggetti.ts";
import { casuale, type Casuale } from "./rng.ts";

const tra = (da: number, a: number) => Array.from({ length: a - da + 1 }, (_, i) => da + i);
/** Dal più comune al più prezioso. Servono sempre a qualcosa: niente posta, foulard o bacche inutili. */
const GRADI: readonly (readonly number[])[] = [
  // Pozioni, cure, Ball semplici, repellenti, oggetti per una lotta, cose da vendere per poco.
  [17, 18, 19, 20, 21, 22, 26, 30, 31, 32, 28, 3, 4, 6, 7, 8, 9, 10, 11, 13, 14, 15, 38, 78, 79, 76, ...tra(55, 62), 86, 88, 90, 149, 150, 151, 152, 153, 155, 157, 158],
  // Cure forti, etere, cose da vendere bene, strumenti che rinforzano un tipo, bacche e strumenti da lotta.
  [25, 27, 28, 2, 33, 39, 40, 77, 87, 89, 91, 92, 93, 157, 158, 213, 214, 217, 218, 222, 228, 232, ...tra(237, 251), 253, 265, 266, 267, 269, 276, 281, ...tra(282, 285), 296],
  // Caramelle Rare, vitamine, ricariche complete e gli strumenti più ambiti.
  [23, 24, 29, 41, ...tra(45, 53), 92, 219, 220, 230, 234, 268, 270, 271, 275, 287, 297],
];
const GRADI_QUINTA: readonly (readonly number[])[] = [[...tra(565, 570)], [540, 541, 546, 545, 547], [538, 581]];
/** Si trovano in pochi posti e servono per evolvere, per i fossili o per completare il Pokédex: si spostano, ma non spariscono. */
const UNICI = new Set([
  ...tra(80, 85), ...tra(99, 105), ...tra(107, 111), 135, 136, 216, 221, 223, 225, 226, 227, 231, 233, 235, 252, ...tra(298, 313), ...tra(321, 327), 537,
]);
/** Strumenti che si possono spostare: niente oggetti chiave, MN, Master Ball o numeri vuoti. */
const siSposta = (id: number) => (id >= 2 && id <= 111) || (id >= 135 && id <= 327) || (id >= 537 && id <= 573) || (id >= 580 && id <= 583);
const [PRIMA_MT, ULTIMA_MT] = [328, 419];
/** Le ultime tre MT della quinta generazione hanno un numero lontano dalle altre. */
const MT_FINALI = [618, 619, 620];
/** Numero della MT, contando da zero; -1 se non lo è. */
export const numeroMt = (id: number) => (id >= PRIMA_MT && id <= ULTIMA_MT ? id - PRIMA_MT : MT_FINALI.includes(id) ? 92 + MT_FINALI.indexOf(id) : -1);

export interface OggettiCambiati {
  /** Oggetti cambiati, MT comprese. */
  quanti: number;
  /** MT di prima -> MT di adesso, nello stesso posto: qui sono strumenti, il numero lo dà `numeroMt`. */
  mt: { da: number; a: number }[];
}
/** I numeri delle MT, contando da zero, e la mossa che c'è in quella di adesso. */
export type MtSpostata = OggettiCambiati["mt"][number] & { mossa: number };

const gradoDi = (id: number, gradi: readonly (readonly number[])[]) => {
  const g = gradi.findIndex((elenco) => elenco.includes(id));
  return g >= 0 ? g : UNICI.has(id) ? 2 : 0;
};
/** Di solito lo stesso valore, a volte un colpo di fortuna, più di rado una delusione. */
function gradoNuovo(grado: number, caso: Casuale): number {
  const x = caso.numero();
  return Math.min(2, Math.max(0, grado + (x < 0.12 ? 1 : x > 0.92 ? -1 : 0)));
}

/**
 * `forte`: vero se la MT contiene un attacco potente. Quelle forti si scambiano solo tra loro, così all'inizio non
 * se ne trovano. Modifica gli elementi di `posti`.
 */
export function mescolaOggetti(posti: Posto[], generazione: 4 | 5, seme: string, forte: (mt: number) => boolean): OggettiCambiati {
  const caso = casuale(seme, "oggetti");
  const mescola = <T>(elenco: readonly T[]) => {
    const resto = [...elenco];
    return Array.from(elenco, () => resto.splice(Math.floor(caso.numero() * resto.length), 1)[0]!);
  };
  const cambiati: OggettiCambiati = { quanti: 0, mt: [] };
  const metti = (p: Posto, id: number) => {
    if (p.id !== id) cambiati.quanti++;
    p.id = id;
  };

  for (const potente of [true, false]) {
    const conMt = posti.filter((p) => numeroMt(p.id) >= 0 && forte(numeroMt(p.id)) === potente);
    mescola(conMt.map((p) => p.id)).forEach((a, i) => {
      const da = conMt[i]!.id;
      if (da !== a) cambiati.mt.push({ da, a });
      metti(conMt[i]!, a);
    });
  }

  const gradi = GRADI.map((elenco, i) => [...elenco, ...(generazione === 5 ? GRADI_QUINTA[i]! : [])]);
  const liberi = posti.filter((p) => siSposta(p.id));
  const unici = mescola(liberi.filter((p) => UNICI.has(p.id)).map((p) => p.id));
  const usi = new Map<number, number>();
  // I pezzi unici finiscono dove prima c'era qualcosa di valore; se i posti buoni non bastano, dove capita.
  const inOrdine = mescola(liberi).sort((a, b) => Number(gradoDi(b.id, gradi) > 0) - Number(gradoDi(a.id, gradi) > 0));
  const buoni = inOrdine.filter((p) => gradoDi(p.id, gradi) > 0).length;
  const perUnici = new Set(mescola(inOrdine.slice(0, Math.max(buoni, unici.length))).slice(0, unici.length));
  for (const p of inOrdine) {
    if (perUnici.has(p)) {
      metti(p, unici.pop()!);
      continue;
    }
    const elenco = gradi[gradoNuovo(gradoDi(p.id, gradi), caso)]!;
    const meno = Math.min(...elenco.map((id) => usi.get(id) ?? 0));
    // Tra quelli usciti meno volte: così si trova un po' di tutto.
    const scelto = caso.scegli(elenco.filter((id) => (usi.get(id) ?? 0) <= meno + 1));
    usi.set(scelto, (usi.get(scelto) ?? 0) + 1);
    metti(p, scelto);
  }
  cambiati.mt.sort((a, b) => a.da - b.da);
  return cambiati;
}
