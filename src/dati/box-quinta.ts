// Il Box sempre a portata di mano in Nero, Bianco, Nero 2 e Bianco 2: il tasto Y senza strumenti registrati apre il Box.
// Di suo il gioco, se non c'è niente di registrato, ignora il tasto. Qui la domanda "c'è qualcosa di registrato?" non serve
// più, e nel suo posto (32 byte) si scrive il pezzo che, con zero strumenti, fa partire uno script nuovo. Con uno o più
// strumenti registrati tutto resta com'era. Lo script nuovo sta nel file del PC, che il gioco sa caricare ovunque.
// Funzioni e comandi dal progetto pokebw2 (GPL-3.0); per Nero e Bianco confrontati con aletheia (MIT).
import { scriviU16, scriviU32, u16, u32, type Byte } from "../core/binario.ts";
import type { Narc } from "../core/narc.ts";
import { arrivoDi, chiama, combaciaQui, modello, trovaTutti, trovaUno } from "../core/thumb.ts";
import type { Ritocco } from "./comodita.ts";
import { Script } from "./script.ts";

/** Un overlay aperto e l'indirizzo a cui il gioco lo carica. */
export interface CodiceCaricato { dati: Uint8Array; base: number }

/** "C'è almeno uno strumento registrato?": quattro chiamate in fila, poi vero o falso. */
export const CI_SONO = modello("08 B5 BL BL BL BL 00 28 01 D0 01 20 08 BD 00 20 08 BD");
/** Spazio che occupa, compreso l'allineamento. */
const SPAZIO = 32;
const CHIAMATA = modello("BL");
const [E_ZERO, E_UNO] = [modello("00 28 .. D0"), modello("01 28 .. D1")];
/** `mov r0, #1` e un'istruzione che non fa niente: la risposta è sempre "sì". */
const SEMPRE_SI = new Uint8Array([0x01, 0x20, 0xc0, 0x46]);
/** Script con cui il gioco dice "non è il momento di usarlo": la chiamata che lo crea è nello stesso file degli strumenti registrati. */
export const SCRIPT_NON_ORA = 2006;

export interface PuntiBox {
  /** La domanda "ci sono strumenti registrati?". */
  domanda: number;
  /** Chi la fa, nell'altro overlay. */
  chiede: number[];
  /** Dentro la funzione che apre gli strumenti registrati: il punto in cui li conta, e la funzione che li conta. */
  conta: number; contatore: number;
  /** Registri messi da parte all'ingresso, spazio in più sulla pila e registro con il gioco in corso. */
  registri: number; pila: number; gioco: number;
  /** Funzione che fa partire uno script e memoria da usare. */
  crea: number; memoria: number;
}

