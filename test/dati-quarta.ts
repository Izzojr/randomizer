// Dati di gioco inventati, con la struttura di Diamante, Perla e Platino.
import { chiudiBlz } from "../src/core/compressione.ts";
import { scriviU16, scriviU32, type Byte } from "../src/core/binario.ts";
import { aggiornaCrc } from "../src/core/nds.ts";
import type { ProfiloSinnoh } from "../src/giochi/profili.ts";
import { fintaRom, fintoNarc } from "./finta-rom.ts";
import { funzioniNomi, overlayScelta, PRIMA_PALESTRA, scriptQuarta, variabile } from "./storia-quarta.ts";

export const SPECIE_QUARTA = 508;
const FINE = 0xffff;

/** Lettere latine nel codice del gioco. */
function codiceDi(c: string): number {
  if (c >= "0" && c <= "9") return 0x121 + c.charCodeAt(0) - 48;
  if (c >= "A" && c <= "Z") return 0x12b + c.charCodeAt(0) - 65;
  if (c >= "a" && c <= "z") return 0x145 + c.charCodeAt(0) - 97;
  if (c >= "À" && c <= "ÿ") return 0x15f + c.charCodeAt(0) - 0xc0;
  return c === "-" ? 0x1be : c === "." ? 0x1ae : c === "'" ? 0x1b3 : c === "♀" ? 0x1bc : c === "♂" ? 0x1bb : 0x1de;
}

/** Una riga può essere anche un elenco di codici. `compressa`: come i nomi degli allenatori, con 9 bit per lettera. */
export function cifraQuarta(righe: readonly (string | readonly number[])[], compressa = false): Byte {
  const codici = righe.map((riga) => {
    const lettere = typeof riga === "string" ? [...riga].map(codiceDi) : riga;
    if (!compressa) return [...lettere, FINE];
    const parole = [0xf100];
    let [resto, bit] = [0, 0];
    for (const c of [...lettere, 0x1ff]) {
      resto |= c << bit;
      bit += 9;
      for (; bit >= 15; bit -= 15, resto >>>= 15) parole.push(resto & 0x7fff);
    }
    if (bit > 0) parole.push((resto | 0x7fff << bit) & 0x7fff);
    return [...parole, FINE];
  });
  const d = new Uint8Array(4 + righe.length * 8 + codici.reduce((t, c) => t + c.length * 2, 0));
  const seme = 0x1234;
  scriviU16(d, 0, righe.length);
  scriviU16(d, 2, seme);
  let pos = 4 + righe.length * 8;
  codici.forEach((riga, i) => {
    const k = (seme * 0x2fd * (i + 1)) & FINE;
    const maschera = (k | k << 16) >>> 0;
    scriviU32(d, 4 + i * 8, (pos ^ maschera) >>> 0);
    scriviU32(d, 8 + i * 8, (riga.length ^ maschera) >>> 0);
    let chiave = (0x91bd3 * (i + 1)) & FINE;
    for (const c of riga) {
      scriviU16(d, pos, c ^ chiave);
      chiave = (chiave + 0x493d) & FINE;
      pos += 2;
    }
  });
  return d;
}

/** specie -> [metodo, parametro, destinazione], con i numeri dei metodi della quarta generazione. */
export const EVOLUZIONI_QUARTA: Record<number, [number, number, number][]> = {
  1: [[4, 16, 2]], 2: [[4, 32, 3]],
  61: [[7, 84, 62], [6, 221, 186]], // Poliwhirl: pietra o scambio con strumento
  64: [[5, 0, 65]],
  79: [[4, 37, 80], [6, 221, 199]],
  95: [[6, 233, 208]],
  133: [[25, 0, 470], [7, 84, 134], [2, 0, 196]],
  366: [[6, 226, 367], [6, 227, 368]],
  387: [[4, 18, 388]], 388: [[4, 32, 389]], 390: [[4, 14, 391]], 391: [[4, 36, 392]], 393: [[4, 16, 394]], 394: [[4, 36, 395]],
};

