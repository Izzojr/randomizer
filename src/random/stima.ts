// Stima di una lotta senza giocarla: quanto danno fa ogni Pokémon agli altri e chi resta in piedi.
// Serve a dare ai boss la forza giusta contro i Pokémon che si possono avere in quel momento.
// Solo operazioni semplici (niente potenze), così il risultato è uguale in ogni browser.
import type { DatiMosse } from "../dati/mosse.ts";
import type { Specie } from "../dati/specie.ts";
import { efficacia } from "../dati/tipi.ts";

export interface Membro {
  specie: number;
  livello: number;
  mosse: readonly number[];
  strumento: number;
  abilita: number;
  /** Da 0 a 31. */
  valori: number;
  /** Punti per statistica guadagnati allenandosi; gli allenatori non ne hanno. */
  allenamento: number;
  /** Attacco, difesa, velocità, attacco speciale, difesa speciale: 1,1 se favorito dalla natura, 0,9 se sfavorito. */
  natura?: readonly number[];
}

/** Numeri del gioco. */
export const CLIMA = { sole: 1, pioggia: 2, grandine: 3, sabbia: 4 } as const;
/** Che cosa ha preparato l'avversario sul campo. */
export interface Campo {
  /** 0: nessun clima. */
  clima: number;
  /** Distortozona: i più lenti agiscono per primi. */
  distorta?: boolean;
  /** Riflesso e Schermoluce. */
  schermi?: boolean;
  /** Levitoroccia, Punte e simili: chi entra perde PS. */
  trappole?: boolean;
}
export const LIBERO: Campo = { clima: 0 };

const [TUONO, TIFONE, BORA, SOLARRAGGIO] = [87, 542, 59, 76];
const [TERRA, ROCCIA, ACCIAIO, FUOCO, ACQUA, GHIACCIO] = [4, 5, 8, 9, 10, 14];
/** Quanto rende una mossa con quel clima, precisione compresa. */
export function resaConClima(numero: number, tipo: number, precisione: number, clima: number): number {
  let certa = Math.min(100, precisione || 100);
  if (numero === TUONO || numero === TIFONE) certa = clima === CLIMA.pioggia ? 100 : clima === CLIMA.sole ? 50 : certa;
  if (numero === BORA && clima === CLIMA.grandine) certa = 100;
  let forza = 1;
  if (clima === CLIMA.pioggia) forza = tipo === ACQUA ? 1.5 : tipo === FUOCO ? 0.5 : 1;
  if (clima === CLIMA.sole) forza = tipo === FUOCO ? 1.5 : tipo === ACQUA ? 0.5 : 1;
  // Senza sole serve un turno per caricarlo, e con altri climi si dimezza.
  if (numero === SOLARRAGGIO && clima !== CLIMA.sole) forza = clima === 0 ? 0.5 : 0.25;
  return forza * certa / 100;
}
/** Nuotovelox, Clorofilla e Remasabbia raddoppiano la velocità. */
const VELOCI: Record<number, number> = { 33: CLIMA.pioggia, 34: CLIMA.sole, 146: CLIMA.sabbia };
export const velocitaConClima = (abilita: number, clima: number) => (clima > 0 && VELOCI[abilita] === clima ? 2 : 1);
const SILICOFORZA = 159;
const SOLARPOTERE = 94;
/** Forza in più data dall'abilità con quel clima. */
export const abilitaConClima = (abilita: number, tipo: number, fisico: boolean, clima: number) =>
  abilita === SILICOFORZA && clima === CLIMA.sabbia && (tipo === TERRA || tipo === ROCCIA || tipo === ACCIAIO) ? 1.3
    : abilita === SOLARPOTERE && clima === CLIMA.sole && !fisico ? 1.5 : 1;
