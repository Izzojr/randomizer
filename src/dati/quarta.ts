// La quarta generazione salva gli stessi dati della quinta, ma in un altro ordine.
// Qui si traducono nella forma usata da tutto il randomizer e, a lavoro finito, si riportano in quella
// del gioco. Un file che non è cambiato resta identico, byte per byte.
// Posizioni dei dati da Universal Pokémon Randomizer FVX (GPL-3.0), Gen4RomHandler.java:
// https://github.com/upr-fvx/universal-pokemon-randomizer-fvx
import { scriviU16, scriviU32, u16, u32, uguali, type Byte } from "../core/binario.ts";
import { ErroreRom } from "../core/errori.ts";
import type { Narc } from "../core/narc.ts";
import { passo } from "./allenatori.ts";
import { DIM_BLOCCO, GRUPPI } from "./incontri.ts";
import { DIM_EVOLUZIONI, METODO, ULTIMA_SPECIE } from "./specie.ts";

export const ULTIMA_QUARTA = 493;
const DIM_STATISTICHE = 44;
const DIM_MOSSA = 16;
const DIM_ZONA = 424;

const inatteso = (motivo: string) => new ErroreRom("formato_inatteso", motivo);
/** Il tipo 9 ("???") nella quinta non c'è più: quelli dopo scalano di uno. */
const tipo = (t: number) => (t > 9 ? t - 1 : t === 9 ? 0 : t);

/** Le specie che nella quarta non esistono restano a zero: il randomizer le salta. */
export function traduciStatistiche(narc: Narc): Narc {
  const file = Array.from({ length: ULTIMA_SPECIE + 1 }, (_, id) => {
    const d = new Uint8Array(0x38);
    if (id === 0 || id > ULTIMA_QUARTA) return d;
    const s = narc.file[id];
    if (!s || s.length < DIM_STATISTICHE) throw inatteso(`Statistiche corte: specie ${id}.`);
    d.set(s.subarray(0, 6));
    d[6] = tipo(s[6]!);
    d[7] = tipo(s[7]!);
    d[8] = s[8]!;
    d[24] = s[22]!; // gli allenatori hanno sempre la prima abilità
    d.set(s.subarray(28, 44), 0x28);
    return d;
  });
  return { ...narc, file };
}

/** Il metodo 7 (scambio reciproco) è nuovo della quinta: i numeri da lì in poi sono spostati di uno. */
const metodoTradotto = (m: number) => (m >= METODO.scambioReciproco ? m + 1 : m);
const metodoOriginale = (m: number) => (m > METODO.scambioReciproco ? m - 1 : m);

function cambiaMetodi(dati: Uint8Array, cambia: (m: number) => number): Byte {
  const nuovi = dati.slice() as Byte;
  for (let pos = 0; pos < DIM_EVOLUZIONI; pos += 6) scriviU16(nuovi, pos, cambia(u16(nuovi, pos)));
  return nuovi;
}

export function traduciEvoluzioni(narc: Narc): Narc {
  const file = Array.from({ length: ULTIMA_SPECIE + 1 }, (_, id) => {
    const e = narc.file[id];
    if (id > ULTIMA_QUARTA) return new Uint8Array(DIM_EVOLUZIONI);
    if (!e || e.length < DIM_EVOLUZIONI) throw inatteso(`Evoluzioni corte: specie ${id}.`);
    return cambiaMetodi(e, metodoTradotto);
  });
  return { ...narc, file };
}

export const riportaEvoluzioni = (narc: Narc, nuove: Narc): Narc => ({
  ...narc, file: narc.file.map((e, id) => (id > ULTIMA_QUARTA ? e : cambiaMetodi(nuove.file[id]!, metodoOriginale))),
});

