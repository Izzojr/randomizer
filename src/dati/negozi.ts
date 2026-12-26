import { scriviU16, u16, u32, type Byte } from "../core/binario.ts";
import { ErroreRom } from "../core/errori.ts";
import type { Narc } from "../core/narc.ts";
import type { DatiNegozi, NegoziNelCodice } from "../giochi/profili.ts";

/** Prezzi nuovi. Rivendendo si prende la metà, quindi nessuno di questi permette di guadagnare. */
export const PREZZI: Readonly<Record<number, number>> = {
  50: 800, // Caramella Rara
  149: 100, 150: 100, 151: 100, 152: 100, 153: 100, // bacche contro un solo stato
  155: 100, 157: 600, 158: 400, // Baccarancia, Baccaprugna, Baccacedro
  237: 1500, 238: 1500, 239: 1500, 241: 1500, 242: 1500, 243: 1500, 244: 1500, 249: 1500, 251: 1500,
  275: 2000, 538: 4000, 268: 5000, 234: 8000, 270: 8000, 220: 9000, 287: 9000, 297: 9000,
  221: 2100, 226: 2100, 227: 2100, 233: 2100, 252: 2100,
};

const STATI = [149, 150, 151, 152, 153];
const PIETRE = [80, 81, 82, 83, 84, 85, 107, 108, 109];

export interface NegozioNuovo {
  /** Chiave del nome in `riepilogo.luoghi`. */
  negozio: string;
  oggetti: { id: number; prezzo: number }[];
}

/** Assortimento dei banchi secondari, nell'ordine del viaggio: numero del negozio e strumenti, dal più semplice al più forte. */
const ASSORTIMENTO: readonly (readonly [number, readonly number[]])[] = [
  [27, [155, ...STATI, 50]],
  [30, [155, ...STATI, 50, 251, 239, 249, 243, 275]],
  [28, [14, 6, 155, 158, 50, 251, 241, 244, 238, 275]],
  [9, [14, 6, 8, 158, 157, 50, 275, 538, 82, 83, 84, 85]],
  [11, [6, 8, 13, 158, 157, 50, 275, 538, 268, 80, 81]],
  [31, [14, 8, 13, 158, 157, 50, 237, 242, 107, 108, 109]],
  [18, [11, 7, 158, 157, 50, 234, 270, ...PIETRE.slice(0, 4)]],
  [14, [13, 10, 15, 158, 157, 50, 234, 270, 226, 227, 252]],
  [29, [11, 7, 6, 158, 157, 50, 234, 270, 220, 287, 297]],
  [15, [13, 15, 10, 158, 157, 50, 234, 270, 275]],
  [16, [13, 15, 10, 158, 157, 50, 234, 270, 275]],
  [13, [13, 10, 15, 158, 157, 50, 234, 221, 233, 235]],
];

/**
 * Gli strumenti per le evoluzioni senza scambi si comprano tutti a Libecciopoli, a metà viaggio: dal venditore di
 * aromi del mercato, che c'è in tutti e quattro i giochi e vende cose che non servono quasi a nessuno.
 */
const AROMI = [254, 255, 314, 315, 316, 317, 318, 319, 320];
const MESSAGGI = [137, 138, 139, 140, 141, 142, 143, 144, 145, 146, 147, 148];
const VENDITORE_AROMI = 22;
export const PREZZO_EVOLUZIONI = 2100;
/** Quanti oggetti può mostrare un negozio: è lo spazio che gli riserva il gioco. */
const MASSIMO_IN_VENDITA = 45;

/**
 * Meandri Nascosti: 16 oggetti in vista e 16 nascosti per file, che ricompaiono camminando.
 * Cocci e fertilizzanti lasciano il posto a oggetti da vendere.
 */
const INIZIO_NASCOSTI = 0xbc;
const VECCHI = [72, 73, 74, 75, 87, 86, 86, 86, 95, 96, 97, 98];
const DA_VENDERE = [88, 90, 88, 90, 92, 87, 89, 91, 86, 88, 90, 87];