/** Magicscudo e Copricapo proteggono sempre; le altre solo dal proprio clima. */
const AL_RIPARO: Record<number, readonly number[]> = {
  [CLIMA.sabbia]: [98, 142, 8, 146, 159], [CLIMA.grandine]: [98, 142, 81, 115],
};
/** Vero se sabbia o grandine gli tolgono PS a ogni turno. */
export function soffreClima(tipi: readonly number[], abilita: number, clima: number): boolean {
  if (clima !== CLIMA.sabbia && clima !== CLIMA.grandine) return false;
  const immuni = clima === CLIMA.sabbia ? [TERRA, ROCCIA, ACCIAIO] : [GHIACCIO];
  return !tipi.some((t) => immuni.includes(t)) && !AL_RIPARO[clima]!.includes(abilita);
}
/** Con la sabbia i tipi Roccia resistono di più agli attacchi speciali. */
export const difesaSpecialeConClima = (tipi: readonly number[], clima: number) => (clima === CLIMA.sabbia && tipi.includes(ROCCIA) ? 1.5 : 1);

interface Colpo { tipo: number; fisico: boolean; forza: number; prima: boolean }
export interface Combattente {
  specie: number;
  livello: number;
  tipi: readonly number[];
  ps: number;
  attacco: number;
  difesa: number;
  velocita: number;
  attaccoSpeciale: number;
  difesaSpeciale: number;
  abilita: number;
  strumento: number;
  colpi: Colpo[];
  /** Turni in cui l'avversario non riesce a rispondere, grazie a sonno, paralisi e simili. */
  vantaggio: number;
  /** Quanto cresce il danno grazie alla mossa che potenzia. */
  crescita: number;
  /** Parte dei PS che recupera durante lo scontro con mosse come Ripresa. */
  ripresa: number;
  /** Parte dei PS persa a ogni turno per il clima. */
  usura: number;
}

const ABILITA = {
  assorbeElettro: 10, assorbeAcqua: 11, fuocardore: 18, prepotenza: 22, magidifesa: 25, levitazione: 26,
  parafulmine: 31, macroforza: 37, grassospesso: 47, tuttafretta: 55, forzapura: 74, elettrorapid: 78,
  pellearsa: 87, adattabilita: 91, tecnico: 101, rompiforma: 104, filtro: 111, acquascolo: 114,
  solidroccia: 116, forzabruta: 125, multisquame: 136, mangiaerba: 157, teravolt: 164, piroturbina: 163,
} as const;
/** Abilità che annullano un tipo di mossa. */
const ANNULLA: Record<number, number> = {
  [ABILITA.assorbeElettro]: 12, [ABILITA.elettrorapid]: 12, [ABILITA.parafulmine]: 12,
  [ABILITA.assorbeAcqua]: 10, [ABILITA.pellearsa]: 10, [ABILITA.acquascolo]: 10,
  [ABILITA.fuocardore]: 9, [ABILITA.levitazione]: 4, [ABILITA.mangiaerba]: 11,
};
const ROMPONO: ReadonlySet<number> = new Set([ABILITA.rompiforma, ABILITA.teravolt, ABILITA.piroturbina]);

export const STRUMENTI = {
  baccarancia: 155, baccaprugna: 157, baccacedro: 158, avanzi: 234, creta: 269, assorbisfera: 270, focalnastro: 275,
  rocciagelata: 282, rocciaporosa: 283, rocciacalda: 284, rocciaumida: 285, evolcondensa: 538,
} as const;
/** Lo strumento che potenzia ogni tipo, nell'ordine dei tipi. */
export const POTENZIA_TIPO: readonly number[] =
  [251, 241, 244, 245, 237, 238, 222, 247, 233, 249, 243, 239, 242, 248, 246, 250, 240];

