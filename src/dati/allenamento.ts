// Avversari allenati (Hardcore, dalla versione 7 dei codici; nei giochi veri entrano dalla 8, e in Nero, Bianco e seguiti dalla 9: vedi `Riconosci`). Nel gioco originale solo i Pokémon di chi gioca guadagnano
// punti allenamento, cioè qualche punto in più in ogni statistica: quelli degli allenatori ne hanno sempre zero.
// Qui ne ricevono anche loro, in base al livello e a quanto è bravo l'allenatore (gli stessi valori da 0 a 31 di sempre).
// Il gioco prepara le squadre con quattro giri quasi uguali, uno per ogni modo di scriverle. Il terzo ("strumenti, ma mosse
// di serie") nella Hardcore non serve a nessuno, perché tutti hanno mosse scelte: lì sta la funzione nuova, e il quarto
// giro la chiama. Si tocca il gioco solo se tutte le chiamate, nell'ordine, sono quelle attese.
// Che cosa fa ogni funzione: pokebw2 (GPL-3.0), aletheia (MIT), pokeplatinum, pokeheartgold e pokediamond, consultati; nessun codice copiato.
import { u16, type Byte } from "../core/binario.ts";
import { Montatore } from "../core/montatore.ts";
import { chiamateTra, type Chiamata } from "../core/thumb.ts";
import { traccia, type ChiamataLetta } from "../core/tracciatore.ts";
import type { Ritocco } from "./comodita.ts";

/** Il formato delle squadre che non deve comparire: strumenti sì, mosse scelte no. */
export const FORMATO_LIBERO = 2;
/**
 * Punti per statistica: livello × valori / 32, cioè poco meno di un punto per livello ai boss. Dalla versione 10 crescono il
 * doppio più in fretta e si fermano a 85, quanto può averne chi gioca (il gioco ne conta 510 in tutto, su sei statistiche).
 */
const [DIVISO, DIVISO_DALLA_DIECI, TETTO] = [5, 4, 85];
export const puntiDi = (livello: number, valori: number, versione = Infinity) => (
  versione < 10 ? (livello * valori) >> DIVISO : Math.min(TETTO, (livello * valori) >> DIVISO_DALLA_DIECI)
);

/** Numeri con cui i giochi chiamano i dati di un Pokémon: gli stessi in tutti, tranne il livello. */
const DATO = { specie: 5, amicizia: 9, primiPunti: 13, statistiche: 6, valoriPs: 70, livello: { 4: 161, 5: 158 } } as const;

/**
 * Come finisce ogni giro: C crea il Pokémon, M gli dà una mossa, P scrive un dato (lo strumento, la forma), B mette la
 * decorazione della Ball, F regola l'amicizia, S completa forma, abilità e natura, A lo aggiunge alla squadra.
 */
const FINALI = { 4: ["BPFA", "BPA", "A"], 5: ["SA"] } as const;
/** I quattro giri: niente, solo mosse, solo strumenti, tutto. */
const GIRI = ["C", "CM", "CP", "CPM"] as const;
type Giro = (typeof GIRI)[number];
/** Tutti gli ordini in cui possono stare nel codice; quello dei giochi è il primo. */
const ORDINI = GIRI.flatMap((a) => GIRI.filter((b) => b !== a).flatMap((b) => GIRI.filter((c) => c !== a && c !== b)
  .map((c): readonly Giro[] => [a, b, c, GIRI.find((d) => ![a, b, c].includes(d))!])));
/** Quante chiamate, al massimo, tra la fine di un giro e la creazione del Pokémon nel giro dopo. */
const TRA_UN_GIRO_E_L_ALTRO = 14;

export interface PuntiAllenamento {
  generazione: 4 | 5;
  /** La chiamata del quarto giro da deviare, e lo spazio del terzo giro. */
  gancio: Chiamata; spazio: readonly [da: number, a: number];
  leggi: Chiamata; scrivi: Chiamata;
  /** Quarta generazione: ricalcola le statistiche. Nella quinta lo fa già la funzione deviata. */
  ricalcola: Chiamata | null;
}