export function statistiche(): Byte[] {
  return Array.from({ length: SPECIE_QUARTA }, (_, id) => {
    const s = new Uint8Array(44);
    if (id === 0) return s;
    s.fill(30 + ((id * 7) % 71), 0, 6);
    for (const [da, evoluta] of [[1, 2], [2, 3], [387, 388], [388, 389], [390, 391], [391, 392], [393, 394], [394, 395]] as const) {
      if (id === da) s.fill(45, 0, 6);
      if (id === evoluta) s.fill([3, 389, 392, 395].includes(id) ? 90 : 65, 0, 6);
    }
    const t = id % 17;
    s[6] = s[7] = t > 8 ? t + 1 : t; // il 9 è "???"
    if (id >= 387 && id <= 395) s[6] = s[7] = [12, 10, 11][Math.floor((id - 387) / 3)]!;
    s[8] = 120;
    s[22] = 1 + (id % 100);
    s[23] = 7;
    s.fill(id % 3 === 0 ? 0xff : 0, 28, 41);
    return s;
  });
}

export const evoluzioni = (): Byte[] => Array.from({ length: SPECIE_QUARTA }, (_, id) => {
  const e = new Uint8Array(44);
  (EVOLUZIONI_QUARTA[id] ?? []).flat().forEach((n, i) => scriviU16(e, i * 2, n));
  return e;
});

/** Quattro mosse per tutti, ai livelli 1, 5, 10 e 20. */
export const mosseApprese = (): Byte[] => Array.from({ length: SPECIE_QUARTA }, (_, id) => {
  const d = new Uint8Array(12).fill(0xff);
  [[33, 1], [45, 5], [1 + (id % 400), 10], [89, 20]].forEach(([m, l], i) => scriviU16(d, i * 2, m! | l! << 9));
  return d;
});
export const mosse = (): Byte[] => Array.from({ length: 471 }, (_, id) => {
  const m = new Uint8Array(16);
  const t = id % 17;
  m.set([id % 3, id % 3 === 2 ? 0 : 40 + (id % 60), t > 8 ? t + 1 : t, id % 10 === 0 ? 0 : 100, 20], 2);
  // Le conoscono tutti dall'inizio: un attacco normale e una mossa senza danno, come per uno starter vero.
  if (id === 33) m[3] = 40;
  if (id === 45) m.set([2, 0], 2);
  m[10] = id === 98 ? 1 : id === 433 ? 0xf9 : 0;
  return m;
});

/** Livello di ogni zona: quello vero dove il randomizer lo controlla. */
const livelloZona = (z: number) => ({ 140: 3, 141: 3, 47: 40, 57: 53 })[z] ?? 2 + (z % 50);
export function zoneQuarta(): Byte[] {
  return Array.from({ length: 183 }, (_, z) => {
    const d = new Uint8Array(424);
    if (z >= 81 && z <= 105) return d.fill(0xaa); // zone mai usate, con dati senza senso
    const specie = (n: number) => 1 + ((z * 13 + n) % 386);
    if (z % 9 !== 4) {
      scriviU32(d, 0, 30);
      for (let i = 0; i < 12; i++) {
        d[4 + i * 8] = livelloZona(z);
        scriviU32(d, 8 + i * 8, specie(i % 6));
      }
      for (let i = 0; i < 10; i++) scriviU32(d, 100 + i * 4, specie(i));
      scriviU32(d, 160, 7); // tabella degli Unown
      for (let i = 0; i < 10; i++) scriviU32(d, 164 + i * 4, specie(4 + (i % 2)));
    }
    for (const [blocco, inizio] of [204, 248, 292, 336, 380].entries()) {
      if (blocco === 1 || z % 3 !== 0) continue;
      scriviU32(d, inizio, 10);
      for (let i = 0; i < 5; i++) {
        d.set([livelloZona(z) + 5, livelloZona(z)], inizio + 4 + i * 8);
        scriviU32(d, inizio + 8 + i * 8, [129, 54, 60, 72, 118][i]!);
      }
    }
    return d;
  });
}