/** Turni regalati da ogni mossa di disturbo, già ridotti per precisione e durata. */
const DISTURBO: Record<number, number> = {
  147: 1.8, 79: 1.4, 47: 1, 142: 1.4, 95: 1.1, 281: 0.8, 86: 0.6, 78: 0.5, 261: 0.5, 92: 0.5, 73: 0.5, 77: 0.3, 48: 0.3, 109: 0.4,
  113: 0.4, 115: 0.4, 446: 0.3, 191: 0.3, 390: 0.2,
};
/** Mosse che potenziano chi le usa: quanto danno in più fanno fare in media. */
const CRESCITA: Record<number, number> = {
  504: 0.6, 483: 0.45, 349: 0.45, 14: 0.5, 417: 0.5, 347: 0.35, 489: 0.35, 339: 0.3, 468: 0.3, 526: 0.25, 74: 0.25, 336: 0.2,
};

/** Mosse che preparano il campo: chi le usa regala un turno. */
export const PREPARANO: ReadonlySet<number> = new Set([240, 241, 201, 258, 433, 113, 115, 446, 191, 390]);
const TURNO_REGALATO = -0.8;
/** Mosse che curano chi le usa. */
export const RIPRESE: readonly number[] = [105, 303, 135, 208, 355, 456, 235, 236, 234];

const statistica = (base: number, m: Membro) =>
  Math.floor((2 * base + m.valori + Math.floor(m.allenamento / 4)) * m.livello / 100) + 5;

/** Prepara un Pokémon per i calcoli. */
export function combattente(m: Membro, specie: readonly Specie[], dati: DatiMosse, campo = LIBERO): Combattente {
  const s = specie[m.specie]!;
  const [a, d, v, sa, sd] = m.natura ?? [1, 1, 1, 1, 1];
  const forzuto = m.abilita === ABILITA.macroforza || m.abilita === ABILITA.forzapura ? 2 : m.abilita === ABILITA.tuttafretta ? 1.35 : 1;
  const coperto = m.strumento === STRUMENTI.evolcondensa && s.evoluzioni.length > 0 ? 1.5 : 1;
  const colpi = m.mosse.flatMap((numero): Colpo[] => {
    const x = dati.mossa(numero);
    if (x.categoria === 0 || x.potenza <= 0) return [];
    let forza = x.potenza * x.colpi;
    if (m.abilita === ABILITA.tecnico && x.potenza <= 60) forza *= 1.5;
    if (m.abilita === ABILITA.forzabruta) forza *= 1.15;
    if (s.tipi.includes(x.tipo)) forza *= m.abilita === ABILITA.adattabilita ? 2 : 1.5;
    if (m.strumento === STRUMENTI.assorbisfera) forza *= 1.3;
    if (m.strumento === POTENZIA_TIPO[x.tipo]) forza *= 1.2;
    forza *= resaConClima(numero, x.tipo, x.precisione, campo.clima) * abilitaConClima(m.abilita, x.tipo, x.categoria === 1, campo.clima);
    return [{ tipo: x.tipo, fisico: x.categoria === 1, forza, prima: x.priorita > 0 }];
  });
  return {
    specie: m.specie, livello: m.livello, tipi: s.tipi,
    ps: m.specie === 292 ? 1 : Math.floor((2 * s.ps + m.valori + Math.floor(m.allenamento / 4)) * m.livello / 100) + 10 + m.livello,
    attacco: statistica(s.attacco, m) * a! * forzuto, difesa: statistica(s.difesa, m) * d! * coperto,
    // Con la Distortozona l'ordine si rovescia: basta cambiare segno.
    velocita: statistica(s.velocita, m) * v! * velocitaConClima(m.abilita, campo.clima) * (campo.distorta ? -1 : 1),
    attaccoSpeciale: statistica(s.attaccoSpeciale, m) * sa!, 
    difesaSpeciale: statistica(s.difesaSpeciale, m) * sd! * coperto * difesaSpecialeConClima(s.tipi, campo.clima),
    abilita: m.abilita, strumento: m.strumento, colpi,
    vantaggio: campo !== LIBERO && m.mosse.some((x) => PREPARANO.has(x)) ? TURNO_REGALATO
      : Math.max(0, ...m.mosse.map((x) => DISTURBO[x] ?? 0)),
    ripresa: m.mosse.some((x) => RIPRESE.includes(x)) ? 0.4 : 0,
    usura: soffreClima(s.tipi, m.abilita, campo.clima) ? 1 / 16 : 0,
    crescita: Math.max(0, ...m.mosse.map((x) => CRESCITA[x] ?? 0)),
  };
}