function quattroGiri(chiamate: readonly Chiamata[], da: number, finale: string, ordine: readonly Giro[]) {
  const note = new Map<string, number>();
  const giri = new Map<Giro, Chiamata[]>();
  let i = da;
  for (const giro of ordine) {
    if (giri.size > 0) {
      const crea = note.get("C")!, limite = Math.min(chiamate.length, i + TRA_UN_GIRO_E_L_ALTRO);
      while (i < limite && chiamate[i]!.arrivo !== crea) i++;
    }
    const lettere = giro + finale;
    if (i + lettere.length > chiamate.length) return null;
    for (const [k, lettera] of [...lettere].entries()) {
      const { arrivo } = chiamate[i + k]!;
      const nota = note.get(lettera);
      if (nota === undefined ? [...note.values()].includes(arrivo) : nota !== arrivo) return null;
      note.set(lettera, arrivo);
    }
    giri.set(giro, chiamate.slice(i, i + lettere.length));
    i += lettere.length;
  }
  return giri;
}
/** Solo i punti da cui la stessa funzione viene chiamata altre tre volte a breve distanza: tutti gli altri non c'entrano. */
function candidati(chiamate: readonly Chiamata[]): number[] {
  const viste = new Map<number, number[]>();
  chiamate.forEach(({ arrivo }, i) => { const x = viste.get(arrivo); if (x) x.push(i); else viste.set(arrivo, [i]); });
  const massimo = 3 * (TRA_UN_GIRO_E_L_ALTRO + 8);
  return [...viste.values()].flatMap((dove) => dove.filter((i, k) => dove[k + 3] !== undefined && dove[k + 3]! - i <= massimo));
}

/** Le due uscite di una funzione: `pop {…, pc}`, oppure `bx r3` se all'inizio ha messo da parte anche i suoi argomenti. */
const [ESCE, ESCE_CON_ARGOMENTI] = [0xbd, 0x4718];
/** Dove finisce la funzione che comincia in `da`: subito dopo la prima uscita. */
function fineDi(codice: Uint8Array, da: number, massimo: number, ancheConArgomenti = true): number {
  for (let p = da; p + 2 <= Math.min(codice.length, da + massimo); p += 2) {
    const x = u16(codice, p);
    if (x >> 8 === ESCE || (ancheConArgomenti && x === ESCE_CON_ARGOMENTI)) return p + 2;
  }
  return -1;
}
/** Dove comincia quella che contiene `pos`: l'ultimo `push {…, lr}` prima. */
function inizioDi(codice: Uint8Array, pos: number, massimo: number): number {
  for (let p = pos; p >= Math.max(0, pos - massimo); p -= 2) if (u16(codice, p) >> 8 === 0xb5) return p;
  return -1;
}
const con = (c: ChiamataLetta, dato: number) => c.valori[1].base === "" && c.valori[1].n === dato;
const leggiFunzione = (codice: Uint8Array, da: number, massimo: number, ancheConArgomenti = true) => {
  const fine = fineDi(codice, da, massimo, ancheConArgomenti);
  return fine < 0 ? [] : traccia(codice, da, fine, ["pokemon"]).chiamate;
};

/** Per il rapporto di controllo: dove portano le chiamate di una funzione e con quale numero. Nessuna istruzione del gioco. */
const elenca = (chiamate: readonly ChiamataLetta[]) => chiamate.map((c) => (
  `${c.arrivo.toString(16)}${c.valori[1].base === "" ? `:${c.valori[1].n}` : ""}`)).join(" ") || "nessuna chiamata";

/**
 * Il tratto più lungo dello spazio che agli altri non serve. In mezzo il gioco può tenere dei numeri letti anche dagli altri giri
 * (succede in Nero, Bianco e seguiti): quelli restano dove sono. Se da fuori ci si salta dentro, dice da dove.
 */
function trattoLibero(codice: Uint8Array, [da, a]: readonly [number, number], inizio: number, fine: number): { tratto: readonly [number, number]; numeri: number } | { salto: number } {
  const dentro = (p: number) => p >= da && p < a;
  const letti = new Set<number>();
  for (let p = inizio; p < fine; p += 2) {
    if (dentro(p)) continue;
    const x = u16(codice, p);
    const vicino = ((p + 4) & ~3) + (x & 255) * 4;
    if (x >> 11 === 9 && dentro(vicino)) letti.add(vicino);
    // Di una tabella si conosce solo l'inizio, non quanto è lunga.
    if (x >> 11 === 20 && dentro(vicino)) return { salto: p };
    if (x >> 12 === 13 && (x >> 8 & 15) < 14 && dentro(p + 4 + ((x & 255) << 24 >> 23))) return { salto: p };
    if (x >> 11 === 28 && dentro(p + 4 + ((x & 0x7ff) << 21 >> 20))) return { salto: p };
  }
  const confini = [...letti].sort((x, y) => x - y);
  const tratti = [da, ...confini.map((p) => p + 4)].map((inizia, i) => [inizia, confini[i] ?? a] as const);
  return { tratto: tratti.reduce((x, y) => (y[1] - y[0] > x[1] - x[0] ? y : x)), numeri: letti.size };
}

