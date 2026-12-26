// Starter della quinta generazione. Punti da modificare ricavati da Universal Pokémon Randomizer FVX
// (GPL-3.0). L'idea di conservare l'intestazione dei disegni e di scurire la tavolozza della
// silhouette viene dal randomizer di Boundless Black 2 (Mancussso, FariVII PatcherHub).
import { scriviU16, scriviU32, u16, u32, type Byte } from "../core/binario.ts";
import { apriBlz, apriLz11 } from "../core/compressione.ts";
import { ErroreRom } from "../core/errori.ts";
import type { Narc } from "../core/narc.ts";
import type { DatiStarter } from "../giochi/profili.ts";
import { leggiTesto, scriviRighe } from "./testo.ts";

export const STARTER_ORIGINALI = [495, 498, 501] as const;
export type Terna = readonly [number, number, number];

const inatteso = (motivo: string) => new ErroreRom("formato_inatteso", `Starter: ${motivo}.`);

function cerca(dati: Uint8Array, firma: readonly number[]): number {
  for (let i = 0; i + firma.length <= dati.length; i++) {
    if (firma.every((b, j) => dati[i + j] === b)) return i;
  }
  return -1;
}

/** Punti dello script in cui compare uno starter: comando 0x28 (consegna) o 0x57 (nome nei testi). */
function punti(script: Uint8Array): { pos: number; quale: number; casella: number }[] {
  const trovati = [];
  for (let pos = 4; pos + 2 <= script.length; pos++) {
    const quale = STARTER_ORIGINALI.indexOf(u16(script, pos) as 495);
    if (quale < 0) continue;
    if (u16(script, pos - 4) === 0x28 && u16(script, pos - 2) === 0x8025) {
      trovati.push({ pos, quale, casella: 0 });
    } else if (u16(script, pos - 3) === 0x57 && script[pos - 1]! >= 1 && script[pos - 1]! <= 3) {
      trovati.push({ pos, quale, casella: script[pos - 1]! });
    }
  }
  return trovati;
}

/** Nei testi la casella 3 è il Pokémon del rivale: "Io userò…". `nomi`: specie originale -> nuova. */
export function cambiaNomeRivale(script: Byte, nomi: ReadonlyMap<number, number>): Byte {
  const nuovo = script.slice();
  for (const p of punti(script)) {
    if (p.casella === 3) scriviU16(nuovo, p.pos, nomi.get(STARTER_ORIGINALI[p.quale]!) ?? u16(script, p.pos));
  }
  return nuovo;
}

export function cambiaConsegna(script: Byte, nuovi: Terna, giapponese = false): Byte {
  const elenco = punti(script).filter((p) => p.casella !== 3);
  for (const quale of [0, 1, 2]) {
    const suoi = elenco.filter((p) => p.quale === quale);
    if (suoi.filter((p) => p.casella === 0).length !== 1 || suoi.length < 3) throw inatteso("script inatteso");
  }
  const cambiato = script.slice();
  for (const p of elenco) scriviU16(cambiato, p.pos, nuovi[p.quale]!);
  return purrloinVisto(cambiato, giapponese);
}

/** Nero e Bianco: posizioni note, ma si scrive solo se in ognuna c'è davvero lo starter previsto. */
export function cambiaPunti(script: Narc, punti: NonNullable<DatiStarter["punti"]>, nuovi: Terna): void {
  for (const [file, posizioni] of Object.entries(punti)) {
    const nuovo = script.file[Number(file)]?.slice();
    if (!nuovo) throw inatteso("script assente");
    posizioni.forEach((elenco, quale) => {
      for (const pos of elenco) {
        if (pos + 2 > nuovo.length || u16(nuovo, pos) !== STARTER_ORIGINALI[quale]) throw inatteso("script inatteso");
        scriviU16(nuovo, pos, nuovi[quale]!);
      }
    });
    script.file[Number(file)] = nuovo;
  }
}

/** Il comando "segna come visto" ha un numero diverso nelle versioni giapponesi, spostato di quattro. */
const visto = (giapponese: boolean) => (giapponese ? 0xda : 0xde);

/** Come `purrloinVisto`, per Nero e Bianco: qui è Patrat (504). Restituisce lo stesso script se il punto non si trova. */
export function patratVisto(script: Byte, giapponese: boolean): Byte {
  const pokedex = giapponese ? 0xe3 : 0xe7;
  const punto = cerca(script, [0x24, 0, 0xa7, 2, pokedex, 0, 0, 0]);
  if (punto < 0) return script;
  const aggiunta = [0x24, 0, 0xa7, 2, pokedex, 0, 0, 0, visto(giapponese), 0, 0, 0, 0xf8, 1, 5, 0];
  const nuovo = new Uint8Array(script.length + aggiunta.length);
  nuovo.set(script);
  nuovo.set(aggiunta, script.length);
  scriviU16(nuovo, punto, 4);
  scriviU32(nuovo, punto + 2, script.length - (punto + 6));
  return nuovo;
}