/** Miglior colpo di `a` contro `b`: danno medio in PS e se colpisce per primo grazie alla mossa. */
export function colpisci(a: Combattente, b: Combattente): { danno: number; prima: boolean } {
  const rompe = ROMPONO.has(a.abilita);
  let [danno, prima] = [0, false];
  for (const c of a.colpi) {
    let x = efficacia(c.tipo, b.tipi);
    if (x === 0 || (!rompe && ANNULLA[b.abilita] === c.tipo) || (!rompe && b.abilita === ABILITA.magidifesa && x <= 1)) continue;
    if (x > 1 && (b.abilita === ABILITA.filtro || b.abilita === ABILITA.solidroccia)) x *= 0.75;
    if (!rompe && b.abilita === ABILITA.grassospesso && (c.tipo === 9 || c.tipo === 14)) x *= 0.5;
    if (!rompe && b.abilita === ABILITA.multisquame) x *= 0.8;
    const attacco = c.fisico ? a.attacco * (b.abilita === ABILITA.prepotenza ? 0.8 : 1) : a.attaccoSpeciale;
    const y = (((2 * a.livello) / 5 + 2) * c.forza * attacco / (c.fisico ? b.difesa : b.difesaSpeciale) / 50 + 2) * x * 0.925;
    if (y > danno) {
      danno = y;
      prima = c.prima;
    }
  }
  return { danno, prima };
}

/** Danno medio di chi entra sulle trappole, e quanto passa attraverso gli schermi. */
const DANNO_TRAPPOLE = 0.12;
const OLTRE_GLI_SCHERMI = 0.55;
const MASSIMO = 12;
/** Colpi necessari per togliere quei PS (in parti di uno). */
const colpiPer = (ps: number, danno: number) => (danno <= 0 ? MASSIMO : Math.min(MASSIMO, Math.ceil(ps / danno - 0.02)));

export interface Coppia {
  fatto: number;
  subito: number;
  primo: boolean;
  entrata: number;
  /** Quanto conviene questo scontro a chi gioca, da -4 a 4. */
  voto: number;
}
/** Scontro diretto fra un Pokémon di chi gioca e un avversario. */
export function confronto(m: Combattente, s: Combattente, campo = LIBERO): Coppia {
  const [io, lui] = [colpisci(m, s), colpisci(s, m)];
  const fatto = io.danno / s.ps * (campo.schermi ? OLTRE_GLI_SCHERMI : 1) + s.usura;
  const subito = lui.danno * (1 + s.crescita) / m.ps + m.usura;
  const primo = io.prima !== lui.prima ? io.prima : m.velocita > s.velocita;
  return {
    fatto, subito, primo, entrata: campo.trappole ? DANNO_TRAPPOLE : 0,
    voto: Math.max(-4, Math.min(4, colpiPer(1, subito) - colpiPer(1, fatto) + (primo ? 0.5 : -0.5))),
  };
}

/**
 * Risultato medio di una lotta, da -6 a 6: sopra lo zero vince chi gioca e il numero dice quanta
 * squadra gli resta; sotto lo zero dice quanta ne resta all'avversario. `cure`: quante volte l'avversario
 * recupera tutti i PS.
 */