export interface Riconosci {
  /** Riceve ogni motivo per cui un punto è stato scartato. */
  perche?: (motivo: string) => void;
  /**
   * Versione del codice della partita; se manca vale la regola più nuova. La 7 nei giochi veri non trovava quasi mai il pezzo, la 8 rinunciava se in mezzo c'erano
   * dei numeri: per loro resta così, perché la stessa partita deve uscire sempre uguale.
   */
  versione?: number;
}

/** Riconosce il pezzo che prepara le squadre; null se non c'è, se qualcosa non torna o se ce n'è più di uno. */
export function puntiAllenamento(codice: Uint8Array, generazione: 4 | 5, { perche = () => {}, versione = Infinity }: Riconosci = {}): PuntiAllenamento | null {
  const comeLaSette = versione < 8;
  const chiamate = chiamateTra(codice, 0, codice.length);
  const inizi = candidati(chiamate);
  // Un finale più corto è anche l'inizio di uno più lungo: dove si è già trovato quello lungo, l'altro aggancerebbe il punto sbagliato.
  const visti = new Set<number>();
  for (const finale of FINALI[generazione]) {
    const nuovi = inizi.filter((i) => !visti.has(i));
    const trovati = nuovi.flatMap((i) => ORDINI.flatMap((ordine) => {
      const giri = quattroGiri(chiamate, i, finale, ordine);
      if (giri) visti.add(i);
      return giri ?? [];
    }));
    if (comeLaSette && trovati.length > 1) break;
    // Nei giochi della quinta generazione anche una funzione di grafica ha, per caso, la stessa forma: si guarda dentro a tutte.
    const buoni = trovati.flatMap((giri) => esamina(codice, generazione, chiamate, giri, perche, versione) ?? []);
    if (buoni.length === 1) return buoni[0]!;
    if (buoni.length > 1 || (comeLaSette && trovati.length === 1)) break;
  }
  if (visti.size === 0) perche("i quattro giri non si trovano");
  return null;
}