/**
 * Come in UPR FVX: ricevendo il Pokédex, Purrloin risulta già visto. Il comando originale
 * diventa un salto a un piccolo script in fondo, che lo ripete e registra Purrloin (509).
 */
function purrloinVisto(script: Byte, giapponese: boolean): Byte {
  const salto = cerca(script, [0x28, 0, 0xa1, 0x40, 4, 0, 5, 0]);
  if (salto < 0) return script;
  const aggiunta = [0x28, 0, 0xa1, 0x40, 4, 0, visto(giapponese), 0, 0, 0, 0xfd, 1, 5, 0];
  const nuovo = new Uint8Array(script.length + aggiunta.length);
  nuovo.set(script);
  nuovo.set(aggiunta, script.length);
  scriviU16(nuovo, salto, 0x1e);
  scriviU32(nuovo, salto + 2, script.length - (salto + 6));
  return nuovo;
}

const LATO = 96;
const INIZIO_DISEGNO = 48;
const INIZIO_COLORI = 40;
const DIM_DISEGNO = INIZIO_DISEGNO + (LATO * LATO) / 2;

/** I disegni 96x96 sono divisi in quattro blocchi: 64x64, 32x64, 64x32 e 32x32. */
function indice(x: number, y: number): number {
  const destra = x >= 64;
  const sotto = y >= 64;
  const blocco = (sotto ? 96 : 0) + (destra ? (sotto ? 32 : 64) : 0);
  const [lx, ly] = [destra ? x - 64 : x, sotto ? y - 64 : y];
  return (blocco + (ly >> 3) * (destra ? 4 : 8) + (lx >> 3)) * 64 + (ly & 7) * 8 + (lx & 7);
}
const leggiPunto = (d: Uint8Array, i: number) => (d[INIZIO_DISEGNO + (i >> 1)]! >> ((i & 1) * 4)) & 15;

/** Gli sprite di gioco sono più piccoli dei disegni della valigetta: se ci stanno, si raddoppiano. */
export function adattaDisegno(sprite: Uint8Array, valigetta: Byte): Byte {
  if (sprite.length !== DIM_DISEGNO || valigetta.length !== DIM_DISEGNO) throw inatteso("disegno inatteso");
  let [sx, dx, su, giu] = [LATO, -1, LATO, -1];
  for (let y = 0; y < LATO; y++) {
    for (let x = 0; x < LATO; x++) {
      if (leggiPunto(sprite, indice(x, y)) === 0) continue;
      [sx, dx, su, giu] = [Math.min(sx, x), Math.max(dx, x), Math.min(su, y), Math.max(giu, y)];
    }
  }
  if (dx < 0) throw inatteso("disegno vuoto");
  const [largo, alto] = [dx - sx + 1, giu - su + 1];
  const scala = largo <= 46 && alto <= 46 ? 2 : 1;
  const a = Math.floor((LATO - largo * scala) / 2);
  const b = Math.floor((LATO - alto * scala) / 2);
  const nuovo = valigetta.slice();
  nuovo.fill(0, INIZIO_DISEGNO);
  for (let y = 0; y < alto * scala; y++) {
    for (let x = 0; x < largo * scala; x++) {
      const colore = leggiPunto(sprite, indice(sx + Math.floor(x / scala), su + Math.floor(y / scala)));
      const i = indice(a + x, b + y);
      nuovo[INIZIO_DISEGNO + (i >> 1)]! |= colore << ((i & 1) * 4);
    }
  }
  return nuovo;
}

/** Colori a 15 bit; la silhouette del Pokémon non scelto è circa otto volte più scura. */
function scurisci(colore: number): number {
  const canale = (da: number) => Math.round(((colore >> da) & 31) / 8) << da;
  return canale(0) | canale(5) | canale(10);
}

function adattaColori(sprite: Uint8Array, valigetta: Byte, scuri: boolean): Byte {
  if (sprite.length < INIZIO_COLORI + 32 || valigetta.length < INIZIO_COLORI + 32) throw inatteso("colori inattesi");
  const nuovo = valigetta.slice();
  // Il colore 0 è lo sfondo e resta quello della valigetta.
  for (let i = 1; i < 16; i++) {
    const colore = u16(sprite, INIZIO_COLORI + i * 2);
    scriviU16(nuovo, INIZIO_COLORI + i * 2, scuri ? scurisci(colore) : colore);
  }
  return nuovo;
}

