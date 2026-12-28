// Starter della quarta generazione. Punti da cambiare individuati grazie a Universal Pokémon Randomizer FVX
// (GPL-3.0, https://github.com/upr-fvx/universal-pokemon-randomizer-fvx); qui si cercano dalla forma del codice,
// così valgono per ogni lingua, e se la forma è diversa non si tocca niente.
import { scriviU16, scriviU32, u16, u32, type Byte } from "../core/binario.ts";
import type { Narc } from "../core/narc.ts";
import type { Pezzo } from "../core/patch.ts";
import type { ProfiloQuarta, Regione } from "../giochi/profili.ts";
import type { Terna } from "./starter.ts";
import { codificaQuarta, componiQuarta, letteraBase, righeQuarta, semeQuarta, senzaFine, spazioDi } from "./testo-quarta.ts";

export const STARTER_QUARTA = [387, 390, 393] as const;
export const STARTER_JOHTO = [152, 155, 158] as const;

/** Unica posizione in cui `giusta` è vera; -1 se non c'è o se è dubbia. */
function unica(fine: number, passo: number, giusta: (pos: number) => boolean): number {
  let trovata = -1;
  for (let pos = 0; pos <= fine; pos += passo) {
    if (!giusta(pos)) continue;
    if (trovata >= 0) return -1;
    trovata = pos;
  }
  return trovata;
}

// Schermata della scelta. I tre disegni nascono da 21 istruzioni che ricavano il numero del Pokémon da un
// indirizzo; `null` è una chiamata a funzione, che occupa due posti.
const DISEGNI = [0x81, 0x82, 0x83].flatMap((n) => [0x2200 | n, 0x0092, 0x18a8, 0x1c29, 0x3a00 | n, null, null]);
const CHIAMATE = { prima: [5, 12, 19], dopo: [7, 13, 19] };

/** Arrivo di una chiamata (BL) in `pos`; null se l'istruzione è un'altra. */
function arrivoChiamata(codice: Uint8Array, pos: number): number | null {
  const [a, b] = [u16(codice, pos), u16(codice, pos + 2)];
  if ((a & 0xf800) !== 0xf000 || (b & 0xf800) !== 0xf800) return null;
  return pos + 4 + (((a & 0x7ff) << 21 >> 9) | (b & 0x7ff) << 1);
}
function scriviChiamata(codice: Byte, pos: number, arrivo: number): void {
  const distanza = arrivo - (pos + 4);
  scriviU16(codice, pos, 0xf000 | (distanza >> 12) & 0x7ff);
  scriviU16(codice, pos + 2, 0xf800 | (distanza >> 1) & 0x7ff);
}

/** Codice della schermata con i nuovi Pokémon: disegni, verso e scelta. Null se non è quello previsto. */
export function cambiaScelta(codice: Byte, nuovi: Terna): Byte | null {
  const numeri = unica(codice.length - 12, 4, (pos) => STARTER_QUARTA.every((s, i) => u32(codice, pos + i * 4) === s));
  const disegni = unica(codice.length - 50, 2, (pos) => DISEGNI.every((h, i) => h === null || u16(codice, pos + i * 2) === h));
  if (numeri < 0 || disegni < 0) return null;
  const arrivi = CHIAMATE.prima.map((i) => arrivoChiamata(codice, disegni + i * 2));
  if (arrivi.some((a) => a === null)) return null;
  // Serve un registro che il gioco riscrive subito dopo, prima di leggerlo.
  let libero = 0;
  for (let pos = disegni + 42; !libero && (u16(codice, pos) & 0xf800) === 0x2000; pos += 2) {
    const r = u16(codice, pos) >> 8 & 7;
    if (r === 4 || r === 6 || r === 7) libero = r;
  }
  if (!libero) return null;

  const nuovo = codice.slice();
  nuovi.forEach((s, i) => scriviU32(nuovo, numeri + i * 4, s));
  // Il registro libero punta al secondo disegno; il primo e il terzo stanno 4 byte prima e dopo.
  const istruzioni: (number | null)[] = [0x2082 | libero << 8, 0x0080 | libero * 9, 0x1940 | libero * 9];
  nuovi.forEach((s, i) => {
    const primo = Math.min(s, 255);
    istruzioni.push([0x1f00, 0x1c00, 0x1d00][i]! | libero << 3, 0x1c29, 0x2200 | primo, 0x3200 | s - primo, null, null);
  });
  istruzioni.forEach((h, i) => { if (h !== null) scriviU16(nuovo, disegni + i * 2, h); });
  CHIAMATE.dopo.forEach((i, k) => scriviChiamata(nuovo, disegni + i * 2, arrivi[k]!));
  return nuovo;
}