/** Incontri fuori dalle zone: Feebas, le sue caselle, alberi di miele, Giardino Trofeo, Gran Palude, posizioni nella palude. */
export function specialiQuarta(): Byte[] {
  const elenco = (quanti: number, specie: (i: number) => number) => {
    const d = new Uint8Array(quanti * 4);
    for (let i = 0; i < quanti; i++) scriviU32(d, i * 4, specie(i));
    return d;
  };
  const miele = [elenco(6, (i) => [10, 13, 21, 23, 16, 16][i]!), elenco(6, (i) => [23, 21, 10, 16, 16, 127][i]!), elenco(6, () => 143)];
  return [
    elenco(1, () => 129), elenco(8, (i) => i), ...miele, ...miele, elenco(16, (i) => 200 + i),
    elenco(32, (i) => 40 + (i % 15)), elenco(32, (i) => 60 + (i % 9)), elenco(8, (i) => i),
  ];
}

/** Rivale, palestre e altri: `[numero, classe, livello, specie]`. */
export function squadreQuarta(bolli: boolean): { record: Byte[]; squadre: Byte[] } {
  const record: Byte[] = [];
  const squadre: Byte[] = [];
  for (let id = 0; id < (bolli ? 928 : 850); id++) {
    const r = new Uint8Array(20);
    const primo = id >= 850 && id <= 852 ? 850 : id >= 247 && id <= 249 ? 247 : 0;
    const starter = primo ? [387, 390, 393][id - primo]! : 0;
    const tipo = primo || id === 0 ? 0 : id % 4;
    const numero = id === 0 ? 0 : starter ? (primo === 850 ? 1 : 2) : 1 + (id % 4);
    r.set([tipo, starter ? 63 : 2 + (id % 60), 0, numero]);
    r[12] = 1;
    scriviU32(r, 16, id % 30 === 7 ? 2 : 0);
    const lungo = 6 + (tipo & 2 ? 2 : 0) + (tipo & 1 ? 8 : 0) + (bolli ? 2 : 0);
    const s = new Uint8Array(numero * lungo);
    for (let j = 0; j < numero; j++) {
      const pos = j * lungo;
      scriviU16(s, pos, 50);
      scriviU16(s, pos + 2, primo === 850 ? 5 : primo ? 7 + j * 2 : 5 + (id % 55));
      scriviU16(s, pos + 4, j === numero - 1 && starter ? starter : 1 + ((id * 3 + j) % 386) | (id === 300 ? 1 << 10 : 0));
      if (tipo & 2) scriviU16(s, pos + 6, 155);
      if (tipo & 1) scriviU16(s, pos + (tipo & 2 ? 8 : 6), 33);
      if (bolli) scriviU16(s, pos + lungo - 2, 100 + j);
    }
    record.push(r);
    squadre.push(s);
  }
  return { record, squadre };
}

/** Banchi secondari dei negozi, nell'ordine del gioco. */
export const BANCHI = [
  [146, 14], [141, 14, 6], [140, 14, 6], [146, 14, 6, 8], [36, 34, 35, 37], [143, 14, 6, 8], [146, 6, 8, 13], [146, 8, 13, 15],
  [17, 26, 25], [4, 3, 2, 78, 137, 138, 139, 145], [59, 57, 58, 55, 56, 60, 61, 62], [46, 47], [410, 344], [365, 352],
  [146, 13, 15, 10], [144, 13, 15, 10], [146, 15, 10, 9], [142, 11], [14, 6, 8, 13, 15, 10, 9, 11],
];
export const [ELENCO_BANCHI, PRIMO_BANCO] = [0xf8000, 0xf8100];
const MAPPE = 200;
/** Testi di ogni palestra, posizione delle funzioni sui nomi degli starter. */
export const [TESTI_PALESTRA, FUNZIONI_NOMI] = [100, 0xf9000];
export const codiciDi = (testo: string) => [...testo].map(codiceDi);
export const elenco = (n: number, nome: string) => Array.from({ length: n }, (_, i) => `${nome} ${i}`);

