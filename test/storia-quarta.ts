// Script, codice e testi inventati per provare starter e regali di Diamante, Perla e Platino.
import { scriviU16, scriviU32, u16, u32, type Byte } from "../src/core/binario.ts";
import { Script } from "../src/dati/script.ts";

const parole = (...n: number[]): Byte => {
  const d = new Uint8Array(n.length * 2);
  n.forEach((x, i) => scriviU16(d, i * 2, x));
  return d;
};
/** Variabile di un testo: tipo e posto. Il secondo argomento c'è solo in alcune versioni del gioco. */
export const variabile = (tipo: number, posto: number) => [0xfffe, tipo, 2, posto, 0];

/** Chiamata a funzione da `pos` ad `arrivo`. */
const chiamata = (pos: number, arrivo: number) => {
  const d = arrivo - pos - 4;
  return [0xf000 | (d >> 12) & 0x7ff, 0xf800 | (d >> 1) & 0x7ff];
};
export const DISEGNI_IN = 0x40;
export const FUNZIONE_DISEGNO = 0x10;
/** Schermata della scelta: tre disegni, poi i tre numeri. `seguente`: istruzione dopo i disegni. */
export function overlayScelta(seguente = 0x2681): Byte {
  const d = new Uint8Array(0x100);
  const istruzioni = [0x81, 0x82, 0x83].flatMap((n, i) => [
    0x2200 | n, 0x0092, 0x18a8, 0x1c29, 0x3a00 | n, ...chiamata(DISEGNI_IN + i * 14 + 10, FUNZIONE_DISEGNO),
  ]);
  d.set(parole(...istruzioni, seguente), DISEGNI_IN);
  [387, 390, 393].forEach((s, i) => scriviU32(d, 0xa0 + i * 4, s));
  return d;
}
/** Le due funzioni che dicono quale starter hanno rivale e altro protagonista. */
/** `platino`: "aggiungi 3" e "aggiungi 6" scritti nell'altro modo, come fa Platino. */
export function funzioniNomi(platino = false): Byte {
  const d = new Uint8Array(80);
  const [tre, sei] = platino ? [0x1cd2, 0x1d92] : [0x3203, 0x3206];
  [[tre, 0xd100, sei], [sei, 0xd000, tre]].forEach(([a, salto, b], i) => {
    d.set(parole(0xb508, 0x4907, ...chiamata(4, 0x20), 0x4a06, 0x4290, 0xd101, a!, 0xe003, 0x1cd1, 0x4288, salto!, b!, 0x1c10, 0xbd08, 0), i * 40);
    scriviU32(d, i * 40 + 32, 0x4030);
    scriviU32(d, i * 40 + 36, 387);
  });
  return d;
}

const ESITO = 0x800d;
/** Confronti dopo "quale starter ha chi gioca?": `quali` sono i numeri degli starter, nell'ordine dello script. */
function sceltaRivale(quali: readonly number[]): Byte {
  const s = new Script(0);
  s.comando(0xde, ESITO);
  for (const q of quali) {
    s.comando(0x11, ESITO, q, 0x1c);
    s.ottetto(1);
    s.salto()(0);
  }
  s.comando(2);
  return Uint8Array.from(s.byte);
}
/** Il professore confronta il primo Pokémon con tutti e tre. */
function professore(): Byte {
  const s = new Script(0);
  s.comando(0x29, 0x8008, ESITO);
  for (const q of [387, 390, 393]) {
    s.comando(0x11, 0x8008, q, 0x1c);
    s.ottetto(1);
    s.salto()(0);
  }
  s.comando(2);
  return Uint8Array.from(s.byte);
}

