// Dati di gioco inventati, con la stessa struttura di quelli veri.
import { scriviU16, scriviU32, type Byte } from "../src/core/binario.ts";
import { passo } from "../src/dati/allenatori.ts";
import { posti } from "../src/dati/incontri.ts";
import { aggiornaCrc } from "../src/core/nds.ts";
import { PROFILI } from "../src/giochi/profili.ts";
import { fintaRom, fintoNarc } from "./finta-rom.ts";

export const SPECIE = 709;
/** specie -> [metodo, parametro, destinazione] */
export const EVOLUZIONI: Record<number, [number, number, number][]> = {
  10: [[4, 16, 11]],
  11: [[4, 36, 12]],
  64: [[5, 0, 65]], // scambio
  95: [[6, 233, 208]], // scambio con strumento
  79: [[4, 37, 80], [6, 221, 199]], // Slowpoke
  366: [[6, 226, 367], [6, 227, 368]], // Clamperl
  588: [[7, 0, 589]], // Karrablast
  616: [[7, 0, 617]], // Shelmet
};

/** Come nel gioco, chi si evolve diventa più forte. */
const CRESCITA: Record<number, number> = { 10: 40, 11: 60, 12: 85, 64: 55, 65: 85, 95: 55, 208: 85 };

export function statistiche(): Byte[] {
  return Array.from({ length: SPECIE }, (_, id) => {
    const s = new Uint8Array(76);
    if (id === 0) return s;
    // Forza tra 180 e 600, sparsa in modo regolare.
    s.fill(CRESCITA[id] ?? 30 + ((id * 7) % 71), 0, 6);
    s[6] = id % 17;
    s[7] = id % 5 === 0 ? (id + 3) % 17 : id % 17;
    s[8] = id % 6 === 1 ? 45 : 120;
    s.fill(id % 3 === 0 ? 0xff : 0, 0x28, 0x38);
    return s;
  });
}

export function evoluzioni(): Byte[] {
  return Array.from({ length: SPECIE }, (_, id) => {
    const e = new Uint8Array(42);
    (EVOLUZIONI[id] ?? []).forEach(([m, p, a], i) => {
      scriviU16(e, i * 6, m);
      scriviU16(e, i * 6 + 2, p);
      scriviU16(e, i * 6 + 4, a);
    });
    return e;
  });
}

/** Zone con livelli crescenti; una su dieci ha le quattro stagioni. */
export function incontri(quante = 30): Byte[] {
  return Array.from({ length: quante }, (_, z) => {
    const zona = new Uint8Array(z % 10 === 9 ? 928 : 232);
    for (const p of posti(zona)) {
      if (z === 0) continue; // zona vuota, come nel gioco
      scriviU16(zona, p.pos, 1 + ((z * 13 + p.indice) % 600));
      zona[p.pos + 2] = 2 + z;
      zona[p.pos + 3] = 3 + z;
    }
    return zona;
  });
}

export interface Allenatore { record: Byte; squadra: Byte }

export function allenatori(quanti = 40): Allenatore[] {
  return Array.from({ length: quanti }, (_, i) => {
    const record = new Uint8Array(i === 0 ? 16 : 20);
    if (i === 0) return { record, squadra: new Uint8Array(8) };
    const tipo = i % 4;
    const numero = 1 + (i % 6);
    record[0] = tipo;
    record[3] = numero;
    const squadra = new Uint8Array(numero * passo(tipo));
    for (let j = 0; j < numero; j++) {
      const pos = j * passo(tipo);
      squadra[pos + 2] = Math.min(100, 4 + i * 2);
      scriviU16(squadra, pos + 4, [10, 64, 95, 200][(i + j) % 4]!);
      if (tipo & 2) scriviU16(squadra, pos + 8, 234);
      if (tipo & 1) scriviU16(squadra, pos + passo(tipo) - 8, 89);
    }
    return { record, squadra };
  });
}

export function curve(): Byte[] {
  return Array.from({ length: 8 }, () => {
    const c = new Uint8Array(404);
    for (let l = 2; l <= 100; l++) scriviU32(c, l * 4, l ** 3);
    return c;
  });
}

/** `altri`: archivi in più, per percorso. `overlay`: codice del gioco, compresso dove il secondo valore è vero. `basi`: dove si carica. */
export function romDiGioco(
  profilo = PROFILI[0]!, altri: Record<string, Byte[]> = {}, overlay: Record<number, [Byte, boolean]> = {}, basi: Record<number, number> = {},
): Byte {
  const a = allenatori();
  const contenuti: Record<string, Byte[]> = {
    statistiche: statistiche(),
    evoluzioni: evoluzioni(),
    selvatici: incontri(),
    allenatori: a.map((x) => x.record),
    squadre: a.map((x) => x.squadra),
    esperienza: curve(),
  };
  const tutti = {
    ...Object.fromEntries(Object.entries(profilo.archivi).map(([nome, p]) => [p, contenuti[nome] ?? [new Uint8Array(4)]])),
    ...altri,
  };
  const quanti = Math.max(-1, ...Object.keys(overlay).map(Number)) + 1;
  const rom = fintaRom(Object.fromEntries(Object.entries(tutti).map(([p, file]) => [p, fintoNarc(file)])), {
    codice: profilo.codice, coda: 0x10000, capienza: quanti > 0 ? 4 : 2, // la cartuccia vera ha più di 256 KB liberi
    overlay: Array.from({ length: quanti }, (_, i) => overlay[i]?.[0] ?? new Uint8Array(4)),
  });
  if (quanti > 0) {
    // Tabella degli overlay nello spazio vuoto dopo l'intestazione.
    scriviU32(rom, 0x50, 0x1000);
    scriviU32(rom, 0x54, quanti * 32);
    for (let i = 0; i < quanti; i++) {
      const voce = 0x1000 + i * 32;
      const [dati, compresso] = overlay[i] ?? [new Uint8Array(4), false];
      scriviU32(rom, voce, i);
      scriviU32(rom, voce + 4, basi[i] ?? BASE_OVERLAY);
      scriviU32(rom, voce + 24, i);
      scriviU32(rom, voce + 28, dati.length | (compresso ? 1 << 24 : 0));
    }
    aggiornaCrc(rom.subarray(0, 0x200));
  }
  return rom;
}
export const BASE_OVERLAY = 0x02150000;

export function cifra(righe: string[]): Byte {
  const tabella = 4 + righe.length * 8;
  const totale = tabella + righe.reduce((s, r) => s + (r.length + 1) * 2, 0);
  const d = new Uint8Array(16 + totale);
  scriviU16(d, 0, 1);
  scriviU16(d, 2, righe.length);
  d[12] = 16;
  let pos = tabella;
  righe.forEach((riga, i) => {
    let chiave = (0x7c89 + i * 0x2983) & 0xffff;
    d.set([pos & 255, (pos >> 8) & 255], 16 + 4 + i * 8);
    scriviU16(d, 16 + 8 + i * 8, riga.length + 1);
    for (const c of [...[...riga].map((x) => x.charCodeAt(0)), 0xffff]) {
      scriviU16(d, 16 + pos, c ^ chiave);
      chiave = ((chiave << 3) | (chiave >>> 13)) & 0xffff;
      pos += 2;
    }
  });
  return d;
}