export function arricchisciMeandri(meandri: Narc): void {
  meandri.file.forEach((originale, i) => {
    const file = originale.slice();
    const inizio = INIZIO_NASCOSTI + 8; // il primo gruppo contiene Caramella Rara e PP-Su: resta
    if (file.length < inizio + VECCHI.length * 2 || VECCHI.some((id, k) => u16(file, inizio + k * 2) !== id)) {
      throw new ErroreRom("formato_inatteso", `Meandro ${i} inatteso.`);
    }
    DA_VENDERE.forEach((id, k) => scriviU16(file, inizio + k * 2, id));
    meandri.file[i] = file;
  });
}

function aggiornaPrezzi(oggetti: Narc, prezzi: readonly (readonly [number, number])[]): void {
  for (const [id, prezzo] of prezzi) {
    const voce = oggetti.file[id]?.slice();
    if (!voce || voce.length < 2) throw new ErroreRom("formato_inatteso", `Strumento ${id} assente.`);
    scriviU16(voce, 0, prezzo / 10);
    oggetti.file[id] = voce;
  }
}
const PREZZI_RIFORNITI = Object.entries(PREZZI).map(([id, prezzo]) => [Number(id), prezzo] as const);
const prezziEvoluzioni = (strumenti: readonly number[]) => strumenti.map((id) => [id, PREZZO_EVOLUZIONI] as const);
const conPrezzi = (merce: readonly number[], oggetti: Narc) => merce.map((id) => ({ id, prezzo: u16(oggetti.file[id]!, 0) * 10 }));

/** Riempie i negozi e aggiorna i prezzi. Restituisce anche il file delle dimensioni modificato. */
export function rifornisci(
  negozi: Narc, dimensioni: Byte, oggetti: Narc, dove: DatiNegozi,
): { dimensioni: Byte; elenco: NegozioNuovo[] } {
  aggiornaPrezzi(oggetti, PREZZI_RIFORNITI);
  const nuove = dimensioni.slice();
  const elenco: NegozioNuovo[] = [];
  for (const [n, merce] of ASSORTIMENTO) {
    const vecchio = negozi.file[n];
    // Le dimensioni stanno anche in un secondo file: se non coincidono, non è il formato previsto.
    if (!vecchio || nuove[dove.inizioDimensioni + n] !== vecchio.length / 2) {
      throw new ErroreRom("formato_inatteso", `Negozio ${n} incoerente.`);
    }
    const file = new Uint8Array(merce.length * 2);
    merce.forEach((id, i) => scriviU16(file, i * 2, id));
    negozi.file[n] = file;
    nuove[dove.inizioDimensioni + n] = merce.length;
    elenco.push({ negozio: String(n), oggetti: conPrezzi(merce, oggetti) });
  }
  return { dimensioni: nuove, elenco };
}

/**
 * Mette in vendita gli strumenti per evolvere, in fondo alla merce che c'è già. Se il negozio non è quello previsto
 * non tocca niente e restituisce null.
 */
export function vendiEvoluzioni(
  negozi: Narc, dimensioni: Byte, oggetti: Narc, dove: DatiNegozi, strumenti: readonly number[],
): { dimensioni: Byte; elenco: NegozioNuovo[] } | null {
  const vecchio = negozi.file[VENDITORE_AROMI];
  const quanti = dove.inizioDimensioni + VENDITORE_AROMI;
  if (!vecchio || dimensioni[quanti] !== vecchio.length / 2) return null;
  const merce = Array.from({ length: vecchio.length / 2 }, (_, i) => u16(vecchio, i * 2));
  const nuova = [...new Set([...merce, ...strumenti])];
  if (!merce.some((id) => AROMI.includes(id)) || nuova.length > MASSIMO_IN_VENDITA) return null;
  aggiornaPrezzi(oggetti, prezziEvoluzioni(strumenti));
  const file = new Uint8Array(nuova.length * 2);
  nuova.forEach((id, i) => scriviU16(file, i * 2, id));
  negozi.file[VENDITORE_AROMI] = file;
  const nuove = dimensioni.slice();
  nuove[quanti] = nuova.length;
  return { dimensioni: nuove, elenco: [{ negozio: String(VENDITORE_AROMI), oggetti: conPrezzi(strumenti, oggetti) }] };
}

const [CENTRO_LIBECCIOPOLI, VENDITORE_AROMI_PRIMI] = [11, 21];
/**
 * Nero e Bianco: banchi secondari -> strumenti, dal più utile. Un elenco non può allungarsi, quindi se ne
 * usano tanti quanti erano quelli originali.
 */
