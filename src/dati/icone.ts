// Le iconcine dei Pokémon, lette dalla ROM scelta da chi gioca e mostrate solo sul suo dispositivo: nel sito non ce n'è
// nessuna. La tavolozza di ogni specie è la stessa in tutti i giochi e viene da pokebw2 di fuddlesworth (GPL-3.0),
// src/pml/pml_pokemon_icon.c: https://github.com/fuddlesworth/pokebw2
import { u16, u32, type Byte } from "../core/binario.ts";
import type { Rom } from "../core/nds.ts";
import type { Profilo } from "../giochi/profili.ts";
import { narcOppureNiente } from "./archivi.ts";

const TAVOLOZZE = [
  "01110000221101220002100222022222222002100221000002221112120000022202011122111000000122222222222221220001112212",
  "21100100002201210220022200000022010000022011111122222220010220001220020012211112211100222000010222002001200200",
  "22000020000000212211111020101011101000000222202021111110220011120112211110222120022222200100002012002010102111",
  "11100021000001020002001000010002022000010220000220022010011110022000022000001000111100000010002222201020220010",
  "00000022211020010001100102102110220102200002200000001001110000022222200112200000002200000000111220101111001111",
  "0110001021001022001100002221110200011000200000011000000022221120000120200000010012022200021100000012",
].join("");
/** Archivio, file della prima specie (il Pokémon numero 0) e quanti file ha ognuna: nella quinta c'è anche la femmina. */
const DOVE: Record<string, readonly [percorso: string, primo: number, passo: number]> = {
  sinnohDP: ["poketool/icongra/poke_icon.narc", 7, 1],
  sinnohPt: ["poketool/icongra/pl_poke_icon.narc", 7, 1],
  johto: ["a/0/2/0", 7, 1],
  unima: ["a/0/0/7", 8, 2],
};
const doveSono = (p: Profilo) => DOVE[p.generazione === 5 ? "unima" : p.regione === "johto" ? "johto" : p.codice.startsWith("CPU") ? "sinnohPt" : "sinnohDP"]!;

/** Un'icona è un quadrato di 32 punti; ogni punto è mezzo byte, a quadretti di 8 per 8. */
export const LATO = 32;
export const PESO_ICONA = LATO * LATO / 2;
const COLORI = 16;
const QUADRETTO = 8;

export interface Icone {
  /** Tre tavolozze da 16 colori, quattro byte per colore: rosso, verde, blu e trasparenza. */
  colori: Byte;
  /** Le icone una dopo l'altra, dal Pokémon numero 0. */
  punti: Byte;
}

/** Il contenuto di un blocco di un file grafico del DS; null se non c'è. */
function blocco(dati: Uint8Array | undefined, nome: string): Uint8Array | null {
  if (!dati || dati.length < 16) return null;
  for (let pos = u16(dati, 12); pos + 8 <= dati.length;) {
    const lungo = u32(dati, pos + 4);
    if (String.fromCharCode(...dati.subarray(pos, pos + 4)) === nome) return dati.subarray(pos + 8, pos + lungo);
    if (lungo < 8) return null;
    pos += lungo;
  }
  return null;
}

/** Null se in questa ROM le icone non sono dove dovrebbero: la pagina mostra allora i colori dei tipi. */
export async function leggiIcone(rom: Rom, profilo: Profilo): Promise<Icone | null> {
  const [percorso, primo, passo] = doveSono(profilo);
  const id = rom.percorsi.get(percorso);
  const narc = id === undefined ? null : await narcOppureNiente(rom, id);
  const tavolozza = blocco(narc?.file[0], "TTLP");
  const quante = profilo.generazione === 5 ? 650 : 494;
  // Dopo 16 byte di descrizione i colori: due byte ognuno, cinque bit per rosso, verde e blu.
  if (!narc || !tavolozza || tavolozza.length < 16 + 3 * COLORI * 2) return null;
  const colori = new Uint8Array(3 * COLORI * 4);
  for (let i = 0; i < 3 * COLORI; i++) {
    const c = u16(tavolozza, 16 + i * 2);
    colori.set([c, c >> 5, c >> 10].map((v) => Math.round((v & 31) * 255 / 31)), i * 4);
    colori[i * 4 + 3] = i % COLORI === 0 ? 0 : 255;
  }
  const punti = new Uint8Array(quante * PESO_ICONA);
  for (let n = 0; n < quante; n++) {
    const disegno = blocco(narc.file[primo + n * passo], "RAHC");
    // 24 byte di descrizione; il disegno ha due pose, basta la prima.
    if (!disegno || disegno.length < 24 + PESO_ICONA) return null;
    punti.set(disegno.subarray(24, 24 + PESO_ICONA), n * PESO_ICONA);
  }
  return { colori, punti };
}

/** I 32 per 32 punti di un'icona, quattro byte ognuno, pronti da mostrare; null se quella specie manca. */
export function disegnaIcona({ colori, punti }: Icone, specie: number): Uint8ClampedArray<ArrayBuffer> | null {
  const dati = punti.subarray(specie * PESO_ICONA, (specie + 1) * PESO_ICONA);
  if (specie < 1 || dati.length < PESO_ICONA) return null;
  const tavolozza = Number(TAVOLOZZE[specie] ?? 0) * COLORI;
  const immagine = new Uint8ClampedArray(LATO * LATO * 4);
  const perRiga = LATO / QUADRETTO;
  for (let i = 0; i < LATO * LATO; i++) {
    const [quadretto, dentro] = [Math.floor(i / 64), i % 64];
    const x = (quadretto % perRiga) * QUADRETTO + dentro % QUADRETTO;
    const y = Math.floor(quadretto / perRiga) * QUADRETTO + Math.floor(dentro / QUADRETTO);
    const colore = (tavolozza + (i % 2 ? dati[i >> 1]! >> 4 : dati[i >> 1]! & 15)) * 4;
    immagine.set(colori.subarray(colore, colore + 4), (y * LATO + x) * 4);
  }
  return immagine;
}
/** Le icone rilette dal browser: null se il deposito contiene altro. */
export const valideIcone = (x: unknown): Icone | null => {
  const i = x as Icone | null | undefined;
  return i?.colori instanceof Uint8Array && i.punti instanceof Uint8Array && i.colori.length === 3 * COLORI * 4 ? i : null;
};
