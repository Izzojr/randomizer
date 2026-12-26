import { allinea, scriviU16, scriviU32, type Byte } from "../src/core/binario.ts";
import { aggiornaCrc } from "../src/core/nds.ts";

const testo = (s: string) => new TextEncoder().encode(s);

/** NARC minimo; `coda` aggiunge byte di riempimento insoliti dopo ogni file. */
export function fintoNarc(file: Byte[], coda = 0): Byte {
  const btaf = 12 + file.length * 8;
  const posizioni: number[] = [];
  let dim = 0;
  for (const f of file) {
    posizioni.push(dim);
    dim += allinea(f.length, 4) + coda;
  }
  const gmif = 16 + btaf + 16;
  const n = new Uint8Array(gmif + 8 + dim).fill(0xff);
  n.set(testo("NARC"));
  scriviU16(n, 4, 0xfffe);
  scriviU16(n, 6, 0x0100);
  scriviU32(n, 8, n.length);
  scriviU16(n, 12, 16);
  scriviU16(n, 14, 3);
  n.set(testo("BTAF"), 16);
  scriviU32(n, 20, btaf);
  scriviU32(n, 24, file.length);
  file.forEach((f, i) => {
    scriviU32(n, 28 + i * 8, posizioni[i]!);
    scriviU32(n, 32 + i * 8, posizioni[i]! + f.length);
    n.set(f, gmif + 8 + posizioni[i]!);
  });
  n.set(testo("BTNF"), 16 + btaf);
  scriviU32(n, 20 + btaf, 16);
  scriviU32(n, 24 + btaf, 4);
  scriviU32(n, 28 + btaf, 0x00010000);
  n.set(testo("GMIF"), gmif);
  scriviU32(n, gmif + 4, 8 + dim);
  return n;
}

interface Cartella {
  sotto: Map<string, Cartella>;
  file: [string, Byte][];
}

export interface Opzioni {
  codice?: string;
  overlay?: Byte[];
  /** Spazio vuoto in fondo; 0 = ROM accorciata. */
  coda?: number;
  capienza?: number;
  /** Fine dell'area DSi dichiarata a 0x210. */
  fineDsi?: number;
  /** Inizio dell'area DSi, a passi di 0x80000 come in una cartuccia vera. */
  inizioDsi?: number;
}

/** ROM sintetica: contiene solo ciò che serve al filesystem, nessun dato di gioco. */
export function fintaRom(file: Record<string, Byte>, opzioni: Opzioni = {}): Byte {
  const { codice = "IREI", overlay = [], coda = 0x4000, capienza = 0, fineDsi, inizioDsi = 0 } = opzioni;
  const radice: Cartella = { sotto: new Map(), file: [] };
  for (const [percorso, dati] of Object.entries(file)) {
    const parti = percorso.split("/");
    const nome = parti.pop()!;
    let c = radice;
    for (const p of parti) {
      if (!c.sotto.has(p)) c.sotto.set(p, { sotto: new Map(), file: [] });
      c = c.sotto.get(p)!;
    }
    c.file.push([nome, dati]);
  }

  // Le cartelle si numerano in ordine di visita, i file seguono gli overlay.
  const cartelle: { c: Cartella; padre: number }[] = [{ c: radice, padre: 0 }];
  const idCartella = new Map<Cartella, number>([[radice, 0xf000]]);
  for (let i = 0; i < cartelle.length; i++) {
    for (const s of cartelle[i]!.c.sotto.values()) {
      idCartella.set(s, 0xf000 + cartelle.length);
      cartelle.push({ c: s, padre: 0xf000 + i });
    }
  }
  const contenuti = [...overlay];
  const principale: number[] = [];
  const nomi: number[] = [];
  for (const { c, padre } of cartelle) {
    const voce = new Uint8Array(8);
    scriviU32(voce, 0, cartelle.length * 8 + nomi.length);
    scriviU16(voce, 4, contenuti.length);
    scriviU16(voce, 6, padre || cartelle.length);
    principale.push(...voce);
    for (const [nome, dati] of c.file) {
      nomi.push(nome.length, ...testo(nome));
      contenuti.push(dati);
    }
    for (const [nome, s] of c.sotto) {
      const id = idCartella.get(s)!;
      nomi.push(0x80 | nome.length, ...testo(nome), id & 0xff, id >> 8);
    }
    nomi.push(0);
  }

  const fnt = Uint8Array.from([...principale, ...nomi]);
  const fntInizio = 0x4000;
  const fatInizio = allinea(fntInizio + fnt.length, 0x200);
  let pos = allinea(fatInizio + contenuti.length * 8, 0x200);
  const intervalli = contenuti.map((d) => {
    const inizio = pos;
    pos = allinea(pos + d.length, 0x200);
    return [inizio, inizio + d.length] as const;
  });
  const usati = intervalli.at(-1)![1];

  const rom = new Uint8Array(Math.max(usati + 0x88, fineDsi ?? 0) + coda).fill(0xff);
  rom.fill(0, 0, 0x4000);
  rom.set(testo("POKEMON FINT"));
  rom.set(testo(codice), 0x0c);
  rom[0x14] = capienza;
  scriviU32(rom, 0x40, fntInizio);
  scriviU32(rom, 0x44, fnt.length);
  scriviU32(rom, 0x48, fatInizio);
  scriviU32(rom, 0x4c, contenuti.length * 8);
  scriviU32(rom, 0x80, usati);
  rom.fill(0x55, usati, usati + 0x88); // firma RSA finta
  if (fineDsi) {
    rom[0x12] = 2;
    scriviU16(rom, 0x92, inizioDsi / 0x80000);
    scriviU32(rom, 0x210, fineDsi);
    rom.fill(0x66, inizioDsi || usati + 0x88, fineDsi);
  }
  rom.set(fnt, fntInizio);
  intervalli.forEach(([inizio, fine], i) => {
    scriviU32(rom, fatInizio + i * 8, inizio);
    scriviU32(rom, fatInizio + i * 8 + 4, fine);
    rom.set(contenuti[i]!, inizio);
  });
  aggiornaCrc(rom.subarray(0, 0x200));
  return rom;
}

export const byte = (lunghezza: number, valore: number): Byte =>
  new Uint8Array(lunghezza).fill(valore);
