// Dati inventati nel formato di HeartGold e SoulSilver: servono a provare il generatore senza una ROM vera.
import { scriviU16, scriviU32, type Byte } from "../src/core/binario.ts";
import { chiudiBlz, chiudiBlzEsatto } from "../src/core/compressione.ts";
import { PROTETTA } from "../src/core/codice.ts";
import { Script } from "../src/dati/script.ts";
import type { ProfiloQuarta, SpecialiJohto } from "../src/giochi/profili.ts";
import { fintaRom, fintoNarc } from "./finta-rom.ts";
import { cifraQuarta, codiciDi, conCodice, curve, elenco, evoluzioni, mosse, mosseApprese, statistiche } from "./dati-quarta.ts";
import { pcFinto, variabile } from "./storia-quarta.ts";

export const [ZONE, MAPPE, ALLENATORI] = [142, 160, 738];
const STARTER = [152, 155, 158];
const RIVALI = [495, 496, 497];

/** Livello di ogni zona: quello vero dove il randomizer lo controlla. */
const livelloZona = (z: number) => ({ 1: 2, 4: 2, 110: 30, 141: 40 })[z] ?? 2 + (z % 50);
/** Zone da 196 byte: frequenze, livelli, tre momenti della giornata, radio, acqua, roccia, tre ami, sciami. */
export function zoneJohto(): Byte[] {
  return Array.from({ length: ZONE }, (_, z) => {
    const d = new Uint8Array(196);
    const specie = (n: number) => 1 + ((z * 13 + n) % 251);
    if (z % 9 !== 7) {
      d[0] = 30;
      d.fill(livelloZona(z), 8, 20);
      for (let i = 0; i < 36; i++) scriviU16(d, 20 + i * 2, specie(i % 6 + (i >= 24 ? 3 : 0)));
      for (let i = 0; i < 4; i++) scriviU16(d, 92 + i * 2, specie(9 + i));
      scriviU16(d, 188, specie(1));
    }
    const pesci = [129, 54, 60, 72, 118];
    for (const [k, inizio, quanti] of [[1, 100, 5], [2, 120, 2], [3, 128, 5], [4, 148, 5], [5, 168, 5]] as const) {
      if (k === 2 ? z % 7 !== 0 : z % 3 !== 0) continue;
      d[k] = 10;
      for (let i = 0; i < quanti; i++) {
        d.set([livelloZona(z), livelloZona(z) + 5], inizio + i * 4);
        scriviU16(d, inizio + i * 4 + 2, k === 2 ? 74 : pesci[i]!);
      }
    }
    return d;
  });
}

/** Alberi: chi è in mappe vicine ha gli stessi Pokémon. Due mappe su tre non ne hanno. */
export const alberiJohto = (): Byte[] => Array.from({ length: MAPPE }, (_, m) => {
  if (m % 3 !== 1) return new Uint8Array(4);
  const d = new Uint8Array(4 + 18 * 4 + 24);
  scriviU16(d, 0, 1);
  for (let i = 0; i < 12; i++) {
    scriviU16(d, 4 + i * 4, [163, 204, 265][i % 3]! + Math.floor(m / 30));
    d.set([5, 7], 6 + i * 4);
  }
  return d;
});
/** Zona Safari: cinque gruppi; il primo ha due voci in più per ogni ora, con le loro condizioni. */
const EXTRA = [2, 0, 1, 0, 0];
export const safariJohto = (): Byte[] => Array.from({ length: 12 }, (_, area) => {
  const lungo = 8 + EXTRA.reduce((t, e) => t + (30 + e * 3) * 4 + e * 4, 0);
  const d = new Uint8Array(lungo);
  d.set(EXTRA);
  let pos = 8;
  EXTRA.forEach((extra, g) => {
    for (let i = 0; i < 30 + extra * 3; i++, pos += 4) {
      scriviU16(d, pos, g === 0 ? 19 + ((area * 5 + i) % 30) : [129, 60, 118][i % 3]!);
      scriviU16(d, pos + 2, 15 + (i % 3));
    }
    d.fill(7, pos, pos + extra * 4);
    pos += extra * 4;
  });
  return d;
});
export function garaJohto(): Byte {
  const d = new Uint8Array(4 * 10 * 8);
  for (let i = 0; i < 40; i++) {
    scriviU16(d, i * 8, [10, 13, 11, 14, 48, 46, 12, 15, 123, 127][i % 10]!);
    d.set([7 + (i % 10), 18, 100 - i, 60], i * 8 + 2);
  }
  return d;
}

