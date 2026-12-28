// Testi della quarta generazione (Diamante, Perla, Platino). Cifratura e tabella dei caratteri da
// Universal Pokémon Randomizer FVX (GPL-3.0), Generation4.tbl e PokeTextData.java:
// https://github.com/upr-fvx/universal-pokemon-randomizer-fvx
import { scriviU16, scriviU32, u16, u32, type Byte } from "../core/binario.ts";
import type { Narc } from "../core/narc.ts";

/** Caratteri dal codice 2 in poi: giapponese, poi latino. "¤" sta per i simboli che non sono lettere. */
const CARATTERI = [
  "ぁあぃいぅうぇえぉおかがきぎくぐけげこごさざしじすずせぜそぞただちぢっつづてでとどなにぬねのはばぱひびぴふぶぷへべぺほぼぽまみむめもゃやゅゆょよらりるれろわをん",
  "ァアィイゥウェエォオカガキギクグケゲコゴサザシジスズセゼソゾタダチヂッツヅテデトドナニヌネノハバパヒビピフブプヘベペホボポマミムメモャヤュユョヨラリルレロワヲン",
  "０１２３４５６７８９ＡＢＣＤＥＦＧＨＩＪＫＬＭＮＯＰＱＲＳＴＵＶＷＸＹＺａｂｃｄｅｆｇｈｉｊｋｌｍｎｏｐｑｒｓｔｕｖｗｘｙｚ¤！？、。…・／「」『』（）♂♀＋ー",
  "×÷=~：；．，♠♣♥♦★◎○□△◇＠♪%¤¤¤¤¤¤¤¤¤¤¤円¤¤¤¤¤¤¤¤←↑↓→¤&0123456789ABCDEFGHIJKLMNOPQRSTUVW",
  "XYZabcdefghijklmnopqrstuvwxyzÀÁÂ¤Ä¤¤ÇÈÉÊËÌÍÎÏ¤ÑÒÓÔ¤Ö×¤ÙÚÛÜ¤¤ßàáâ¤ä¤¤çèéêëìíîï¤ñò",
  "óô¤ö÷¤ùúûü¤¤¤Œœ¤¤ªº¤¤ʳ¥¡¿!?,.…·/‘’“”„«»()♂♀+-*#=¤~:;♠♣♥♦★◎○□△◇@♪%¤¤¤¤¤¤¤¤¤¤¤ ",
].join("");
const PRIMO_CARATTERE = 2;
/** I caratteri coreani seguono l'ordine dello standard KS X 1001: righe da 94. */
const [PRIMO_COREANO, ULTIMO_COREANO] = [0x401, 0xd2e];
const coreano = new TextDecoder("euc-kr");

function carattere(codice: number): string {
  if (codice >= PRIMO_COREANO && codice <= ULTIMO_COREANO) {
    const n = codice - PRIMO_COREANO;
    return coreano.decode(Uint8Array.of(0xb0 + Math.floor(n / 94), 0xa1 + n % 94));
  }
  const c = CARATTERI[codice - PRIMO_CARATTERE];
  return c === undefined || c === "¤" ? "" : c;
}

/** Un nome scritto da chi gioca, come sta nel salvataggio. */
export function nomeQuarta(dati: Uint8Array): string {
  const codici = Array.from({ length: dati.length >> 1 }, (_, i) => u16(dati, i * 2));
  const fine = codici.indexOf(FINE);
  return (fine < 0 ? codici : codici.slice(0, fine)).map(carattere).join("").normalize("NFKC").trim();
}

/** Lettera uguale per maiuscole e minuscole, larghe e strette: serve ai confronti. Ciò che non è una lettera vale solo sé stesso. */
export const letteraBase = (codice: number) => carattere(codice).normalize("NFKC").toUpperCase() || `#${codice}`;

const FINE = 0xffff;
/** Primo codice delle righe compresse, per esempio i nomi degli allenatori. */
const COMPRESSA = 0xf100;

/** Caratteri da 9 bit, uno dopo l'altro; di ogni parola si usano solo i 15 bit più bassi. 0x1ff chiude la riga. */
function espandi(codici: readonly number[]): number[] {
  const chiari: number[] = [];
  let [resto, bit] = [0, 0];
  for (const parola of codici.slice(1)) {
    resto |= (parola & 0x7fff) << bit;
    bit += 15;
    for (; bit >= 9; bit -= 9, resto >>>= 9) {
      const c = resto & 0x1ff;
      if (c === 0x1ff) return chiari;
      chiari.push(c);
    }
  }
  return chiari;
}

const mascheraVoce = (seme: number, riga: number) => {
  const chiave = (((seme * 0x2fd) & FINE) * (riga + 1)) & FINE;
  return (chiave | chiave << 16) >>> 0;
};
/** Cifra o decifra una riga: è la stessa operazione. */
function* cifrati(codici: Iterable<number>, riga: number): Generator<number> {
  let chiave = (0x91bd3 * (riga + 1)) & FINE;
  for (const c of codici) {
    yield c ^ chiave;
    chiave = (chiave + 0x493d) & FINE;
  }
}