// Due funzioni dicono quale starter ha il rivale e quale l'altro protagonista, partendo da quello di chi gioca.
// Servono ai nomi nei dialoghi. Ogni funzione: istruzioni dalla quinta in poi, e chi segue ognuno dei tre.
const NOMI = [
  { firma: [0x4290, 0xd101, 0x3203, 0xe003, 0x1cd1, 0x4288, 0xd100, 0x3206, 0x1c10, 0xbd08], giro: [0, 1, 2] },
  { firma: [0x4290, 0xd101, 0x3206, 0xe003, 0x1cd1, 0x4288, 0xd000, 0x3203, 0x1c10, 0xbd08], giro: [0, 2, 1] },
];
/** "Aggiungi n al registro 2" si può scrivere in due modi: Diamante e Perla usano il primo, Platino il secondo. */
const stessa = (h: number, attesa: number) => h === attesa || (attesa >> 8 === 0x32 && h === (0x1c12 | (attesa & 7) << 6));
/** Se è X torna Y, se è Y torna Z, altrimenti X: i tre numeri si leggono in fondo alla funzione. */
const NUOVA_FUNZIONE = [0xa304, 0x8919, 0x895a, 0x4288, 0xd002, 0x4290, 0xd101, 0x885a, 0x1c11, 0x1c08, 0xbd08];

/** Modifiche al codice principale perché i dialoghi nominino gli starter nuovi; null se non è quello previsto. */
export function cambiaNomi(codice: Uint8Array, inizio: number, nuovi: Terna): Pezzo[] | null {
  const pezzi: Pezzo[] = [];
  for (const { firma, giro } of NOMI) {
    const pos = unica(codice.length - 40, 4, (p) => u16(codice, p) === 0xb508 && u16(codice, p + 2) === 0x4907 && u16(codice, p + 8) === 0x4a06 &&
      firma.every((h, i) => stessa(u16(codice, p + 10 + i * 2), h)) && u32(codice, p + 36) === STARTER_QUARTA[0]);
    if (pos < 0) return null;
    const dati = codice.slice(pos + 8, pos + 40);
    NUOVA_FUNZIONE.forEach((h, i) => scriviU16(dati, i * 2, h));
    const [x, y, z] = giro.map((i) => nuovi[i]!);
    scriviU16(dati, 22, z!);
    scriviU16(dati, 28, x!);
    scriviU16(dati, 30, y!);
    pezzi.push({ inizio: inizio + pos + 8, dati });
  }
  return pezzi;
}

// Negli script, dopo "quale starter ha chi gioca?" seguono i confronti che scelgono la squadra del rivale. Il
// professore invece guarda il primo Pokémon della squadra e lo confronta con tutti e tre, uno dopo l'altro.
// A Johto c'è solo il primo caso, e si salta se il Pokémon è diverso invece che se è uguale.
const [CONFRONTA, SALTA_SE, CHIAMA_SE] = [0x11, 0x1c, 0x1d];
const SCRIPT = {
  sinnoh: { leggi: 0xde, condizione: 1, terna: STARTER_QUARTA },
  johto: { leggi: 0xce, condizione: 5, terna: STARTER_JOHTO },
} as const satisfies Record<Regione, unknown>;
const DISTANZA = 40;
/** Byte di un confronto con il suo salto. */
const DIM_CONFRONTO = 13;
/** Sinnoh ne ha una quarantina, Johto sedici: con molti meno, i numeri dei comandi sono altri. */
const CONFRONTI_MINIMI = 10;