/** Mosse che colpiscono più volte: qui il numero di colpi non sta nei dati, ma nel codice del gioco. */
const DA_DUE_A_CINQUE = new Set([3, 4, 31, 42, 131, 140, 154, 198, 292, 331, 333, 350]);
const DUE_COLPI = new Set([24, 41, 155, 458]);
const TRIPLO_CALCIO = 167;
const colpi = (m: number) => (DA_DUE_A_CINQUE.has(m) ? 0x52 : DUE_COLPI.has(m) ? 0x22 : m === TRIPLO_CALCIO ? 0x33 : 0);
/** Fisica, speciale, senza danno -> numeri della quinta. */
const CATEGORIE = [1, 2, 0];
const NON_FALLISCE = 101;

export const traduciMosse = (narc: Narc): Narc => ({
  ...narc,
  file: narc.file.map((m, numero) => {
    if (m.length < DIM_MOSSA) throw inatteso(`Mossa ${numero} corta.`);
    const d = new Uint8Array(8);
    d[0] = tipo(m[4]!);
    d[2] = CATEGORIE[m[2]!] ?? 0;
    d[3] = m[3]!;
    d[4] = m[5]! || NON_FALLISCE;
    d[6] = m[10]!;
    d[7] = colpi(numero);
    return d;
  }),
});

/** Mossa nei 9 bit bassi, livello nei 7 alti: qui diventano due numeri separati. */
export const traduciMosseApprese = (narc: Narc): Narc => ({
  ...narc,
  file: narc.file.map((elenco) => {
    const voci: number[] = [];
    for (let pos = 0; pos + 2 <= elenco.length && u16(elenco, pos) !== 0xffff; pos += 2) voci.push(u16(elenco, pos));
    const d = new Uint8Array(voci.length * 4 + 4).fill(0xff);
    voci.forEach((v, i) => {
      scriviU16(d, i * 4, v & 0x1ff);
      scriviU16(d, i * 4 + 2, v >> 9);
    });
    return d;
  }),
});

/** Il contrario di `traduciMosseApprese`: solo gli elenchi cambiati, gli altri restano byte per byte. */
export const riportaMosseApprese = (originale: Narc, prima: Narc, dopo: Narc): Narc => ({
  ...originale,
  file: originale.file.map((elenco, id) => {
    const [vecchio, nuovo] = [prima.file[id]!, dopo.file[id]!];
    if (nuovo === vecchio) return elenco;
    const voci = nuovo.length / 4 - 1;
    // La fine è 0xffff; il file occupa sempre un multiplo di quattro byte.
    const d = new Uint8Array(Math.ceil((voci * 2 + 2) / 4) * 4);
    for (let i = 0; i < voci; i++) scriviU16(d, i * 2, u16(nuovo, i * 4) | u16(nuovo, i * 4 + 2) << 9);
    scriviU16(d, voci * 2, 0xffff);
    return d;
  }),
});

/** Byte per Pokémon: valori, livello, specie, poi strumento e mosse; dal Platino in poi anche i bolli della Ball. */
const passoQuarta = (t: number, bolli: boolean) => passo(t) - 2 + (bolli ? 2 : 0);

function traduciSquadra(record: Uint8Array, squadra: Uint8Array, bolli: boolean, id: number): Byte {
  const [t, quanti] = [record[0]!, record[3]!];
  const [qui, la] = [passoQuarta(t, bolli), passo(t)];
  if (record.length < 20 || t > 3 || quanti > 6 || squadra.length < quanti * qui) throw inatteso(`Squadra ${id} incoerente.`);
  const d = new Uint8Array(quanti * la);
  for (let i = 0; i < quanti; i++) {
    const [da, a] = [i * qui, i * la];
    d[a] = squadra[da]!; // il byte dopo sceglie sesso e abilità: lo usano solo HeartGold e SoulSilver
    d[a + 2] = u16(squadra, da + 2);
    const specie = u16(squadra, da + 4);
    scriviU16(d, a + 4, specie & 0x3ff);
    scriviU16(d, a + 6, specie >> 10);
    d.set(squadra.subarray(da + 6, da + 6 + la - 8), a + 8);
  }
  return d;
}