/** Il rivale sta tutto nelle ultime squadre: `[lotta, starter]`. */
function squadreJohto(): { record: Byte[]; squadre: Byte[] } {
  const record: Byte[] = [];
  const squadre: Byte[] = [];
  for (let id = 0; id < ALLENATORI; id++) {
    const starter = STARTER[RIVALI.indexOf(id)] ?? 0;
    const tipo = id === 0 || starter ? 0 : id % 4;
    const numero = id === 0 ? 0 : starter ? 1 : 1 + (id % 4);
    const r = new Uint8Array(20);
    r.set([tipo, 2 + (id % 60), 0, numero]);
    r[12] = 1;
    scriviU32(r, 16, id % 30 === 7 ? 2 : 0);
    const lungo = 8 + (tipo & 2 ? 2 : 0) + (tipo & 1 ? 8 : 0);
    const s = new Uint8Array(Math.max(1, numero) * lungo);
    for (let j = 0; j < numero; j++) {
      const pos = j * lungo;
      s.set([50, id % 5 === 0 ? 0x21 : 0], pos); // qualcuno ha sesso e abilità obbligati
      scriviU16(s, pos + 2, starter ? 5 : 5 + (id % 55));
      scriviU16(s, pos + 4, starter || 1 + ((id * 3 + j) % 251));
      if (tipo & 2) scriviU16(s, pos + 6, 155);
      if (tipo & 1) scriviU16(s, pos + (tipo & 2 ? 8 : 6), 33);
      scriviU16(s, pos + lungo - 2, 100 + j);
    }
    record.push(r);
    squadre.push(s);
  }
  return { record, squadre };
}

const ESITO = 0x800c;
/** Consegna della MT, come nelle palestre di Johto: la medaglia può stare prima o dopo. */
export function palestraJohto(capo: number, mt: number, lotta = true): Byte {
  const s = new Script(0);
  if (lotta) s.comando(0xd5, capo, 0, 0, 0x2d);
  else s.comando(0x2d);
  s.ottetto(0);
  s.comando(0x29, 0x8004, mt, 0x29, 0x8005, 1, 0x7f, 0x8004, 0x8005, ESITO, 0x11, ESITO, 0, 0x1c);
  s.ottetto(1);
  const piena = s.salto();
  s.comando(0x14, 0x7f1, 0x1e, 0x74, 0x2d);
  s.ottetto(1);
  s.comando(0x32, 0x35, 0x61, 2);
  piena(s.qui);
  s.comando(0x14, 0x7d9, 0x35, 0x61, 2);
  return Uint8Array.from(s.byte);
}
/** Confronti dopo "quale starter ha chi gioca?": si salta se è diverso. */
function sceltaRivale(): Byte {
  const s = new Script(0);
  s.comando(0xce, ESITO);
  for (const q of STARTER.slice(0, 2)) {
    s.comando(0x11, ESITO, q, 0x1c);
    s.ottetto(5);
    s.salto()(0);
  }
  s.comando(2);
  return Uint8Array.from(s.byte);
}
/** Script: prima quelli del rivale, poi le palestre dal numero 20, poi la Tana del Drago, dove Sandra dà la stessa MT. */
export const [PRIMA_PALESTRA, TANA, TESTI_PALESTRA] = [20, 30, 100];
export const mtDi = (palestra: number) => 340 + palestra;
function scriptJohto(capi: readonly number[]): Byte[] {
  const file = Array.from({ length: 40 }, () => Uint8Array.from([2, 0]));
  for (let i = 1; i <= 6; i++) file[i] = sceltaRivale();
  capi.forEach((capo, i) => { file[PRIMA_PALESTRA + i] = palestraJohto(capo, mtDi(i)); });
  file[TANA] = palestraJohto(0, mtDi(7), false);
  file[8] = pcFinto(true);
  return file;
}