const ASSORTIMENTO_PRIMI: Readonly<Record<number, readonly number[]>> = {
  6: [155, 50, 149, 151, 152, 150, 153],
  7: [155, 50, 149, 251, 239, 249, 243, 152],
  8: [158, 50, 275, 241, 238, 244, 251, 149],
  9: [158, 50, 275, 538, 157, 82, 84, 83, 85],
  11: [158, 50, 268, 157, 80, 81, 237, 242],
  14: [158, 50, 234, 270, 157, 226, 227, 252, 107, 108, 109],
  15: [158, 50, 234, 270, 157, 275, 220, 297],
};
const [POKE_BALL, POZIONE] = [4, 17];
const ULTIMO_STRUMENTO = 638;

export interface MerceVoluta {
  /** Vero per cambiare tutti i banchi secondari. */
  riforniti: boolean;
  /** Strumenti per evolvere da mettere in vendita. */
  evoluzioni: readonly number[];
}

/** Cambia la merce nell'overlay già decompresso. `base`: indirizzo a cui il gioco lo carica. */
export function rifornisciPrimi(
  codice: Byte, base: number, oggetti: Narc, dove: NegoziNelCodice, { riforniti, evoluzioni }: MerceVoluta,
): { codice: Byte; elenco: NegozioNuovo[]; evoluzioni: NegozioNuovo[] } {
  const nuovo = codice.slice();
  const banchi = Array.from({ length: dove.quanti }, (_, n) => {
    const quanti = codice[dove.quantita + n] ?? 0;
    const pos = dove.indirizzi + n * 4 + 4 <= codice.length ? u32(codice, dove.indirizzi + n * 4) - base : -1;
    const valido = quanti >= 1 && quanti <= 40 && pos >= 0 && pos % 2 === 0 && pos + quanti * 2 <= codice.length;
    const merce = valido ? Array.from({ length: quanti }, (_, i) => u16(codice, pos + i * 2)) : [];
    if (!valido || merce.some((id) => id < 1 || id > ULTIMO_STRUMENTO)) {
      throw new ErroreRom("formato_inatteso", `Negozio ${n} diverso dal previsto.`);
    }
    return { pos, merce };
  });
  // Il primo negozio del gioco vende sempre Poké Ball e Pozioni.
  if (![POKE_BALL, POZIONE].every((id) => banchi[0]!.merce.includes(id))) {
    throw new ErroreRom("formato_inatteso", "Il primo negozio non è quello previsto.");
  }
  aggiornaPrezzi(oggetti, [...(riforniti ? PREZZI_RIFORNITI : []), ...prezziEvoluzioni(evoluzioni)]);
  const esponi = (n: number, merce: readonly number[]) => merce.forEach((id, i) => scriviU16(nuovo, banchi[n]!.pos + i * 2, id));

  // Qui gli elenchi non si allungano: gli strumenti per evolvere prendono il posto di aromi e messaggi.
  const daVendere = [...evoluzioni];
  const vendite: NegozioNuovo[] = [];
  for (const n of [VENDITORE_AROMI_PRIMI, CENTRO_LIBECCIOPOLI]) {
    const merce = banchi[n]!.merce.map((id) => (AROMI.includes(id) || MESSAGGI.includes(id) ? daVendere.shift() ?? id : id));
    const messi = evoluzioni.filter((id) => merce.includes(id) && !banchi[n]!.merce.includes(id));
    if (messi.length === 0) continue;
    banchi[n]!.merce = merce;
    esponi(n, merce);
    vendite.push({ negozio: `nero${n}`, oggetti: conPrezzi(messi, oggetti) });
  }

  const elenco = !riforniti ? [] : Object.entries(ASSORTIMENTO_PRIMI).map(([chiave, voluta]) => {
    const { merce: vecchia } = banchi[Number(chiave)]!;
    // Prima gli strumenti per evolvere appena messi; se c'è più posto del previsto, in fondo resta la merce di prima.
    const merce = [...new Set([...vecchia.filter((id) => evoluzioni.includes(id)), ...voluta, ...vecchia])].slice(0, vecchia.length);
    esponi(Number(chiave), merce);
    return { negozio: `nero${chiave}`, oggetti: conPrezzi(merce, oggetti) };
  });
  return { codice: nuovo, elenco, evoluzioni: vendite };
}