export const RIGA_MEDAGLIA = 1;
const BANDIERA = 0x74;
/** Palestra: lotta, medaglia e consegna della MT. `doppia`: come Gardenia nel Platino, con due copie della consegna. */
export function palestra(capo: number, medaglia: number, doppia = false): Byte {
  const s = new Script(0);
  s.comando(0xe5, capo, 0, 0x2c);
  s.ottetto(0);
  s.comando(0xcd);
  s.ottetto(0);
  s.comando(0x2c);
  s.ottetto(RIGA_MEDAGLIA);
  s.comando(0x4e, 0x489, 0x4f, 0x15c, medaglia, 0x16);
  const consegna = s.salto();
  const mt = (coda: number[]) => {
    s.comando(0x28, 0x8004, 400 + medaglia, 0x28, 0x8005, 1, 0x7d, 0x8004, 0x8005, ESITO, 0x11, ESITO, 0, 0x1c);
    s.ottetto(1);
    const piena = s.salto();
    s.comando(0x14, 0x7fc, 0x1e, BANDIERA, 0x2c);
    s.ottetto(2);
    s.comando(0x31, 0x34, 0x61, ...coda, 2);
    piena(s.qui);
    s.comando(0x14, 0x7e1, 0x34, 0x61, ...coda, 2);
  };
  consegna(s.qui);
  mt(doppia ? [0x2ca] : []);
  if (doppia) mt([]);
  return Uint8Array.from(s.byte);
}

/** Il PC del Centro Pokémon, ridotto a "Deposita": schermo al nero, Box, ritorno nel gioco. */
export function pcFinto(johto = false): Byte {
  const [chiudi, dissolvi, attendi, box, torna] = johto ? [0x35, 0xae, 0xaf, 0x9e, 0x96] : [0x34, 0xbc, 0xbd, 0xab, 0xa1];
  const s = new Script(0);
  s.comando(chiudi!, dissolvi!, 6, 1, 0, 0, attendi!, box!);
  s.ottetto(0);
  s.comando(torna!, 0x16);
  const fine = s.salto();
  fine(s.qui);
  s.comando(dissolvi!, 6, 1, 1, 0, attendi!, 2);
  return Uint8Array.from(s.byte);
}

/** Script finti: i primi scelgono la squadra del rivale, poi c'è il professore, poi le palestre dal numero 20. */
export const PRIMA_PALESTRA = 20;
export function scriptQuarta(capi: readonly number[]): Byte[] {
  const vuoto = () => parole(2);
  const file = Array.from({ length: 40 }, vuoto);
  for (let i = 1; i <= 5; i++) file[i] = sceltaRivale(i % 2 ? [387, 390] : [390, 387]);
  file[6] = professore();
  file[8] = pcFinto();
  // Un numero uguale a uno starter, ma che non c'entra: deve restare.
  file[7] = parole(0x11, ESITO, 390, 0x1c, 2);
  capi.forEach((capo, i) => { file[PRIMA_PALESTRA + i] = palestra(capo, i, i === 1); });
  return file;
}