export const traduciSquadre = (record: Narc, squadre: Narc, bolli: boolean): Narc => ({
  ...squadre, file: squadre.file.map((s, id) => (record.file[id] ? traduciSquadra(record.file[id], s, bolli, id) : s)),
});

/** `prima`: record e squadre del gioco. `dopo`: quelli nuovi, ancora tradotti. */
export function riportaSquadre(record: Narc, squadre: Narc, nuoviRecord: Narc, nuove: Narc, bolli: boolean): Narc {
  return {
    ...squadre,
    file: squadre.file.map((originale, id) => {
      const [vecchio, nuovo, squadra] = [record.file[id], nuoviRecord.file[id], nuove.file[id]!];
      if (!vecchio || !nuovo) return originale;
      if (vecchio[0] === nuovo[0] && uguali(traduciSquadra(vecchio, originale, bolli, id), squadra)) return originale;
      const [t, quanti] = [nuovo[0]!, nuovo[3]!];
      const [da, a] = [passo(t), passoQuarta(t, bolli)];
      const vecchioPasso = passoQuarta(vecchio[0]!, bolli);
      const d = new Uint8Array(quanti * a);
      for (let i = 0; i < quanti; i++) {
        const [p, q] = [i * da, i * a];
        d[q] = squadra[p]!;
        const eraQui = i < vecchio[3]! && u16(originale, i * vecchioPasso + 4) === (u16(squadra, p + 4) | u16(squadra, p + 6) << 10);
        if (eraQui) d[q + 1] = originale[i * vecchioPasso + 1]!; // con un'altra specie, sesso e abilità normali
        scriviU16(d, q + 2, squadra[p + 2]!);
        scriviU16(d, q + 4, u16(squadra, p + 4) | u16(squadra, p + 6) << 10);
        d.set(squadra.subarray(p + 8, p + da), q + 6);
        // I bolli sono solo un effetto grafico: restano al loro posto.
        if (bolli && i < vecchio[3]!) scriviU16(d, q + a - 2, u16(originale, (i + 1) * vecchioPasso - 2));
      }
      return d;
    }),
  };
}

const INIZIO_GRUPPO = GRUPPI.map((_, g) => 8 + GRUPPI.slice(0, g).reduce((t, x) => t + x, 0) * 4);
export const postoIn = (gruppo: number, indice: number) => INIZIO_GRUPPO[gruppo]! + indice * 4;

/** Erba: 12 posti con livello (byte) e specie. */
const erba = (i: number) => 4 + i * 8;
/**
 * Pokémon che prendono il posto di quelli dell'erba in certi momenti: [posizione, posto sostituito, gruppo, indice].
 * Nell'ordine: apparizioni di massa, giorno, notte, Poké Radar.
 */
const ALTERNATIVI = [
  [100, 0, 2, 0], [104, 1, 2, 1], [108, 2, 1, 2], [112, 3, 1, 3], [116, 2, 1, 4], [120, 3, 1, 5],
  [124, 4, 2, 4], [128, 5, 2, 5], [132, 10, 2, 10], [136, 11, 2, 11],
] as const;
/** Con una cartuccia per Game Boy Advance inserita cambiano i posti 8 e 9: due specie per ognuno dei cinque giochi. */
const [DOPPIA_CARTUCCIA, GIOCHI_GBA] = [164, 5];
/** Surf, Amo Vecchio, Amo Buono, Super Amo: posizione del blocco e gruppo in cui finisce. */
const ACQUA = [[204, 3], [292, 5], [336, 4], [380, 6]] as const;
const POSTI_ACQUA = 5;