/** Quale starter viene confrontato in `pos` con quella casella della memoria; -1 se non è un confronto. */
function confrontato(file: Uint8Array, pos: number, casella: number, { condizione, terna }: (typeof SCRIPT)[Regione]): number {
  return pos + 9 <= file.length && u16(file, pos) === CONFRONTA && u16(file, pos + 2) === casella &&
    (u16(file, pos + 6) === SALTA_SE || u16(file, pos + 6) === CHIAMA_SE) && file[pos + 8] === condizione ? terna.findIndex((s) => s === u16(file, pos + 4)) : -1;
}

/** Aggiorna i confronti in tutti gli script; falso, senza toccare niente, se sono troppo pochi. */
export function cambiaConfronti(script: Narc, nuovi: Terna, regione: Regione = "sinnoh"): boolean {
  const forma = SCRIPT[regione];
  let quanti = 0;
  const cambiati = script.file.map((file) => {
    const punti = new Map<number, number>();
    for (let pos = 0; pos + 4 <= file.length; pos++) {
      const [comando, casella] = [u16(file, pos), u16(file, pos + 2)];
      if (casella < 0x4000 || casella >= 0x9000) continue;
      if (comando === forma.leggi) {
        for (let q = pos + 4; q < pos + DISTANZA; q++) {
          const i = confrontato(file, q, casella, forma);
          if (i >= 0) punti.set(q + 4, i);
        }
      } else if (comando === CONFRONTA && forma.terna.every((_, i) => confrontato(file, pos + i * DIM_CONFRONTO, casella, forma) === i)) {
        forma.terna.forEach((_, i) => punti.set(pos + i * DIM_CONFRONTO + 4, i));
      }
    }
    if (punti.size === 0) return file;
    quanti += punti.size;
    const nuovo = file.slice();
    for (const [pos, i] of punti) scriviU16(nuovo, pos, nuovi[i]!);
    return nuovo;
  });
  if (quanti < CONFRONTI_MINIMI) return false;
  script.file.splice(0, cambiati.length, ...cambiati);
  return true;
}

/** Sostituisce la prima volta che `vecchi` compare, scritto in maiuscolo o in minuscolo; null se non c'è. */
function sostituisci(riga: readonly number[], vecchi: readonly number[], nuovi: readonly number[]): number[] | null {
  if (vecchi.length === 0) return null;
  const [dove, cerco] = [riga.map(letteraBase), vecchi.map(letteraBase)];
  const pos = dove.findIndex((_, i) => cerco.every((c, j) => dove[i + j] === c));
  return pos < 0 ? null : [...riga.slice(0, pos), ...nuovi, ...riga.slice(pos + vecchi.length)];
}

/** Frase nostra, per quando nella riga del gioco non si riconoscono il nome o la categoria. {0}: il Pokémon. */
export const VUOI_QUESTO: Record<string, string> = {
  italiano: "{0}!\nVuoi questo Pokémon?", inglese: "{0}!\nDo you want this Pokémon?", francese: "{0}!\nTu veux ce Pokémon?",
  tedesco: "{0}!\nMöchtest du dieses Pokémon?", spagnolo: "¡{0}!\n¿Quieres este Pokémon?",
  giapponese: "{0}！\nこのポケモンに しますか？", coreano: "{0}!\n이 포켓몬으로 하시겠습니까?",
};

/** Testo della scelta, per esempio "Pokémon Fogliolina TURTWIG", con i nomi nuovi; null se non è quello previsto. */
export function cambiaTestoScelta(
  testi: Narc, { starter, testi: { specie }, lingua }: Pick<ProfiloQuarta, "starter" | "testi" | "lingua">, nuovi: Terna,
): Byte | null {
  const file = testi.file[starter.testo];
  const [righe, nomi, categorie] = [starter.testo, specie, starter.categorie ?? -1].map((n) => testi.file[n] && righeQuarta(testi.file[n]!));
  const nostra = VUOI_QUESTO[lingua];
  if (!file || !righe || righe.length <= STARTER_QUARTA.length || !nomi || !categorie || !nostra) return null;
  const spazio = spazioDi(righe);
  for (const [i, s] of STARTER_QUARTA.entries()) {
    const [nome, nuovo, categoria, nuova] = [nomi[s], nomi[nuovi[i]!], categorie[s], categorie[nuovi[i]!]].map((r) => senzaFine(r ?? []));
    if (nuovo!.length === 0) return null;
    const riga = sostituisci(righe[i + 1]!, nome!, nuovo!);
    righe[i + 1] = riga && sostituisci(riga, categoria!, nuova!) || codificaQuarta(nostra, [nuovo!], spazio);
  }
  return componiQuarta(righe, semeQuarta(file));
}