/** Tutti i punti che servono, oppure null al primo che non è come previsto. */
export function puntiBox(eventi: CodiceCaricato, campo: CodiceCaricato): PuntiBox | null {
  const { dati } = eventi;
  const domanda = trovaUno(dati, CI_SONO);
  if (domanda < 0 || (eventi.base + domanda) % 4 !== 0) return null;
  const catena = [2, 6, 10, 14].map((d) => arrivoDi(dati, domanda + d));

  // Subito dopo c'è la funzione che apre gli strumenti registrati. Comincia contandoli nello stesso modo.
  const apre = domanda + SPAZIO;
  if (dati[apre + 1] !== 0xb5) return null;
  const registri = dati[apre]!;
  let [pos, pila, gioco] = [apre + 2, 0, -1];
  const viste: number[] = [];
  let conta = -1;
  while (conta < 0 && pos < apre + 48) {
    if (combaciaQui(dati, pos, CHIAMATA)) {
      if (arrivoDi(dati, pos) !== catena[viste.length]) return null;
      viste.push(pos);
      if (viste.length === catena.length) conta = pos;
      pos += 4;
      continue;
    }
    const istruzione = u16(dati, pos);
    if (viste.length === 0 && istruzione >> 7 === 0xb080 >> 7) pila += (istruzione & 0x7f) * 4;
    // `mov rN, r0` prima di ogni chiamata: il gioco in corso, primo argomento, viene messo da parte.
    if (viste.length === 0 && istruzione >> 3 === 0x1c00 >> 3) gioco = istruzione & 7;
    pos += 2;
  }
  if (conta < 0 || !combaciaQui(dati, conta + 4, E_UNO) || gioco < 4 || (registri >> gioco & 1) === 0 || pila > 64) return null;

  const crea = chiCreaScript(eventi);
  const arrivo = eventi.base + domanda - campo.base;
  const chiede = trovaTutti(campo.dati, CHIAMATA).filter((p) => arrivoDi(campo.dati, p) === arrivo);
  // Nessun altro deve fare quella domanda: al suo posto non ci sarà più una risposta.
  const altrove = trovaTutti(dati, CHIAMATA).some((p) => arrivoDi(dati, p) === domanda);
  if (!crea || altrove || chiede.length === 0 || !chiede.every((p) => combaciaQui(campo.dati, p + 4, E_ZERO))) return null;
  return { domanda, chiede, conta, contatore: catena[3]!, registri, pila, gioco, ...crea };
}

/** La chiamata con script 2006, nessun personaggio e la memoria della mappa: dice dov'è la funzione che avvia gli script. */
function chiCreaScript({ dati, base }: CodiceCaricato): { crea: number; memoria: number } | null {
  const trovate = new Map<number, number>();
  for (let pos = 0; pos + 2 <= dati.length; pos += 2) {
    if (dati[pos + 1] !== 0x49) continue; // ldr r1, [pc, #n]
    const numero = ((base + pos + 4) & ~3) - base + dati[pos]! * 4;
    if (numero + 4 > dati.length || u32(dati, numero) !== SCRIPT_NON_ORA) continue;
    let [nessuno, memoria] = [false, -1];
    for (let q = pos - 6; q < pos + 10; q += 2) {
      if (q < 0 || q === pos) continue;
      if (combaciaQui(dati, q, CHIAMATA)) {
        if (q > pos && nessuno && memoria >= 0) trovate.set(arrivoDi(dati, q), memoria);
        if (q > pos) break;
        q += 2;
        [nessuno, memoria] = [false, -1];
        continue;
      }
      const istruzione = u16(dati, q);
      if (istruzione === 0x2200) nessuno = true; // mov r2, #0
      if (istruzione >> 8 === 0x23) memoria = istruzione & 255; // mov r3, #n
    }
  }
  if (trovate.size !== 1) return null;
  const [[crea, memoria]] = [...trovate] as [[number, number]];
  // Deve essere una funzione di questo overlay, non un dato letto per sbaglio.
  return crea >= 0 && dati[crea + 1] === 0xb5 ? { crea, memoria } : null;
}

/** Le modifiche ai due overlay; vanno messe tutte e due o nessuna. */
export function tastoYConBox(p: PuntiBox, script: number): { eventi: Ritocco[]; campo: Ritocco[] } {
  const b = new Uint8Array(SPAZIO);
  const qui = (d: number) => p.domanda + d;
  const parole: [number, number][] = [
    [0, 0xb508], // si mette da parte il ritorno
    [6, 0x2800], [8, 0xd000], [10, 0xbd08], // qualcosa di registrato: si torna con il numero, e il gioco continua come prima
    [12, 0xb000 | (8 + p.pila) >> 2], [14, 0x1c00 | p.gioco << 3], // niente: si chiude anche la funzione che ha chiesto
    [16, 0x4902], [18, 0x2200], [20, 0x2300 | p.memoria], [26, 0xbd00 | p.registri], // e si torna con lo script del Box
  ];
  for (const [d, n] of parole) scriviU16(b, d, n);
  b.set(chiama(qui(2), p.contatore), 2);
  b.set(chiama(qui(22), p.crea), 22);
  scriviU32(b, 28, script);
  return {
    eventi: [[p.domanda, b], [p.conta, chiama(p.conta, p.domanda)]],
    campo: p.chiede.map((pos) => [pos, SEMPRE_SI] as const),
  };
}

