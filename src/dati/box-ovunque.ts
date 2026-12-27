// Il Box sempre a portata di mano nella quarta generazione, usando solo cose che il gioco sa già fare.
// Diamante, Perla e Platino: il tasto Y senza oggetti registrati mostra un avviso; qui fa partire lo script del Cercasfide,
// che si accorge di non essere stato usato davvero e apre il Box. Il Cercasfide continua a funzionare.
// HeartGold e SoulSilver: il Pokémon che segue chi gioca, dopo aver reagito, chiede se aprire il Box.
// Struttura di tabella e script dai progetti pret/pokeplatinum e pret/pokeheartgold.
import { u16, u32 } from "../core/binario.ts";
import type { Narc } from "../core/narc.ts";
import type { Ritocco } from "./comodita.ts";
import { devia, Script } from "./script.ts";
import { codificaQuarta, componiQuarta, righeQuarta, semeQuarta, spazioDi } from "./testo-quarta.ts";

const COMUNI = { fine: 2, confronta: 0x11, salta: 0x16, saltaSe: 0x1c, controllaSegno: 0x20, fermaTutti: 0x60, liberaTutti: 0x61 } as const;
const COMANDI = {
  sinnoh: {
    ...COMUNI, metti: 0x28, contaSquadra: 0x177, apriBox: 0xab, tornaInGioco: 0xa1, dissolvi: 0xbc, attendiDissolvenza: 0xbd,
  },
  johto: {
    ...COMUNI, metti: 0x29, contaSquadra: 0x14c, apriBox: 0x9e, tornaInGioco: 0x96, dissolvi: 0xae, attendiDissolvenza: 0xaf,
  },
} as const;
const [CERCASFIDE, MESSAGGIO, SI_O_NO, CHIUDI_MESSAGGIO, SUONO, GUARDA_CHI_GIOCA, REAGISCE] = [0x20a, 0x2d, 0x3f, 0x35, 0x49, 601, 711];
/** Variabili degli script: strumento usato, esito dell'ultimo comando. */
const [STRUMENTO_USATO, ESITO] = [0x8000, 0x800c];
const [UGUALE, DIVERSO] = [1, 5];
const SI = 0;
/** "Sposta Pokémon": da lì si può anche ritirare e depositare. */
const SPOSTA = 2;
const [AL_NERO, DAL_NERO] = [[6, 1, 0, 0], [6, 1, 1, 0]] as const;
/** Gara Pigliamosche e Parco Amici: lì la squadra non è quella vera. */
const NIENTE_BOX = [0x996, 0x971];

/** Schermo al nero, Box, ritorno. Salta a `poi` se la squadra è vuota, cioè prima di ricevere lo starter. */
function apri(b: Script, regione: keyof typeof COMANDI): (poi: number) => void {
  const C = COMANDI[regione];
  b.comando(C.contaSquadra, ESITO, C.confronta, ESITO, 0, C.saltaSe);
  b.ottetto(UGUALE);
  const vuota = b.salto();
  b.comando(C.dissolvi, ...AL_NERO, C.attendiDissolvenza, C.apriBox);
  b.ottetto(SPOSTA);
  b.comando(C.tornaInGioco, C.dissolvi, ...DAL_NERO, C.attendiDissolvenza);
  return vuota;
}

/** Quali colonne ha ogni riga della tabella "cosa fa lo strumento": dal menu, sul campo, controllo. */
const FORMA = [
  "_X_", "X__", "XX_", "XXX", "XXX", "XX_", "X__", "X__", "X_X", "XX_", "XX_", "XXX", "XXX", "X_X", "X__", "XXX", "XXX", "XXX", "XXX", "_X_",
].join("");
const [RIGHE, RIGA_CERCASFIDE, RIGA_CANNA, RIGA_AVVISO] = [FORMA.length / 3, 15, 16, 19];

/** Il tasto Y senza oggetti registrati fa ciò che fa il Cercasfide; null se la tabella non è quella prevista. */
export function tastoConBox(codice: Uint8Array, inizio: number): Ritocco[] | null {
  const funzione = (n: number) => n % 2 === 1 && n > inizio && n < inizio + codice.length;
  const trovate: number[] = [];
  for (let pos = 0; pos + RIGHE * 12 <= codice.length; pos += 4) {
    // Quasi ovunque la prima parola non è zero: si scarta subito.
    if (u32(codice, pos) !== 0) continue;
    const voce = (riga: number, colonna: number) => u32(codice, pos + riga * 12 + colonna * 4);
    let uguale = true;
    for (let i = 0; uguale && i < FORMA.length; i++) {
      const n = u32(codice, pos + i * 4);
      uguale = FORMA[i] === "X" ? funzione(n) : n === 0;
    }
    if (!uguale || voce(0, 1) !== voce(RIGA_AVVISO, 1)) continue;
    // Le tre canne hanno lo stesso controllo, diverso da quello del Cercasfide.
    const canna = voce(RIGA_CANNA, 2);
    if (voce(RIGA_CANNA + 1, 2) === canna && voce(RIGA_CANNA + 2, 2) === canna && voce(RIGA_CERCASFIDE, 2) !== canna) trovate.push(pos);
  }
  if (trovate.length !== 1) return null;
  const dove = trovate[0]! + RIGA_CERCASFIDE * 12 + 4;
  return [[trovate[0]! + 4, codice.slice(dove, dove + 4)]];
}