export interface Partita {
  squadra: number[]; borsaPiena: boolean; mt: number[]; bandiera: boolean; registro: string[];
  /** Quanti Pokémon lascia chi gioca quando si apre il Box. */
  deposita?: number;
  /** Risposta alle domande, segni della partita e strumento usato, per il Box sempre a portata di mano. */
  risponde?: "si" | "no"; segni?: number[]; strumento?: number;
}
/** Comandi che in HeartGold e SoulSilver hanno un altro numero, con quello di Sinnoh. */
const DA_JOHTO: Record<number, number> = {
  0x29: 0x28, 0x2d: 0x2c, 0x32: 0x31, 0x35: 0x34, 0x7f: 0x7d, 0x89: 0x96, 0xbe: 0xcd, 0xca: 0xda, 0x14c: 0x177,
  0x9e: 0xab, 0x96: 0xa1, 0xae: 0xbc, 0xaf: 0xbd, 0x3f: 0x3e,
};
/** Esegue uno script dalla posizione indicata fino alla fine, come farebbe il gioco. Accetta anche quelli veri. */
export function esegui(script: Uint8Array, inizio: number, stato: Partita, johto = false): Partita {
  const memoria = new Map<number, number>([[0x8000, stato.strumento ?? 0]]);
  const vale = (n: number) => (n >= 0x4000 ? memoria.get(n) ?? 0 : n);
  let [pos, uguali, buio] = [inizio, false, false];
  const parola = () => { pos += 2; return u16(script, pos - 2); };
  const ottetto = () => script[pos++]!;
  const arrivo = () => { pos += 4; return pos + (u32(script, pos - 4) | 0); };
  for (let passi = 0; passi < 200; passi++) {
    const letto = parola();
    const comando = johto ? DA_JOHTO[letto] ?? letto : letto;
    if (comando === 2) {
      if (buio) throw new Error("lo schermo resta nero");
      return stato;
    }
    if (buio && ![0xab, 0xa1, 0xbc, 0xbd].includes(comando)) throw new Error(`comando ${comando.toString(16)} con lo schermo nero`);
    if (comando === 0x11) uguali = vale(parola()) === parola();
    else if (comando === 0x14) {
      const comune = parola();
      const consegna = comune === (johto ? 0x7f1 : 0x7fc);
      if (consegna) stato.mt.push(memoria.get(0x8004)!);
      stato.registro.push(consegna ? "mt" : "borsa piena");
    } else if (comando === 0x16) pos = arrivo();
    else if (comando === 0x1c) {
      const se = ottetto();
      if (se !== 1 && se !== 5) throw new Error("condizione inattesa");
      const dove = arrivo();
      if (uguali === (se === 1)) pos = dove;
    } else if (comando === 0x1e) { parola(); stato.bandiera = true; }
    else if (comando === 0x28) { const dove = parola(); memoria.set(dove, parola()); }
    else if (comando === 0x20) uguali = (stato.segni ?? []).includes(parola());
    else if (comando === 0x3e) memoria.set(parola(), stato.risponde === "si" ? 0 : 1);
    else if (comando === 0x20a) { parola(); stato.registro.push("cercasfide"); }
    else if (comando === 0x49) parola();
    else if (comando === 0x2c) stato.registro.push(`riga ${ottetto()}`);
    else if (comando === 0x4e) stato.registro.push(`musica ${parola().toString(16)}`);
    else if (comando === 0x7d) { pos += 4; memoria.set(parola(), stato.borsaPiena ? 0 : 1); }
    else if (comando === 0x96) {
      const [specie, livello, ...altro] = Array.from({ length: johto ? 6 : 4 }, parola) as [number, number, ...number[]];
      const esito = altro.pop()!; // prima ci sono lo strumento e, a Johto, forma e abilità
      if (altro.some((n) => n !== 0)) throw new Error("strumento inatteso");
      if (stato.squadra.length < 6) stato.squadra.push(specie * 1000 + livello);
      memoria.set(esito, 1);
    } else if (comando === 0xcd) { if (ottetto() !== 0) throw new Error("posto del nome"); }
    else if (comando === 0xda) { if (ottetto() !== 1) throw new Error("posto della specie"); stato.registro.push(`specie ${parola()}`); pos += 3; }
    else if (comando === 0xd1 || comando === 0xd3) pos += 3;
    else if (comando === 0x177) memoria.set(parola(), stato.squadra.length);
    else if (comando === 0xbc) {
      const [modo, velocita, verso, colore] = [parola(), parola(), parola(), parola()];
      if (modo !== 6 || velocita !== 1 || colore !== 0) throw new Error("dissolvenza inattesa");
      buio = verso === 0;
    } else if (comando === 0xab) {
      const modo = ottetto();
      if (!buio || (modo !== 0 && modo !== 2)) throw new Error("il Box si apre a schermo nero");
      stato.squadra.splice(0, stato.deposita ?? 0);
      stato.registro.push("box");
    } else if (comando === 0x34) stato.registro.push("chiude");
    else if (comando === 0x61) stato.registro.push("libera");
    else if (![0x31, 0x4f, 0x2ca, 0xa1, 0xbd, 0x60, 601, 711].includes(comando)) throw new Error(`comando ${comando.toString(16)} in ${pos - 2}`);
  }
  throw new Error("lo script non finisce");
}