/** Negozi: trenta elenchi, con la merce che il randomizer si aspetta in quelli che cambia. */
export const BANCHI_JOHTO = [
  [146, 14], [141, 14, 6], [140, 14, 6], [17, 26], [4, 3, 2, 78, 63, 79, 76, 77, 137, 138, 139, 145], [59, 57, 58, 55, 56, 60, 61, 62],
  [46, 47], [328, 329], [34, 35], [146, 14, 6], [143, 14, 6], [17, 26, 25, 27, 28], [146, 6, 13], [2, 77, 25, 24, 23, 28, 27],
  [146, 8, 13, 15], [146, 13, 15], [144, 13, 15], [146, 15], [17, 26], [4, 3, 2, 78], [330, 331], [146, 141, 140], [59, 57], [46, 47],
  [142, 13, 15], [142, 8, 15], [142, 6, 14], [63, 30, 31, 32, 79, 143], [86, 4, 17], [3, 26, 25, 18, 22, 76, 28, 146],
];
const [ELENCO_BANCHI, PRIMO_BANCO] = [0xf8000 + 0x4000, 0xf8100 + 0x4000];
const POKE_BALL = 0xfd000;
/** Tre numeri di fila: nel codice con quello che li segue, nella schermata da soli. */
export const [SCHERMATA, VERSI] = [61, 0x2a40];
const terna = (d: Byte, pos: number) => STARTER.forEach((s, i) => scriviU32(d, pos + i * 4, s));
const COLORE = (n: number) => [0xfffe, 0xff00, 1, n];

const strumenti = (): Byte[] => Array.from({ length: 514 }, (_, id) => {
  const prezzi: Record<number, number> = { 57: 500, 84: 2100, 235: 2100, 252: 2100 };
  const d = new Uint8Array(34);
  const vero = id < 113 ? id : id + 22; // dopo il 112 mancano i numeri senza strumento
  scriviU16(d, 0, prezzi[vero] ?? vero * 10);
  return d;
});