/** Codici di ogni riga, chiusura compresa; null se il file non ha la forma prevista. */
export function righeQuarta(dati: Uint8Array): number[][] | null {
  if (dati.length < 4) return null;
  const [quante, seme] = [u16(dati, 0), u16(dati, 2)];
  if (4 + quante * 8 > dati.length) return null;
  const righe: number[][] = [];
  for (let i = 0; i < quante; i++) {
    const maschera = mascheraVoce(seme, i);
    const inizio = (u32(dati, 4 + i * 8) ^ maschera) >>> 0;
    const lunga = (u32(dati, 8 + i * 8) ^ maschera) >>> 0;
    if (inizio + lunga * 2 > dati.length) return null;
    righe.push([...cifrati(Array.from({ length: lunga }, (_, j) => u16(dati, inizio + j * 2)), i)]);
  }
  return righe;
}

/** File di testo con queste righe, una dopo l'altra. `seme`: numero scelto dal gioco per nascondere le posizioni. */
export function componiQuarta(righe: readonly (readonly number[])[], seme: number): Byte {
  let pos = 4 + righe.length * 8;
  const dati = new Uint8Array(pos + righe.reduce((t, r) => t + r.length * 2, 0));
  scriviU16(dati, 0, righe.length);
  scriviU16(dati, 2, seme);
  righe.forEach((riga, i) => {
    const maschera = mascheraVoce(seme, i);
    scriviU32(dati, 4 + i * 8, (pos ^ maschera) >>> 0);
    scriviU32(dati, 8 + i * 8, (riga.length ^ maschera) >>> 0);
    for (const c of cifrati(riga, i)) {
      scriviU16(dati, pos, c);
      pos += 2;
    }
  });
  return dati;
}
export const semeQuarta = (dati: Uint8Array) => u16(dati, 2);

/** Codici di una riga senza la chiusura, con i nomi compressi già aperti. */
export function senzaFine(codici: readonly number[]): number[] {
  const chiari = codici[0] === COMPRESSA ? espandi(codici) : codici;
  const fine = chiari.indexOf(FINE);
  return fine < 0 ? [...chiari] : chiari.slice(0, fine);
}

/** Tutte le righe di un file di testo; vuoto se non ha la forma prevista. */
export const leggiTestoQuarta = (dati: Uint8Array): string[] => (
  righeQuarta(dati)?.map((riga) => senzaFine(riga).map(carattere).join("")) ?? []);

/** A capo; nuova finestra dopo aver premuto un tasto. */
const [A_CAPO, CONTINUA] = [0xe000, 0x25bc];
/** Spazio giapponese e spazio occidentale. */
const SPAZI = [1, 0x1de] as const;
/** Lo spazio usato di più in queste righe. */
export function spazioDi(righe: readonly (readonly number[])[]): number {
  const quanti = SPAZI.map((s) => righe.reduce((t, r) => t + r.filter((c) => c === s).length, 0));
  return quanti[0]! > quanti[1]! ? SPAZI[0] : SPAZI[1];
}
let coreani: Map<string, number> | undefined;

/** Codici di un testo nostro, chiusura compresa; `{0}` e simili sono `variabili`. */
export function codificaQuarta(testo: string, variabili: readonly (readonly number[])[], spazio: number): number[] {
  const codici = testo.split(/\{(\d)\}/).flatMap((parte, i) => (i % 2 ? variabili[Number(parte)]! : [...parte].map((c) => {
    if (c === "\n") return A_CAPO;
    if (c === "\f") return CONTINUA;
    if (c === " " || c === "\u3000") return spazio;
    // Le lettere occidentali compaiono due volte: quelle a mezza larghezza vengono dopo.
    const latino = CARATTERI.lastIndexOf(c === "'" ? "’" : c);
    if (latino >= 0) return latino + PRIMO_CARATTERE;
    coreani ??= new Map(Array.from({ length: ULTIMO_COREANO - PRIMO_COREANO + 1 }, (_, n) => [carattere(PRIMO_COREANO + n), PRIMO_COREANO + n]));
    const codice = coreani.get(c);
    if (codice === undefined) throw new Error(`Lettera assente nel gioco: ${c}`);
    return codice;
  })));
  return [...codici, FINE];
}

/** "HO-OH" diventa "Ho-Oh": in questi giochi i nomi dei Pokémon sono tutti maiuscoli. */
export const comeNome = (nome: string) => (nome !== nome.toUpperCase() ? nome
  : nome.toLowerCase().replace(/(^|[\s\-.])(\p{L})/gu, (_, prima: string, lettera: string) => prima + lettera.toUpperCase()));

/** Elenco di nomi dal file indicato; null se non sembra quello giusto. */
export function leggiNomiQuarta(testi: Narc, numero: number, minimo: number): string[] | null {
  const file = testi.file[numero];
  if (!file) return null;
  const righe = leggiTestoQuarta(file);
  return righe.length >= minimo ? righe : null;
}