/** Un punto con i quattro giri è quello che prepara le squadre solo se anche le funzioni che chiama fanno ciò che devono. */
function esamina(
  codice: Uint8Array, generazione: 4 | 5, chiamate: readonly Chiamata[], giri: Map<Giro, Chiamata[]>, perche: (motivo: string) => void, versione: number,
): PuntiAllenamento | null {
  const no = (motivo: string) => { perche(`${motivo} (giri da ${[...giri.values()][0]![0]!.pos.toString(16)})`); return null; };
  const [terzo, quarto] = [giri.get("CP")!, giri.get("CPM")!];
  const [crea, scrive] = [quarto[0]!, quarto[1]!];
  const fine = (g: readonly Chiamata[]) => g.at(-1)!.pos + 4;
  const tutti = [...giri.values()];
  const precedente = tutti[tutti.indexOf(terzo) - 1];
  // Dalla prima chiamata del terzo giro: da lì in poi si resta dentro il giro fino all'ultima.
  const prima = precedente ? chiamate.find((c) => c.pos >= fine(precedente))! : terzo[0]!;
  const intero = [(prima.pos + 3) & ~3, fine(terzo)] as const;
  const [inizio, uscita] = [inizioDi(codice, tutti[0]![0]!.pos, 0x200), fineDi(codice, fine(tutti[3]!), 0x100)];
  if (inizio < 0 || uscita < 0) return no("inizio o fine della funzione non trovati");
  const libero = trattoLibero(codice, intero, inizio, uscita);
  if ("salto" in libero) return no(`nello spazio del terzo giro si salta da ${libero.salto.toString(16)}`);
  if (versione < 9 && libero.numeri > 0) return no(`nello spazio del terzo giro ci sono ${libero.numeri} numeri che servono ad altri`);
  const spazio = libero.tratto;

  if (generazione === 5) {
    const gancio = quarto.at(-2)!;
    const dentro = leggiFunzione(codice, gancio.arrivo, 0x200);
    const leggi = dentro.find((c) => con(c, DATO.specie));
    const scrivi = dentro.find((c) => con(c, DATO.amicizia));
    if (!leggi || scrivi?.arrivo !== scrive.arrivo || leggi.arrivo === scrivi.arrivo) return no(`lettura e scrittura dei dati non riconosciute: ${elenca(dentro)}`);
    return { generazione, gancio, spazio, leggi, scrivi, ricalcola: null };
  }
  // Chi crea il Pokémon finisce ricalcolando le statistiche: riscrive il livello, poi legge valori e punti di ognuna.
  const creazione = leggiFunzione(codice, crea.arrivo, 0x200, versione >= 8);
  const ricalcola = creazione.at(-1);
  const passi = ricalcola ? leggiFunzione(codice, ricalcola.arrivo, 0x100) : [];
  if (!ricalcola || !passi.some((c) => c.arrivo === scrive.arrivo && con(c, DATO.livello[4]))) {
    return no(`il ricalcolo delle statistiche non si trova: ${elenca(creazione)}; poi ${elenca(passi)}`);
  }
  const leggi = passi.flatMap((passo) => {
    const letture = traccia(codice, passo.arrivo, passo.arrivo + 0x140, ["pokemon"]).chiamate;
    const x = letture.find((c) => con(c, DATO.valoriPs));
    const tutte = [DATO.livello[4], DATO.primiPunti, DATO.primiPunti + DATO.statistiche - 1, DATO.valoriPs + DATO.statistiche - 1];
    return x && tutte.every((dato) => letture.some((c) => con(c, dato) && c.arrivo === x.arrivo)) ? [x] : [];
  })[0];
  if (!leggi || leggi.arrivo === scrive.arrivo) return no(`la lettura dei dati non si trova: ${elenca(passi)}`);
  return { generazione, gancio: quarto.at(-1)!, spazio, leggi, scrivi: scrive, ricalcola };
}

/** La funzione nuova al posto del terzo giro, e il quarto che la chiama. Null se non ci sta. La `versione` è quella del codice della partita. */
export function ritocchiAllenamento(p: PuntiAllenamento, versione = Infinity): Ritocco[] | null {
  const [pokemon, punti, dato] = [4, 5, 6];
  const m = new Montatore(p.spazio[0]);
  const chiedi = (quale: number) => m.copia(0, pokemon).metti(1, quale).metti(2, 0).chiama(p.leggi);
  // Il Pokémon è sempre il secondo argomento. Gli altri si rimettono a posto prima di chiamare la funzione deviata.
  m.daParte([4, 5, 6]).daParte([0, 1, 2, 3], false).copia(pokemon, 1);
  chiedi(DATO.livello[p.generazione]).copia(punti, 0);
  chiedi(DATO.valoriPs).moltiplica(0, punti).destra(punti, 0, versione < 10 ? DIVISO : DIVISO_DALLA_DIECI);
  if (versione >= 10) m.confronta(punti, TETTO).saltaSe("nonOltre", "entro").metti(punti, TETTO).qui("entro");
  // La quarta generazione vuole l'indirizzo del numero, non il numero.
  if (p.generazione === 4) m.allargaPila(8).sullaPila(punti, 0);
  m.metti(dato, DATO.primiPunti).qui("statistica").copia(0, pokemon).copia(1, dato);
  if (p.generazione === 4) m.indirizzoPila(2, 0); else m.copia(2, punti);
  m.chiama(p.scrivi).aggiungi(dato, 1).confronta(dato, DATO.primiPunti + DATO.statistiche).saltaSe("diverso", "statistica");
  if (p.generazione === 4) m.restringiPila(8);
  if (p.ricalcola) m.copia(0, pokemon).chiama(p.ricalcola);
  m.riprendi([0, 1, 2, 3], false).chiama(p.gancio).riprendi([4, 5, 6]);
  const dati = m.finisci();
  if (p.spazio[0] + dati.length > p.spazio[1]) return null;
  const devia = new Montatore(p.gancio.pos & ~3);
  if (p.gancio.pos % 4 !== 0) devia.parola(0);
  devia.chiama({ arrivo: p.spazio[0], arm: false });
  return [[p.spazio[0], dati], [p.gancio.pos, devia.finisci().slice(p.gancio.pos % 4, p.gancio.pos % 4 + 4) as Byte]];
}