/** Una ROM finta completa. `margine`: byte che avanzano nel codice compresso. `alberi`: per provarne di sbagliati. `pietra`: nome della Pietraidrica. */
export function romJohto(profilo: ProfiloQuarta, {
  margine = 2000, alberi = alberiJohto(), coda = 0x100000, pietra = "", aperti = {} as Record<number, Byte>, altriTesti = {} as Record<number, Byte>,
  altriArchivi = {} as Record<string, readonly Byte[]>,
} = {}): Byte {
  const { record, squadre } = squadreJohto();
  const nomi: Record<keyof ProfiloQuarta["testi"], string[]> = {
    specie: elenco(496, "SPECIE"), strumenti: elenco(536, "Strumento"), mosse: elenco(468, "Mossa"),
    luoghi: elenco(130, "Luogo"), allenatori: elenco(ALLENATORI, "Tizio"), classi: elenco(105, "Classe"), abilita: elenco(124, "Dote"),
  };
  if (pietra) nomi.strumenti[84] = pietra;
  const testi: Byte[] = Array.from({ length: 760 }, () => new Uint8Array(4));
  for (const [quali, numero] of Object.entries(profilo.testi) as [keyof typeof nomi, number][]) {
    testi[numero] = cifraQuarta(nomi[quali], quali === "allenatori");
  }
  for (const [numero, dati] of Object.entries(altriTesti)) testi[Number(numero)] = dati;
  const riga = (frase: string, i: number) => [...codiciDi(frase), ...COLORE([3, 1, 2][i]!), ...codiciDi(`SPECIE ${STARTER[i]}`), ...COLORE(0), 0x1ab];
  testi[profilo.starter.testo] = cifraQuarta(["Ecco", ...["Vuoi ", "Dentro c'è "].flatMap((f) => [0, 1, 2].map((i) => riga(f, i))), "Quale", "Fine"]);
  const capi = profilo.tappe.filter((t) => !t.lega && !t.finale && t.comeTappa === undefined).map((t) => t.boss[0]![0]!);
  capi.forEach((_, i) => {
    // Sandra non nomina mai chi gioca.
    const lotta = i === 7 ? "Sono forte" : [...variabile(0x103, 0), ...codiciDi(" ha la medaglia")];
    testi[TESTI_PALESTRA + i] = cifraQuarta([lotta, "Una mossa"]);
  });
  testi[TESTI_PALESTRA + 8] = cifraQuarta(["La tana", "Una mossa"]);

  const codice = new Uint8Array(0x110000);
  // Istruzioni che si ripetono a gruppi di sei byte, come nel codice vero: così si comprime tutto.
  for (let i = PROTETTA, seme = 1; i < 0x80000; i++) {
    if (i % 6 === 0) seme = (Math.imul(seme, 1103515245) + 12345) >>> 0;
    codice[i] = Math.imul(seme >>> 16 & 63, 37 + (i % 6) * 58) >>> 3;
  }
  for (let m = 0; m < MAPPE; m++) {
    const pos = profilo.mappe.tabella + m * 24;
    codice[pos] = m < ZONE ? m : 0xff;
    scriviU16(codice, pos + 6, m);
    const testo = m === TANA ? 8 : m - PRIMA_PALESTRA;
    scriviU16(codice, pos + 10, testo >= 0 && testo <= 8 && (m === TANA || testo < 8) ? TESTI_PALESTRA + testo : 5);
    codice[pos + 18] = m % 130;
  }
  scriviU32(codice, profilo.negozi.puntatore, 0x02000000 + ELENCO_BANCHI);
  let pos = PRIMO_BANCO;
  BANCHI_JOHTO.forEach((merce, n) => {
    scriviU32(codice, ELENCO_BANCHI + n * 4, 0x02000000 + pos);
    for (const id of [...merce, 0xffff]) {
      scriviU16(codice, pos, id);
      pos += 2;
    }
  });
  terna(codice, POKE_BALL);
  codice.set([0, 3, 3, 0x1a, 0x12, 1, 0x23], POKE_BALL + 12);
  const schermata = new Uint8Array(0x3000);
  terna(schermata, VERSI);

  const contenuti: Record<keyof ProfiloQuarta["archivi"], Byte[]> = {
    testi, statistiche: statistiche(), esperienza: curve(), mosseApprese: mosseApprese(), evoluzioni: evoluzioni(), mosse: mosse(),
    allenatori: record, squadre, selvatici: zoneJohto(),
  };
  const speciali = profilo.speciali as SpecialiJohto;
  const corpo = fintaRom({
    ...Object.fromEntries(Object.entries(profilo.archivi).map(([nome, p]) => [p, fintoNarc(contenuti[nome as keyof typeof contenuti])])),
    [profilo.negozi.strumenti]: fintoNarc(strumenti()), [profilo.mappe.elenco]: new Uint8Array(MAPPE * 16),
    [profilo.script]: fintoNarc(scriptJohto(capi)),
    [speciali.alberi]: fintoNarc(alberi), [speciali.safari]: fintoNarc(safariJohto()), [speciali.gara]: garaJohto(),
    ...Object.fromEntries(Object.entries(altriArchivi).map(([p, f]) => [p, fintoNarc([...f])])),
  }, {
    codice: profilo.codice, coda, capienza: 6,
    overlay: Array.from({ length: 80 }, (_, i) => (i === SCHERMATA ? chiudiBlz(schermata) : aperti[i] ? chiudiBlz(aperti[i]) : new Uint8Array(4))),
  });
  // Come nel gioco, la parte iniziale del codice non è compressa.
  const lungo = PROTETTA + chiudiBlz(codice.subarray(PROTETTA)).length + margine;
  return conCodice(corpo, chiudiBlzEsatto(codice, lungo, PROTETTA)!, 80, new Map([[SCHERMATA, schermata], ...Object.entries(aperti).map(([i, dati]) => [Number(i), dati] as const)]));
}
