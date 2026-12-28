import { scriviU16, scriviU32, u16, u32, type Byte } from "../core/binario.ts";
import { ErroreRom } from "../core/errori.ts";
import type { Narc } from "../core/narc.ts";
import type { DatiNegozi, NegoziNelCodice } from "../giochi/profili.ts";
import {
  merceDi as merceInsieme, mtInVendita, numeroDiMt, PIENI_SEGUITI, PREZZI, prezzoPieno, principali, riempiSpazi, ripianoDi, unisci,
  type BancoMt, type BancoNelCodice, type Uso,
} from "./merce.ts";
import { BANCHI_A_TAPPE, MASSIMO_MT, merceATappe, mtATappe, PREZZI_BASE, prezzoATappe, principaliATappe, SEGUITI_A_TAPPE } from "./negozi-a-tappe.ts";

export { PREZZI };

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
/** Il banco principale cambia con le medaglie: 0, 1-2, 3-4, 5-6, 7, 8. Sono i primi negozi dell'elenco. */
const GRADINI = 6;
const MT_PER_BANCO = 11;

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

/** Come riempire tutti i negozi, per i codici dalla versione 4 in poi. */
export interface Pieni {
  seme: string;
  /** Mossa di ogni MT. */
  mosse: readonly number[];
  uso: Uso;
  /** Dalla versione 7: la merce segue il viaggio e le MT stanno in un negozio tutto loro. */
  aTappe?: boolean;
}
/** Prezzi nuovi di tutto ciò che si vende. `vecchia`: la merce di prima, in tutti i negozi. */
function prezziDi(merce: Iterable<number>, vecchia: Iterable<number>, oggetti: Narc, pieni: Pieni): (readonly [number, number])[] {
  const giaVendute = new Set(vecchia);
  const prezzo = pieni.aTappe ? prezzoATappe : prezzoPieno;
  // La merce di base cambia prezzo dappertutto, anche dove non si vede.
  return [...new Set([...merce, ...(pieni.aTappe ? Object.keys(PREZZI_BASE).map(Number) : [])])].map((id) => {
    const voce = oggetti.file[id];
    if (!voce || voce.length < 2) throw new ErroreRom("formato_inatteso", `Strumento ${id} assente.`);
    return [id, prezzo(id, u16(voce, 0) * 10, { ...pieni, giaVendute })] as const;
  });
}
const messaggio = (id: number) => MESSAGGI.includes(id);

/** Nero 2 e Bianco 2 dalla versione 4: tutti i negozi pieni, banco principale compreso, e qualcuno di sole MT. */
export function riempiTutto(
  negozi: Narc, dimensioni: Byte, oggetti: Narc, dove: DatiNegozi, pieni: Pieni,
): { dimensioni: Byte; elenco: NegozioNuovo[] } {
  const nuove = dimensioni.slice();
  const merceDi = (n: number) => {
    const file = negozi.file[n];
    if (!file || nuove[dove.inizioDimensioni + n] !== file.length / 2) throw new ErroreRom("formato_inatteso", `Negozio ${n} incoerente.`);
    return Array.from({ length: file.length / 2 }, (_, i) => u16(file, i * 2));
  };
  if (pieni.aTappe) return seguitiATappe(negozi, nuove, oggetti, dove, pieni, merceDi);
  const conMt = PIENI_SEGUITI.flatMap(([negozio, b]): BancoMt[] => (
    "fascia" in b ? [{ negozio, fascia: b.fascia, sue: merceDi(negozio).filter((id) => numeroDiMt(id) > 0) }] : []));
  const mt = mtInVendita(pieni.seme, conMt, MT_PER_BANCO, pieni.mosse, "unima");
  const gradini = Array.from({ length: GRADINI }, (_, n) => merceDi(n));
  const nuoviGradini = principali(gradini, false);
  const tutti = [
    ...nuoviGradini.map((merce, n) => ({ n, merce, mostra: merce.filter((id) => !gradini[n]!.includes(id)) })),
    ...PIENI_SEGUITI.map(([n, b]) => {
      const merce = "fascia" in b ? mt.get(n)! : "vende" in b ? [...b.vende]
        : [...new Set([...merceDi(n).filter((id) => !messaggio(id)), ...b.aggiunge])];
      return { n, merce, mostra: merce };
    }),
  ];
  return scriviSeguiti(negozi, nuove, oggetti, dove, pieni, tutti, conMt.flatMap((b) => b.sue));
}