export function esitoLotta(
  coppie: readonly (readonly Coppia[])[], suoi: readonly Combattente[], cure: number,
): number {
  const ps = coppie.map(() => 1);
  let attivo = -1;
  for (let j = 0; j < suoi.length; j++) {
    const nemico = suoi[j]!;
    let resta = 1 + (nemico.strumento === STRUMENTI.baccacedro ? 0.25 : nemico.strumento === STRUMENTI.avanzi ? 0.12 : 0) + nemico.ripresa;
    let disturbo = nemico.vantaggio;
    if (cure > 0 && (j === suoi.length - 1 || suoi.length - j <= cure)) { resta += 0.8; cure--; }
    let subentra = true; // dopo un KO si entra senza subire colpi
    while (resta > 0) {
      let [meglio, voto, vitaDopo, restaDopo] = [-1, -Infinity, 0, 0];
      for (let i = 0; i < coppie.length; i++) {
        if (ps[i]! <= 0) continue;
        const c = coppie[i]![j]!;
        const entrata = i === attivo ? 0 : c.entrata + (subentra ? 0 : c.subito);
        const vita = ps[i]! - entrata;
        if (vita <= 0) continue;
        const servono = colpiPer(resta, c.fatto) + (nemico.strumento === STRUMENTI.focalnastro && resta >= 1 && c.fatto >= 1 ? 1 : 0);
        const reggo = colpiPer(vita, c.subito);
        const presi = Math.max(0, servono - (c.primo ? 1 : 0) + disturbo);
        const vinco = presi < reggo || (presi <= reggo && presi * c.subito < vita);
        const suaVita = vinco ? vita - presi * c.subito : 0;
        const suoResto = vinco ? 0 : resta - Math.max(0, reggo - (c.primo ? 0 : 1) - Math.floor(disturbo)) * c.fatto;
        const v = vinco ? 10 + suaVita - (1 - ps[i]!) * 0.2 : resta - suoResto;
        if (v > voto) {
          meglio = i;
          voto = v;
          vitaDopo = suaVita;
          restaDopo = suoResto;
        }
      }
      if (meglio < 0) return -(suoi.length - j - 1 + Math.min(1, resta));
      const primaDi = resta;
      ps[meglio] = Math.max(0, vitaDopo);
      resta = restaDopo;
      attivo = meglio;
      disturbo = 0;
      subentra = ps[meglio]! <= 0;
      if (ps[meglio]! <= 0 && ps.every((x) => x <= 0) && resta > 0) return -(suoi.length - j - 1 + Math.min(1, resta));
      if (ps[meglio]! > 0 && resta >= primaDi) return -(suoi.length - j); // nessuno riesce a fare danno
    }
  }
  return ps.reduce((t, x) => t + x, 0);
}

/** I sei più utili contro quella squadra, con il migliore contro il primo avversario in testa. */
export function scegliSei(coppie: readonly (readonly Coppia[])[]): number[] {
  const scelti: number[] = [];
  const avversari = coppie[0]?.length ?? 0;
  const coperto = new Array<number>(avversari).fill(-4);
  // Tutti i voti in fila: si rileggono sei volte, e così costa molto meno.
  const voti = new Float64Array(coppie.length * avversari);
  for (let i = 0; i < coppie.length; i++) for (let k = 0; k < avversari; k++) voti[i * avversari + k] = coppie[i]![k]!.voto;
  const preso = new Uint8Array(coppie.length);
  while (scelti.length < Math.min(6, coppie.length)) {
    let meglio = -1;
    let alto = -Infinity;
    for (let i = 0; i < coppie.length; i++) {
      if (preso[i]) continue;
      let totale = 0;
      for (let k = 0; k < avversari; k++) {
        const voto = voti[i * avversari + k]!;
        const prima = coperto[k]!;
        totale = totale + (voto > prima ? voto : prima) + voto * 0.15;
      }
      if (totale > alto) {
        meglio = i;
        alto = totale;
      }
    }
    scelti.push(meglio);
    preso[meglio] = 1;
    for (let k = 0; k < avversari; k++) coperto[k] = Math.max(coperto[k]!, coppie[meglio]![k]!.voto);
  }
  return scelti;
}