/** Strumenti senza i numeri vuoti; prezzo 10 volte il numero, tranne i quattro che il randomizer riconosce. */
function strumenti(primoVuoto: number): Byte[] {
  const prezzi: Record<number, number> = { 57: 500, 84: 2100, 235: 2100, 252: 2100 };
  return Array.from({ length: 468 }, (_, id) => id).filter((id) => id < primoVuoto || id >= 135).map((id) => {
    const d = new Uint8Array(34);
    scriviU16(d, 0, prezzi[id] ?? id * 10);
    return d;
  });
}

export const curve = (): Byte[] => Array.from({ length: 8 }, () => {
  const c = new Uint8Array(404);
  for (let l = 2; l <= 100; l++) scriviU32(c, l * 4, l ** 3);
  return c;
});

/** L'overlay con cui ragionano gli avversari. */
export const PENSIERI = 14;
/** Cose in più da mettere nella ROM finta: archivi, script e testi per numero, overlay per numero. */
export interface Aggiunte { archivi?: Record<string, Byte[]>; script?: Record<number, Byte>; testi?: Record<number, Byte>; overlay?: Record<number, Byte> }
/** Una ROM finta completa. `guasti`: cambia il codice principale prima di scriverla. `pensieri`: script degli avversari. */
export function romQuarta(
  profilo: ProfiloSinnoh, guasti: (codice: Byte) => void = () => {}, { scelta = overlayScelta(), coda = 0x100000, pensieri, speciali = specialiQuarta(), aggiunte = {} }:
  { scelta?: Byte; coda?: number; pensieri?: Byte; speciali?: Byte[]; aggiunte?: Aggiunte } = {},
): Byte {
  const { record, squadre } = squadreQuarta(profilo.bolli);
  const nomi: Record<keyof ProfiloSinnoh["testi"], string[]> = {
    specie: elenco(496, "SPECIE"), strumenti: elenco(468, "Strumento"), mosse: elenco(468, "Mossa"),
    luoghi: elenco(130, "Luogo"), allenatori: elenco(record.length, "Tizio"), classi: elenco(105, "Classe"), abilita: elenco(124, "Dote"),
  };
  const testi: Byte[] = Array.from({ length: 720 }, () => new Uint8Array(4));
  for (const [quali, numero] of Object.entries(profilo.testi) as [keyof typeof nomi, number][]) {
    testi[numero] = cifraQuarta(nomi[quali], quali === "allenatori");
  }
  // "Pokémon Tipo387 SPECIE 387!", con un colore in mezzo come nel terzo starter del gioco.
  testi[profilo.starter.categorie] = cifraQuarta(elenco(494, "Tipo"));
  testi[profilo.starter.testo] = cifraQuarta(["Ecco", ...[387, 390, 393].map((s) => [
    ...codiciDi(`Tipo ${s}`), 0xfffe, 0xff00, 1, 2, ...codiciDi(`SPECIE ${s}`), 0x1ab]), "Quale"]);
  const capi = profilo.tappe.filter((t) => !t.lega && !t.finale).map((t) => t.boss[0]![0]!);
  capi.forEach((_, i) => {
    testi[TESTI_PALESTRA + i] = cifraQuarta(["Lotta", [...variabile(0x103, 0), ...codiciDi(" ha la medaglia")], "Una mossa"]);
  });
  Object.entries(aggiunte.testi ?? {}).forEach(([n, d]) => { testi[Number(n)] = d; });
  const script = scriptQuarta(capi);
  for (const [n, d] of Object.entries(aggiunte.script ?? {})) {
    while (script.length <= Number(n)) script.push(new Uint8Array([2, 0]));
    script[Number(n)] = d;
  }
  const contenuti: Record<keyof ProfiloSinnoh["archivi"], Byte[]> = {
    testi, statistiche: statistiche(), esperienza: curve(), mosseApprese: mosseApprese(), evoluzioni: evoluzioni(), mosse: mosse(),
    allenatori: record, squadre, selvatici: zoneQuarta(),
  };

  const codice = new Uint8Array(0x100000);
  for (let i = 0; i < MAPPE; i++) {
    const pos = profilo.mappe.tabella + i * 24;
    scriviU16(codice, pos + 14, i < 183 ? i : 0xffff);
    scriviU16(codice, pos + 4, i);
    scriviU16(codice, pos + 8, i >= PRIMA_PALESTRA && i < PRIMA_PALESTRA + 8 ? TESTI_PALESTRA + i - PRIMA_PALESTRA : 5);
    if (profilo.mappe.byteNome === 1) codice[pos + 18] = i % 130;
    else scriviU16(codice, pos + 18, i % 130);
  }
  scriviU32(codice, profilo.negozi.puntatore, 0x02000000 + ELENCO_BANCHI);
  let pos = PRIMO_BANCO;
  BANCHI.forEach((merce, n) => {
    scriviU32(codice, ELENCO_BANCHI + n * 4, 0x02000000 + pos);
    for (const id of [...merce, 0xffff]) {
      scriviU16(codice, pos, id);
      pos += 2;
    }
  });
  codice.set(funzioniNomi(), FUNZIONI_NOMI);
  guasti(codice);

  const file = Object.fromEntries(Object.entries(profilo.archivi).map(([nome, p]) => [p, fintoNarc(contenuti[nome as keyof typeof contenuti])]));
  const corpo = fintaRom({
    ...file, [profilo.negozi.strumenti]: fintoNarc(strumenti(profilo.negozi.primoVuoto)), [profilo.mappe.elenco]: new Uint8Array(MAPPE * 16),
    [profilo.script]: fintoNarc(script), [profilo.speciali.percorso]: fintoNarc(speciali),
    ...Object.fromEntries(Object.entries(aggiunte.archivi ?? {}).map(([p, f]) => [p, fintoNarc(f)])),
  }, {
    codice: profilo.codice, coda, capienza: 6,
    overlay: Array.from({ length: 80 }, (_, i) => (i === profilo.starter.overlay ? scelta : i === PENSIERI && pensieri ? chiudiBlz(pensieri) : aggiunte.overlay?.[i] ?? new Uint8Array(4))),
  });
  return conCodice(corpo, codice, 80, pensieri ? new Map([[PENSIERI, pensieri]]) : new Map());
}

