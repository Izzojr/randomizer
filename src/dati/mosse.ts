import { u16 } from "../core/binario.ts";
import type { Narc } from "../core/narc.ts";

/** Potenza della mossa più forte che una specie conosce a un certo livello. */
export type PotenzaMassima = (specie: number, livello: number) => number;

const FINE = 0xffff;
/** Sonicboom e Ira di Drago tolgono sempre 20 e 40 PS: all'inizio valgono come mosse fortissime. */
const DANNO_FISSO: ReadonlySet<number> = new Set([49, 82]);

export const MOSSA_CUORDILEONE = 526;

/** Mosse delle MT01-95 della quinta generazione, lette da Nero 2 italiana. */
export const MT: readonly number[] = [
  468, 337, 473, 347, 46, 92, 258, 339, 474, 237, 241, 269, 58, 59, 63, 113,
  182, 240, 477, 219, 218, 76, 479, 85, 87, 89, 216, 91, 94, 247, 280, 104,
  115, 482, 53, 188, 201, 126, 317, 332, 259, 263, 488, 156, 213, 168, 490, 496,
  497, 315, 502, 411, 412, 206, 503, 374, 451, 507, 510, 511, 261, 512, 373, 153,
  421, 371, 514, 416, 397, 148, 444, 521, 86, 360, 14, 522, 244, 523, 524, 157,
  404, 525, 526, 398, 138, 447, 207, 365, 369, 164, 430, 433, 528, 249, 555,
];
/** Mosse delle MT01-92 di Diamante, Perla e Platino. */
export const MT_QUARTA: readonly number[] = [
  264, 337, 352, 347, 46, 92, 258, 339, 331, 237, 241, 269, 58, 59, 63, 113,
  182, 240, 202, 219, 218, 76, 231, 85, 87, 89, 216, 91, 94, 247, 280, 104,
  115, 351, 53, 188, 201, 126, 317, 332, 259, 263, 290, 156, 213, 168, 211, 285,
  289, 315, 355, 411, 412, 206, 362, 374, 451, 203, 406, 409, 261, 318, 373, 153,
  421, 371, 278, 416, 397, 148, 444, 419, 86, 360, 14, 446, 244, 445, 399, 157,
  404, 214, 363, 398, 138, 447, 207, 365, 369, 164, 430, 433,
];

export interface Mossa {
  tipo: number;
  /** 0 senza danno, 1 fisica, 2 speciale. */
  categoria: number;
  potenza: number;
  precisione: number;
  /** Sopra lo zero colpisce prima, anche se chi la usa è più lento. */
  priorita: number;
  /** Numero medio di colpi: 1 per quasi tutte le mosse. */
  colpi: number;
}

export interface DatiMosse {
  mossa(numero: number): Mossa;
  /** Tutte le mosse imparate salendo fino a quel livello, dalla prima all'ultima. */
  note(specie: number, livello: number): readonly number[];
  /** Potenza della più forte tra le ultime quattro: quelle che conosce chi non ha mosse assegnate. */
  potenza: PotenzaMassima;
  /** Mosse delle MT, nell'ordine della tabella di compatibilità. */
  mt: readonly number[];
  /** Posto della MT Cuordileone; null se il gioco non ce l'ha. */
  cuordileone: number | null;
}

/** Colpi minimi e massimi nello stesso byte. Con "da 2 a 5" la media del gioco è 3. */
function colpiMedi(dato: number): number {
  const [minimo, massimo] = [dato & 15, dato >> 4];
  return massimo === 0 ? 1 : minimo === massimo ? massimo : 3;
}

/** Voci di `mosseApprese`: mossa e livello, 2 byte ciascuno. */
export function leggiMosse(
  mosseApprese: Narc, mosse: Narc, { mt, cuordileone }: Pick<DatiMosse, "mt" | "cuordileone"> = { mt: MT, cuordileone: MT.indexOf(MOSSA_CUORDILEONE) },
): DatiMosse {
  // Le stesse domande arrivano milioni di volte: ogni risposta si prepara una volta sola.
  const pronte: Mossa[] = [];
  const mossa = (numero: number): Mossa => {
    const d = mosse.file[numero];
    return pronte[numero] ??= {
      tipo: d?.[0] ?? 0, categoria: d?.[2] ?? 0,
      potenza: DANNO_FISSO.has(numero) ? 100 : d?.[3] ?? 0, precisione: d?.[4] ?? 0,
      priorita: ((d?.[6] ?? 0) << 24) >> 24, colpi: colpiMedi(d?.[7] ?? 0),
    };
  };
  const lette = new Map<number, [number, number][]>();
  const leggi = (specie: number) => {
    const elenco: [number, number][] = [];
    const dati = mosseApprese.file[specie];
    if (!dati) return elenco;
    for (let pos = 0; pos + 4 <= dati.length && u16(dati, pos) !== FINE; pos += 4) {
      elenco.push([u16(dati, pos), u16(dati, pos + 2)]);
    }
    return elenco;
  };
  const chiave = (specie: number, livello: number) => specie * 1024 + livello;
  const imparate = new Map<number, readonly number[]>();
  const note = (specie: number, livello: number) => {
    let note = imparate.get(chiave(specie, livello));
    if (!note) {
      let elenco = lette.get(specie);
      if (!elenco) lette.set(specie, elenco = leggi(specie));
      imparate.set(chiave(specie, livello), note = [...new Set(elenco.filter(([, l]) => l <= livello).map(([m]) => m))]);
    }
    return note;
  };
  const potenze = new Map<number, number>();
  const potenza = (specie: number, livello: number) => {
    let massima = potenze.get(chiave(specie, livello));
    if (massima === undefined) {
      potenze.set(chiave(specie, livello), massima = Math.max(0, ...note(specie, livello).slice(-4).map((m) => mossa(m).potenza)));
    }
    return massima;
  };
  return { mossa, note, mt, cuordileone, potenza };
}