/** Gli stessi negozi dalla versione 7. */
function seguitiATappe(
  negozi: Narc, nuove: Byte, oggetti: Narc, dove: DatiNegozi, pieni: Pieni, merceDi: (n: number) => number[],
): { dimensioni: Byte; elenco: NegozioNuovo[] } {
  const quale = (tipo: string) => SEGUITI_A_TAPPE.find(([, b]) => "mt" in b && b.mt === tipo)![0];
  const [principale, finale, resto] = [quale("principale"), quale("finale"), quale("resto")];
  const sue = new Map(SEGUITI_A_TAPPE.map(([n]) => [n, merceDi(n).filter((id) => numeroDiMt(id) > 0)]));
  const mt = mtATappe(pieni.seme, { principale: [principale], finale, resto }, sue, MASSIMO_MT, pieni.mosse, "unima");
  const gradini = Array.from({ length: GRADINI }, (_, n) => merceDi(n));
  return scriviSeguiti(negozi, nuove, oggetti, dove, pieni, [
    // Il banco principale è tutto nuovo, anche nell'ordine: le istruzioni lo elencano per intero.
    ...principaliATappe(gradini, false).map((merce, n) => ({ n, merce, mostra: merce })),
    ...SEGUITI_A_TAPPE.map(([n, b]) => {
      const merce = "mt" in b ? mt.get(n)! : [...new Set("vende" in b ? b.vende : [...b.aggiunge, ...merceDi(n).filter((id) => !messaggio(id))])];
      return { n, merce, mostra: merce };
    }),
  ], [...sue.values()].flat());
}

function scriviSeguiti(
  negozi: Narc, nuove: Byte, oggetti: Narc, dove: DatiNegozi, pieni: Pieni,
  tutti: readonly { n: number; merce: readonly number[]; mostra: readonly number[] }[], giaVendute: readonly number[],
): { dimensioni: Byte; elenco: NegozioNuovo[] } {
  if (tutti.some(({ merce }) => merce.length > MASSIMO_IN_VENDITA)) throw new ErroreRom("formato_inatteso", "Un negozio è troppo pieno.");
  aggiornaPrezzi(oggetti, prezziDi(tutti.flatMap((x) => x.merce), giaVendute, oggetti, pieni));
  for (const { n, merce } of tutti) {
    const file = new Uint8Array(merce.length * 2);
    merce.forEach((id, i) => scriviU16(file, i * 2, id));
    negozi.file[n] = file;
    nuove[dove.inizioDimensioni + n] = merce.length;
  }
  return { dimensioni: nuove, elenco: tutti.map(({ n, mostra }) => ({ negozio: n < GRADINI ? `base${n}` : String(n), oggetti: conPrezzi(mostra, oggetti) })) };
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
  /** Presente dalla versione 4: con `riforniti` si riempiono tutti i negozi. */
  pieni?: Pieni;
}

/** Nero e Bianco, dalla versione 4: i banchi oltre a quello principale, con il punto del viaggio in cui si trovano. */
const BANCHI_PRIMI: readonly BancoNelCodice[] = [
  { negozio: 6, ripiano: "citta", tappa: 0 }, { negozio: 7, ripiano: "citta", tappa: 1 }, { negozio: 8, ripiano: "mt", tappa: 0 },
  { negozio: 9, ripiano: "citta", tappa: 2 }, { negozio: 10, ripiano: "mt", tappa: 1 }, { negozio: 11, ripiano: "citta", tappa: 4 },
  { negozio: 12, ripiano: "mt", tappa: 2 }, { negozio: 13, ripiano: "mt", tappa: 3 }, { negozio: 14, ripiano: "citta", tappa: 7 },
  { negozio: 15, ripiano: "citta", tappa: 7 }, { negozio: 16, ripiano: "citta", tappa: 7 }, { negozio: 17, ripiano: "citta", tappa: 7 },
  { negozio: 18, ripiano: "citta", tappa: 7 }, { negozio: 19, ripiano: "lotta", tappa: 5 }, { negozio: 20, ripiano: "erbe", tappa: 4 },
  { negozio: 21, ripiano: "aromi", tappa: 4 }, { negozio: 22, ripiano: "medicine", tappa: 5 }, { negozio: 23, ripiano: "mt", tappa: 4 },
  { negozio: 24, ripiano: "ball", tappa: 5 }, { negozio: 25, ripiano: "vitamine", tappa: 5 },
];