/** Aggiunge alla ROM il codice principale e la tabella degli overlay. `compressi`: contenuto di quelli compressi. */
export function conCodice(corpo: Byte, codice: Byte, overlay: number, compressi: ReadonlyMap<number, Byte>): Byte {
  // Stanno in fondo, oltre lo spazio per i file spostati.
  const tabella = new Uint8Array(overlay * 32);
  for (let i = 0; i < overlay; i++) {
    scriviU32(tabella, i * 32, i);
    scriviU32(tabella, i * 32 + 24, i);
    const dati = compressi.get(i);
    if (!dati) continue;
    scriviU32(tabella, i * 32 + 8, dati.length);
    scriviU32(tabella, i * 32 + 28, chiudiBlz(dati).length | 1 << 24);
  }
  const rom = new Uint8Array(corpo.length + codice.length + tabella.length);
  rom.set(corpo);
  rom.set(codice, corpo.length);
  rom.set(tabella, corpo.length + codice.length);
  scriviU32(rom, 0x50, corpo.length + codice.length);
  scriviU32(rom, 0x54, tabella.length);
  scriviU32(rom, 0x20, corpo.length);
  scriviU32(rom, 0x28, 0x02000000); // indirizzo a cui il gioco carica il codice
  scriviU32(rom, 0x2c, codice.length);
  aggiornaCrc(rom.subarray(0, 0x200));
  return rom;
}