/* ---- Lo script ---- */

const C = {
  fine: 2, mettiNumero: 8, metti: 9, confronta: 17, salta: 30, saltaSe: 31, fermaTutti: 46, liberaTutti: 47, chiudiEventi: 48,
  contaSquadra: 259, apriBox: 335, dalNero: 419, alNero: 420, attendiDissolvenza: 423,
} as const;
const FINE_ELENCO = 0xfd13;
const APPOGGIO = 0x8010;
const [UGUALE, DALLA_PILA] = [1, 0xff];
/** "Sposta Pokémon": da lì si può anche ritirare e depositare. */
const SPOSTA = 2;
/** Le quattro voci del PC che il menu originale apre dallo stesso script: deposita, ritira, sposta, sposta strumenti. */
const VOCI = [0, 1, 2, 3];

/** Le schermate che diventano nere e tornano, come sono scritte negli script: null sta per "qualsiasi numero". */
const AL_NERO = [[C.alNero, C.attendiDissolvenza], [428, C.attendiDissolvenza], [179, null, 0, 16, null, 180]];
const DAL_NERO = [[C.dalNero, C.attendiDissolvenza], [427, C.attendiDissolvenza], [179, null, 16, 0, null, 180]];

/** Le parole di una di quelle forme, se in quel punto c'è. */
function formaQui(f: Uint8Array, pos: number, forme: readonly (readonly (number | null)[])[]): number[] | null {
  const forma = forme.find((x) => pos + x.length * 2 <= f.length && x.every((n, i) => n === null || u16(f, pos + i * 2) === n));
  return forma ? forma.map((_, i) => u16(f, pos + i * 2)) : null;
}

/** Dove un file apre il Box, e con quale voce del PC. */
export function apertureDelBox(f: Uint8Array): { pos: number; voce: number }[] {
  const trovate: { pos: number; voce: number }[] = [];
  for (let pos = 0; pos + 6 <= f.length; pos++) {
    if (u16(f, pos) === C.apriBox && u16(f, pos + 2) >> 12 === 8 && u16(f, pos + 4) < 6) trovate.push({ pos, voce: u16(f, pos + 4) });
  }
  return trovate;
}

/** Il file del PC e le sue dissolvenze: l'ultima prima di aprire il Box e la prima dopo. */
export interface ScriptPc { file: number; alNero: number[]; dalNero: number[] }

/**
 * Il file con lo script del PC: apre il Box in tutti e quattro i modi, tra una dissolvenza e l'altra. Se ce n'è più di
 * uno, vale quello che il gioco sa caricare ovunque, cioè quello che ha una riga nella tabella dei numeri. Null se non è chiaro.
 */
export function scriptDelPc(script: Narc, eventi: CodiceCaricato): ScriptPc | null {
  const adatti = script.file.flatMap((f, file) => {
    const aperture = apertureDelBox(f);
    if (!aperture.some((a) => a.voce === SPOSTA)) return [];
    let [prima, dopo] = [aperture[0]!.pos - 1, aperture.at(-1)!.pos + 6];
    while (prima >= 0 && !formaQui(f, prima, AL_NERO)) prima--;
    while (dopo < f.length && !formaQui(f, dopo, DAL_NERO)) dopo++;
    if (prima < 0 || dopo >= f.length) return [];
    return [{
      file, alNero: formaQui(f, prima, AL_NERO)!, dalNero: formaQui(f, dopo, DAL_NERO)!,
      completo: VOCI.every((v) => aperture.some((a) => a.voce === v)),
    }];
  });
  const completi = adatti.filter((x) => x.completo);
  const ovunque = (elenco: typeof adatti) => elenco.filter((x) => numeriDelFile(eventi, x.file));
  const scelto = [() => completi, () => ovunque(completi), () => ovunque(adatti)].map((quali) => quali()).find((elenco) => elenco.length === 1)?.[0];
  return scelto ? { file: scelto.file, alNero: scelto.alNero, dalNero: scelto.dalNero } : null;
}