/** Riempie tutti i negozi di Nero e Bianco nello spazio degli elenchi vecchi; null se non ci stanno o non sono quelli previsti. */
function riempiPrimi(
  codice: Byte, base: number, oggetti: Narc, dove: NegoziNelCodice, banchi: readonly { pos: number; merce: readonly number[] }[],
  evoluzioni: readonly number[], pieni: Pieni,
): { codice: Byte; elenco: NegozioNuovo[]; evoluzioni: NegozioNuovo[] } | null {
  // Un banco diverso dal previsto tiene la sua merce: al massimo cambia posto nel codice.
  const noti = (pieni.aTappe ? BANCHI_A_TAPPE.unima : BANCHI_PRIMI).map((b) => ({ ...b, merce: banchi[b.negozio]!.merce, ripiano: ripianoDi(b, banchi[b.negozio]!.merce) }));
  if (noti.length + GRADINI !== banchi.length || noti.some((b) => b.negozio === VENDITORE_AROMI_PRIMI && b.ripiano === "altro")) return null;
  const spazi = unisci(banchi.map(({ pos, merce }) => ({ inizio: pos, fine: pos + merce.length * 2 })), (p) => u16(codice, p) === 0);
  const gradini = banchi.slice(0, GRADINI).map((b) => b.merce);
  const fatto = riempiSpazi({
    banchi: noti, evoluzioni: { negozio: VENDITORE_AROMI_PRIMI, strumenti: evoluzioni }, seme: pieni.seme, mosse: pieni.mosse, mondo: "unima", principali: gradini,
  }, spazi, [], pieni.aTappe ? merceATappe : merceInsieme);
  if (!fatto || [...fatto.merce.values()].some((m) => m.length > MASSIMO_IN_VENDITA)) return null;
  const nuovo = codice.slice();
  for (const s of spazi) nuovo.fill(0, s.inizio, s.fine);
  for (const [n, merce] of fatto.merce) {
    const pos = fatto.posizioni.get(n)!;
    merce.forEach((id, i) => scriviU16(nuovo, pos + i * 2, id));
    scriviU32(nuovo, dove.indirizzi + n * 4, base + pos);
    nuovo[dove.quantita + n] = merce.length;
  }
  aggiornaPrezzi(oggetti, [
    ...prezziDi([...fatto.merce.values()].flat(), banchi.flatMap((b) => b.merce), oggetti, pieni), ...prezziEvoluzioni(evoluzioni)]);
  return {
    codice: nuovo,
    elenco: [...fatto.merce].map(([n, merce]) => ({
      negozio: n < GRADINI ? `base${n}` : `nero${n}`, oggetti: conPrezzi(n < GRADINI && !pieni.aTappe ? merce.filter((id) => !gradini[n]!.includes(id)) : merce, oggetti),
    })),
    evoluzioni: evoluzioni.length > 0 ? [{ negozio: `nero${VENDITORE_AROMI_PRIMI}`, oggetti: conPrezzi(evoluzioni, oggetti) }] : [],
  };
}

/** Cambia la merce nell'overlay già decompresso. `base`: indirizzo a cui il gioco lo carica. */
export function rifornisciPrimi(
  codice: Byte, base: number, oggetti: Narc, dove: NegoziNelCodice, { riforniti, evoluzioni, pieni }: MerceVoluta,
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
  const tutto = riforniti && pieni ? riempiPrimi(codice, base, oggetti, dove, banchi, evoluzioni, pieni) : null;
  if (tutto) return tutto;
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