/** `sprite`: venti file per specie; il primo è il disegno di fronte, il 18 i colori. */
export function cambiaValigetta(valigetta: Narc, sprite: Narc, nuovi: Terna): void {
  nuovi.forEach((id, k) => {
    if (id === STARTER_ORIGINALI[k]) return;
    const disegno = sprite.file[id * 20];
    const colori = sprite.file[id * 20 + 18];
    if (!disegno || !colori || !valigetta.file[12 + k]) throw inatteso("disegni mancanti");
    valigetta.file[12 + k] = adattaDisegno(apriLz11(disegno), valigetta.file[12 + k]!);
    valigetta.file[k * 2] = adattaColori(colori, valigetta.file[k * 2]!, false);
    valigetta.file[k * 2 + 1] = adattaColori(colori, valigetta.file[k * 2 + 1]!, true);
  });
}

/** Versi nella schermata di scelta. Restituisce il codice decompresso. */
export function cambiaVersi(overlay: Uint8Array, compresso: boolean, nuovi: Terna): Byte {
  const codice = compresso ? apriBlz(overlay) : (overlay.slice() as Byte);
  const firma = STARTER_ORIGINALI.flatMap((s) => [s & 255, s >> 8]);
  const pos = cerca(codice, firma);
  if (pos < 0 || cerca(codice.subarray(pos + 1), firma) >= 0) throw inatteso("versi non trovati");
  nuovi.forEach((id, k) => scriviU16(codice, pos + k * 2, id));
  return codice;
}

const TIPI_ORIGINALI = [11, 9, 10]; // Erba, Fuoco, Acqua

/** I nomi dei 17 tipi: l'elenco in cui Erba, Fuoco e Acqua sono le parole usate nei testi della scelta. */
export function trovaTipi(testi: Narc, testo: Byte, primaRiga: number): string[] | null {
  const righe = leggiTesto(testo);
  for (const file of testi.file) {
    if (file.length < 4 || u16(file, 2) < 17 || u16(file, 2) > 18) continue;
    const nomi = leggiTesto(file);
    if (TIPI_ORIGINALI.every((t, k) => nomi[t] && righe[primaRiga - k]?.includes(nomi[t]))) return nomi;
  }
  return null;
}

/**
 * Riga del primo starter e le due prima: il nome lo mette il gioco, il tipo è scritto nel testo.
 * L'archivio della storia è enorme e non si può spostare: il testo può crescere al massimo di
 * `margine` byte. Se non basta si scrive un tipo solo, poi si tolgono le virgolette del nome.
 */
export function cambiaTipi(
  testo: Byte, primaRiga: number, nomiTipi: readonly string[], tipi: readonly (readonly number[])[], margine: number,
): Byte {
  const righe = leggiTesto(testo);
  for (const [quanti, virgolette] of [[2, true], [1, true], [1, false]] as const) {
    const nuove = new Map<number, string>();
    TIPI_ORIGINALI.forEach((originale, k) => {
      const riga = righe[primaRiga - k];
      const vecchio = nomiTipi[originale];
      if (!riga || !vecchio || !riga.includes(vecchio)) return;
      const nuova = riga.replace(vecchio, tipi[k]!.slice(0, quanti).map((t) => nomiTipi[t] ?? "").join("/"));
      nuove.set(primaRiga - k, virgolette ? nuova : nuova.replace(/[“”"]/g, ""));
    });
    if (nuove.size === 0) return testo;
    const cambiato = scriviRighe(testo, nuove);
    if (Math.ceil(cambiato.length / 4) * 4 <= Math.ceil(testo.length / 4) * 4 + margine) return cambiato;
  }
  return testo;
}

/** Toglie il segno di compressione dalla voce dell'overlay. */
export function voceNonCompressa(voce: Uint8Array): Byte {
  const nuova = voce.slice() as Byte;
  nuova[31] = voce[31]! & ~1;
  return nuova;
}
/** Voce di un overlay che resta compresso, con la nuova lunghezza. */
export function voceCompressa(voce: Uint8Array, lunghezza: number): Byte {
  const nuova = voce.slice() as Byte;
  scriviU32(nuova, 28, lunghezza | voce[31]! << 24);
  return nuova;
}
export const overlayCompresso = (voce: Uint8Array) => (voce[31]! & 1) === 1;
export const idFile = (voce: Uint8Array) => u32(voce, 24);