interface Riga { primo: number; ultimo: number; file: number; testi: number }
const rigaQui = (dati: Uint8Array, pos: number): Riga => (
  { primo: u16(dati, pos), ultimo: u16(dati, pos + 2), file: u16(dati, pos + 4), testi: u16(dati, pos + 6) });
const rigaValida = (r: Riga) => r.primo >= 2000 && r.ultimo >= r.primo && r.ultimo < 0x4000 && r.ultimo - r.primo < 2000;

/** Numeri che il gioco riserva agli script di quel file: righe da dieci byte con primo, ultimo e file. Null se non è chiaro. */
export function numeriDelFile({ dati }: CodiceCaricato, file: number): { primo: number; ultimo: number } | null {
  const [sicure, probabili]: [Riga[], Riga[]] = [[], []];
  for (let pos = 10; pos + 20 <= dati.length; pos += 2) {
    const r = rigaQui(dati, pos);
    if (r.file !== file || !rigaValida(r)) continue;
    // Le righe vicine hanno la stessa forma e vanno in ordine, dalla più alta alla più bassa.
    const [prima, dopo] = [rigaQui(dati, pos - 10), rigaQui(dati, pos + 10)];
    if (!rigaValida(prima) || !rigaValida(dopo) || prima.primo <= r.ultimo || dopo.ultimo >= r.primo) continue;
    // Di solito usano anche lo stesso archivio di testi, ma non sempre.
    (prima.testi === r.testi && dopo.testi === r.testi ? sicure : probabili).push(r);
  }
  const [trovata, altra] = sicure.length > 0 ? sicure : probabili;
  return trovata && !altra ? { primo: trovata.primo, ultimo: trovata.ultimo } : null;
}

/** Aggiunge in fondo al file lo script che apre il Box. Restituisce il file nuovo e il posto dello script nell'elenco. */
export function conScriptDelBox(file: Uint8Array, { alNero, dalNero }: Pick<ScriptPc, "alNero" | "dalNero">): { file: Byte; posto: number } | null {
  let quanti = 0;
  while (quanti * 4 + 2 <= file.length && u16(file, quanti * 4) !== FINE_ELENCO) quanti++;
  const elenco = quanti * 4;
  if (quanti === 0 || elenco + 2 > file.length) return null;
  for (let i = 0; i < quanti; i++) if (i * 4 + 4 + u32(file, i * 4) >= file.length) return null;

  const b = new Script(file.length + 4);
  // Prima di avere un Pokémon non succede niente.
  b.comando(C.fermaTutti, C.contaSquadra, APPOGGIO, 0, C.metti, APPOGGIO, C.mettiNumero, 0, C.confronta, UGUALE, C.saltaSe);
  b.ottetto(DALLA_PILA);
  const vuota = b.salto();
  b.comando(...alNero, C.apriBox, APPOGGIO, SPOSTA, ...dalNero);
  vuota(b.qui);
  b.comando(C.chiudiEventi, C.liberaTutti, C.fine);

  const nuovo = new Uint8Array(file.length + 4 + b.byte.length);
  // Le voci dell'elenco dicono quanto manca allo script, contando da dopo la voce: con una voce in più sono quattro byte in più.
  for (let i = 0; i < quanti; i++) scriviU32(nuovo, i * 4, u32(file, i * 4) + 4);
  scriviU32(nuovo, elenco, file.length + 4 - (elenco + 4));
  nuovo.set(file.subarray(elenco), elenco + 4);
  nuovo.set(b.byte, file.length + 4);
  return { file: nuovo, posto: quanti };
}