// Johto: i tre Pokémon mostrati e ricevuti stanno nel codice principale, i loro versi nella schermata della scelta.
/** Byte che seguono i tre numeri, dopo uno di distanza. */
const DOPO_I_TRE = [0x03, 0x03, 0x1a, 0x12, 0x01, 0x23, 0x00, 0x00];
const treDi = (codice: Uint8Array, pos: number) => STARTER_JOHTO.every((s, i) => u32(codice, pos + i * 4) === s);
const tre = (nuovi: Terna): Byte => {
  const dati = new Uint8Array(12);
  nuovi.forEach((s, i) => scriviU32(dati, i * 4, s));
  return dati;
};
/** Codice della schermata con i versi nuovi; null se non è quello previsto. */
export function cambiaVersiJohto(codice: Byte, nuovi: Terna): Byte | null {
  const pos = unica(codice.length - 12, 4, (p) => treDi(codice, p));
  if (pos < 0) return null;
  const nuovo = codice.slice();
  nuovo.set(tre(nuovi), pos);
  return nuovo;
}
/** Modifica al codice principale; null se non è quello previsto. */
export function cambiaPokeBall(codice: Uint8Array, inizio: number, nuovi: Terna): Pezzo | null {
  const pos = unica(codice.length - 21, 1, (p) => codice[p] === STARTER_JOHTO[0] && treDi(codice, p) && DOPO_I_TRE.every((b, i) => codice[p + 13 + i] === b));
  return pos < 0 ? null : { inizio: inizio + pos, dati: tre(nuovi) };
}

/** {0}: il Pokémon. Nel gioco le due frasi nominano anche il tipo, che ora può essere un altro. */
const E_QUI: Record<string, string> = {
  italiano: "In questa Poké Ball\nc'è {0}!", inglese: "{0} is\nin this Poké Ball!", francese: "{0} est\ndans cette Poké Ball!",
  tedesco: "In diesem Pokéball\nist {0}!", spagnolo: "¡{0} está\nen esta Poké Ball!",
  giapponese: "この モンスターボールには\n{0}が いるよ！", coreano: "이 몬스터볼에는\n{0}!",
};
const [VARIABILE, COLORE] = [0xfffe, 0xff00];
/** Il nome è scritto con il colore del suo tipo: si tiene quello della riga, che non dipende dal Pokémon. */
function colorato(riga: readonly number[], nome: readonly number[]): number[] {
  const inizio = riga.findIndex((c, i) => c === VARIABILE && riga[i + 1] === COLORE && riga[i + 2] === 1);
  return inizio < 0 ? [...nome] : [...riga.slice(inizio, inizio + 4), ...nome, VARIABILE, COLORE, 1, 0];
}
/** Testo della scelta: tre domande (righe 1-3) e tre descrizioni (4-6). Null se non è quello previsto. */
export function cambiaTestoJohto(
  testi: Narc, { starter, testi: { specie }, lingua }: Pick<ProfiloQuarta, "starter" | "testi" | "lingua">, nuovi: Terna,
): Byte | null {
  const file = testi.file[starter.testo];
  const [righe, nomi] = [starter.testo, specie].map((n) => testi.file[n] && righeQuarta(testi.file[n]!));
  const frasi = [VUOI_QUESTO[lingua], E_QUI[lingua]];
  if (!file || !righe || righe.length < 7 || !nomi) return null;
  const spazio = spazioDi(righe);
  for (const [k, frase] of frasi.entries()) {
    for (const [i, s] of nuovi.entries()) {
      const nome = senzaFine(nomi[s] ?? []);
      if (nome.length === 0 || !frase) return null;
      const riga = 1 + k * 3 + i;
      righe[riga] = codificaQuarta(frase, [colorato(righe[riga]!, nome)], spazio);
    }
  }
  return componiQuarta(righe, semeQuarta(file));
}