const seguono = (d: Uint8Array, pos: number, parole: readonly number[]) => (
  pos >= 0 && pos + parole.length * 2 <= d.length && parole.every((p, i) => u16(d, pos + i * 2) === p));
/** File e posizione dell'unico punto con quei comandi. */
function unico(script: Narc, parole: readonly number[]): [numero: number, pos: number] | null {
  const trovati: [number, number][] = [];
  script.file.forEach((d, numero) => {
    for (let pos = d.indexOf(parole[0]! & 255); pos >= 0; pos = d.indexOf(parole[0]! & 255, pos + 1)) if (seguono(d, pos, parole)) trovati.push([numero, pos]);
  });
  return trovati.length === 1 ? trovati[0]! : null;
}
/** Vero se il PC del Centro Pokémon apre il Box con gli stessi comandi e lo stesso modo. */
const siSposta = (script: Narc, regione: keyof typeof COMANDI) => {
  const C = COMANDI[regione];
  return script.file.some((d) => {
    for (let pos = d.indexOf(C.apriBox); pos >= 0; pos = d.indexOf(C.apriBox, pos + 1)) {
      if (u16(d, pos) === C.apriBox && d[pos + 2] === SPOSTA && seguono(d, pos + 3, [C.tornaInGioco, C.salta])) return true;
    }
    return false;
  });
};

/** Lo script del Cercasfide apre il Box quando nessuno strumento è stato usato. Falso se non è quello previsto. */
export function cercasfideConBox(script: Narc): boolean {
  const C = COMANDI.sinnoh;
  const dove = unico(script, [C.metti, ESITO, 0, CERCASFIDE, ESITO]);
  if (!dove || !siSposta(script, "sinnoh")) return false;
  const [numero, pos] = dove;
  const vecchio = script.file[numero]!;
  const b = new Script(vecchio.length);
  b.comando(C.confronta, STRUMENTO_USATO, 0, C.saltaSe);
  b.ottetto(DIVERSO);
  const usato = b.salto();
  b.comando(C.fermaTutti);
  const vuota = apri(b, "sinnoh");
  vuota(b.qui);
  b.comando(C.liberaTutti, C.fine);
  usato(b.qui);
  b.comando(C.metti, ESITO, 0, C.salta);
  b.salto()(pos + 6);
  script.file[numero] = devia(vecchio, pos, C.salta, b);
  return true;
}

/** In coreano si evitano le sillabe da 가 a 갗, come nei regali. */
const DOMANDA: Record<string, string> = {
  italiano: "Vuoi aprire il Box?", inglese: "Open your PC Boxes?", francese: "Ouvrir les Boîtes?", tedesco: "Die Boxen öffnen?",
  spagnolo: "¿Quieres abrir las Cajas?", giapponese: "ボックスを ひらきますか？", coreano: "박스를 열까요?",
};
/** Il gruppo di script del Pokémon che segue chi gioca, nella tabella del codice principale: numero, file, testi. */
const PRIMO_DEL_COMPAGNO = 9700;

/** Il Pokémon che segue chi gioca chiede se aprire il Box. Falso, senza toccare niente, se qualcosa non è come previsto. */
export function compagnoConBox(codice: Uint8Array, script: Narc, testi: Narc, lingua: string): boolean {
  const C = COMANDI.johto;
  const domanda = DOMANDA[lingua];
  const dove = unico(script, [C.fermaTutti, GUARDA_CHI_GIOCA, REAGISCE, C.salta]);
  if (!domanda || !dove || !siSposta(script, "johto")) return false;
  const [numero, inizio] = dove;
  const vecchio = script.file[numero]!;
  if (u16(vecchio, inizio - 4) !== SUONO) return false;
  const voci: number[] = [];
  for (let pos = 0; pos + 6 <= codice.length; pos += 2) {
    if (u16(codice, pos) === PRIMO_DEL_COMPAGNO && u16(codice, pos + 2) === numero) voci.push(u16(codice, pos + 4));
  }
  const righe = voci.length === 1 ? righeQuarta(testi.file[voci[0]!] ?? new Uint8Array()) : null;
  if (!righe || righe.length > 254) return false;

  const pos = inizio + 6;
  const poi = pos + 6 + (u32(vecchio, pos + 2) | 0);
  const b = new Script(vecchio.length);
  const uscite = NIENTE_BOX.map((segno) => {
    b.comando(C.controllaSegno, segno, C.saltaSe);
    b.ottetto(UGUALE);
    return b.salto();
  });
  b.comando(MESSAGGIO);
  b.ottetto(righe.length);
  b.comando(SI_O_NO, ESITO, CHIUDI_MESSAGGIO, C.confronta, ESITO, SI, C.saltaSe);
  b.ottetto(DIVERSO);
  uscite.push(b.salto(), apri(b, "johto"));
  b.comando(C.salta);
  uscite.push(b.salto());
  for (const u of uscite) u(poi);
  script.file[numero] = devia(vecchio, pos, C.salta, b);
  testi.file[voci[0]!] = componiQuarta([...righe, codificaQuarta(domanda, [], spazioDi(righe))], semeQuarta(testi.file[voci[0]!]!));
  return true;
}