/** Una zona con dati senza senso risulta vuota, e quindi resta com'è. */
function traduciZona(z: Uint8Array, numero: number): Byte {
  if (z.length !== DIM_ZONA) throw inatteso(`Zona ${numero} di ${z.length} byte.`);
  const d = new Uint8Array(DIM_BLOCCO);
  let sensata = true;
  const metti = (gruppo: number, indice: number, specie: number, minimo: number, massimo: number) => {
    sensata &&= specie <= ULTIMA_QUARTA;
    const pos = postoIn(gruppo, indice);
    scriviU16(d, pos, specie);
    d[pos + 2] = minimo;
    d[pos + 3] = massimo;
  };
  // Con frequenza zero i posti possono contenere dati senza senso: restano fuori e non si toccano.
  if (u32(z, 0) > 0) {
    for (let i = 0; i < GRUPPI[0]; i++) metti(0, i, u32(z, erba(i) + 4), z[erba(i)]!, z[erba(i)]!);
    for (const [pos, posto, gruppo, indice] of ALTERNATIVI) metti(gruppo, indice, u32(z, pos), z[erba(posto)]!, z[erba(posto)]!);
  }
  for (const [pos, gruppo] of ACQUA) {
    if (u32(z, pos) === 0) continue;
    for (let i = 0; i < POSTI_ACQUA; i++) {
      const p = pos + 4 + i * 8;
      metti(gruppo, i, u32(z, p + 4), z[p + 1]!, z[p]!);
    }
  }
  return sensata ? d : new Uint8Array(DIM_BLOCCO);
}

function riportaZona(originale: Byte, nuova: Uint8Array, numero: number): Byte {
  const prima = traduciZona(originale, numero);
  if (uguali(prima, nuova)) return originale;
  const z = originale.slice();
  const specie = (gruppo: number, indice: number) => u16(nuova, postoIn(gruppo, indice));
  if (u32(z, 0) > 0) {
    for (let i = 0; i < GRUPPI[0]; i++) {
      z[erba(i)] = nuova[postoIn(0, i) + 2]!;
      scriviU32(z, erba(i) + 4, specie(0, i));
    }
    for (const [pos, , gruppo, indice] of ALTERNATIVI) scriviU32(z, pos, specie(gruppo, indice));
    [8, 9].forEach((posto, k) => {
      if (specie(0, posto) === u16(prima, postoIn(0, posto))) return;
      for (let g = 0; g < GIOCHI_GBA; g++) scriviU32(z, DOPPIA_CARTUCCIA + g * 8 + k * 4, specie(0, posto));
    });
  }
  for (const [pos, gruppo] of ACQUA) {
    if (u32(z, pos) === 0) continue;
    for (let i = 0; i < POSTI_ACQUA; i++) {
      const p = pos + 4 + i * 8;
      z[p + 1] = nuova[postoIn(gruppo, i) + 2]!;
      z[p] = nuova[postoIn(gruppo, i) + 3]!;
      scriviU32(z, p + 4, specie(gruppo, i));
    }
  }
  return z;
}

/** Come sono scritte le zone di una regione. `lunga`: byte di una zona tradotta. */
export interface FormaZone {
  traduci(zona: Uint8Array, numero: number): Byte;
  riporta(originale: Byte, nuova: Uint8Array, numero: number): Byte;
  lunga: number;
}
export const ZONE_SINNOH: FormaZone = { traduci: traduciZona, riporta: riportaZona, lunga: DIM_BLOCCO };

/** `inutili`: zone rimaste nei dati ma che il gioco non usa; qui risultano vuote. */
export function traduciIncontri(narc: Narc, inutili: readonly number[] = [], forma = ZONE_SINNOH): Narc {
  const file = narc.file.map((z, i) => (inutili.includes(i) ? new Uint8Array(forma.lunga) : forma.traduci(z, i)));
  if (file.every((z) => z.every((b) => b === 0))) throw inatteso("Nessuna zona di incontri leggibile.");
  return { ...narc, file };
}

export const riportaIncontri = (narc: Narc, nuovi: Narc, inutili: readonly number[] = [], forma = ZONE_SINNOH): Narc => ({
  ...narc, file: narc.file.map((z, i) => (inutili.includes(i) ? z : forma.riporta(z, nuovi.file[i]!, i))),
});
