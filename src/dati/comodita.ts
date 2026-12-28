// Piccole modifiche al codice del gioco, una per comodità. Ogni funzione controlla di trovare le istruzioni originali:
// se qualcosa non torna restituisce null e il gioco resta com'era.
// MN, MT, corsa e barre: i punti da cambiare vengono da Universal Pokémon Randomizer FVX (GPL-3.0),
// https://github.com/upr-fvx/universal-pokemon-randomizer-fvx (crediti loro a Mikelan98, AdAstra, totally_anonymous, drayano60).
// Testi istantanei: scritti da noi leggendo le decompilazioni pokeplatinum, pokediamond, pokeheartgold e pokebw2.
import { scriviU16, u16, u32, type Byte } from "../core/binario.ts";
import { chiama, combaciaQui, modello, trovaTutti, trovaUno } from "../core/thumb.ts";

/** Byte nuovi e posizione nel codice. */
export type Ritocco = readonly [pos: number, dati: Uint8Array];
export function applica(codice: Uint8Array, ritocchi: readonly Ritocco[]): Byte {
  const nuovo = codice.slice() as Byte;
  for (const [pos, dati] of ritocchi) nuovo.set(dati, pos);
  return nuovo;
}
const byte = (...b: number[]) => new Uint8Array(b);

/* ---- MN che si possono dimenticare ---- */

/** Una chiamata a "è una mossa MN?", seguita da `cmp r0, #1`. */
const CHIEDE_SE_MN = modello("BL 01 28");
/** `mov r8, r8` non fa niente; `mov r0, #0` risponde "no". */
const RISPONDI_NO = byte(0xc0, 0x46, 0x00, 0x20);
/** Vale per il codice principale e per la scheda in lotta: in tutti i punti la risposta diventa "no". */
export const mnDimenticabili = (codice: Uint8Array, punti: readonly number[]): Ritocco[] | null => (
  punti.length > 0 && punti.every((p) => combaciaQui(codice, p, CHIEDE_SE_MN)) ? punti.map((p) => [p, RISPONDI_NO] as const) : null);

/** Nella quinta generazione la funzione "è una mossa MN?" è una sola, uguale in tutte le lingue. */
const SE_MN = modello("08 4A 00 23 59 00 51 18 B8 31 09 88 88 42 01 D1 01 20 70 47 59 1C 09 06 0B 0E 06 2B F2 D3 00 20 70 47 C0 46");
/** `mov r0, #0`, poi si torna indietro. */
const SEMPRE_NO = byte(0x00, 0x20, 0x70, 0x47);
export function mnDimenticabiliQuinta(codice: Uint8Array): Ritocco[] | null {
  const pos = trovaUno(codice, SE_MN);
  return pos < 0 ? null : [[pos, SEMPRE_NO]];
}

/* ---- MT che non si consumano ---- */

/** Dopo "è una MN?" il gioco salta la riga che toglie la macchina dalla borsa: `bne` diventa `b`, cioè la salta sempre. */
const NON_E_MN = modello("00 28 .. D1");
export function mtInfinite(codice: Uint8Array, salto: number | null): Ritocco[] | null {
  if (salto === null || !combaciaQui(codice, salto - 3, NON_E_MN) || codice[salto - 1]! >= 0x80) return null;
  return [[salto, byte(0xe0)]];
}

/* ---- Corsa fin dall'inizio ---- */

/** "Se ha le Scarpe da Corsa": il numero del movimento, la chiamata, il confronto con 1 e il salto. */
const HA_LE_SCARPE = { sinnoh: modello("28 1C 0C 24"), johto: modello("30 1C 0C 24") };
const CONFRONTO = modello("01 28 .. D1");
export function corsaQuarta(codice: Uint8Array, regione: keyof typeof HA_LE_SCARPE): Ritocco[] | null {
  const punti = trovaTutti(codice, HA_LE_SCARPE[regione]).filter((p) => combaciaQui(codice, p + 12, CONFRONTO));
  return punti.length === 1 ? [[punti[0]! + 14, byte(0, 0)]] : null;
}
/** Una funzione che risponde 1 o 0: senza il salto risponde sempre 1. */
const SCARPE_QUINTA = modello("01 D0 01 20 08 BD 00 20 08 BD 63");
export function corsaQuinta(codice: Uint8Array): Ritocco[] | null {
  const pos = trovaUno(codice, SCARPE_QUINTA);
  return pos < 0 ? null : [[pos, byte(0, 0)]];
}

/* ---- Barre dei PS e dell'esperienza più veloci ---- */

const BARRE = [
  // La barra dei PS avanza di 2 per volta invece di 1.
  { prima: modello("0C D1 06 20 00 90"), era: modello("01"), diventa: byte(0x02) },
  // Per quella dell'esperienza il passo si calcola da un numero che qui viene raddoppiato.
  { prima: modello("01 1C 00 D1 01 21 2E 6C"), era: modello("30 1C"), diventa: byte(0xb0, 0x19) },
  // Quando la barra ha più pixel che punti, il passo si calcola a parte: anche questo raddoppia.
  { prima: modello("70 BD 90 42 1D DA"), era: modello("00 02"), diventa: byte(0x40) },
];
export function barreVeloci(codice: Uint8Array): Ritocco[] | null {
  const ritocchi = BARRE.flatMap(({ prima, era, diventa }): Ritocco[] => {
    const pos = trovaUno(codice, prima) + prima.length;
    return pos >= prima.length && combaciaQui(codice, pos, era) ? [[pos, diventa]] : [];
  });
  return ritocchi.length === BARRE.length ? ritocchi : null;
}

/* ---- Testi istantanei ---- */
// Solo per chi sceglie "Veloce" nelle opzioni del gioco: le altre velocità restano com'erano.

/** Quante lettere per volta, a fotogramma: una pagina intera compare in un attimo senza appesantire il gioco. */
export const LETTERE_PER_VOLTA = 16;
/** Attese tra una lettera e l'altra; un numero negativo dice quante lettere scrivere insieme. Nelle opzioni si scelgono le prime tre. */
const ATTESE = [3, 1, -2, -4, 6].map((n) => n & 0xff);
/** "Veloce", e la casella dopo: quella che il gioco usa quando, scelta "Veloce", un dialogo accelera da solo. */
const [VELOCE, CASELLE] = [2, 2];
/**
 * Quinta generazione: cambia la tabella delle velocità. Per essere sicuri che sia lei, qualche istruzione deve puntarci.
 * `base` è l'indirizzo in memoria del primo byte del codice.
 */
export function testiQuinta(codice: Uint8Array, base: number): Ritocco[] | null {
  const trovati: number[] = [];
  for (let i = 0; i + ATTESE.length <= codice.length; i++) {
    if (codice[i] === ATTESE[0] && ATTESE.every((b, k) => codice[i + k] === b)) trovati.push(i);
  }
  const indicate = trovati.filter((pos) => {
    for (let i = 0; i + 4 <= codice.length; i += 4) if (u32(codice, i) === base + pos) return true;
    return false;
  });
  if (indicate.length !== 1) return null;
  return [[indicate[0]! + VELOCE, new Uint8Array(CASELLE).fill(-LETTERE_PER_VOLTA)]];
}

/** Attesa scelta nelle opzioni: 8, 4 o 1 fotogrammi. */
const VELOCITA = modello("08 B5 BL 00 28 01 D1 08 20 08 BD 01 28 01 D1 04 20 08 BD 01 20 08 BD");
/** Subito prima sta la funzione che salva la scelta. Occupano 20 e 28 byte, con il riempitivo in fondo. */
const [SPAZIO_SALVA, SPAZIO_VELOCITA] = [20, 28];
const RIEMPITIVI = [0x46c0, 0];
/** Chi salva la scelta legge le opzioni, le cambia e le riscrive: due byte per volta, senza salti né chiamate. */
function salvaScelta(codice: Uint8Array, pos: number): boolean {
  if (pos < 0) return false;
  const parole = Array.from({ length: SPAZIO_SALVA / 2 }, (_, i) => u16(codice, pos + i * 2));
  const [legge, scrive, torna] = [parole[0]!, parole.at(-2)!, parole.at(-1)!];
  return (legge & 0xfff8) === 0x8800 && scrive === 0x8001 && torna === 0x4770 && parole.slice(1, -2).every((p) => p < 0x4400 && p !== 0);
}
/** Disegna finché c'è un comando da eseguire subito (risposta 2), poi restituisce la risposta. L'ordine dei due dati può cambiare. */
const DISEGNA = ["20 7A 21 1C", "21 1C 20 7A", "60 7A 21 1C", "21 1C 60 7A"].map((dati) => (
  modello(`10 B5 04 1C ${dati} BL 02 28 F9 D0 10 BD 00 00`)));

/** Le stesse due funzioni, più corte. La seconda dà 8, 4 e 1: otto diviso due tante volte quante 0, 1 e 3. */
const SALVA_CORTA = [0x8802, 0x0912, 0x0112, 0x430a, 0x8002, 0x4770];
const VELOCITA_CORTA = [0x7801, 0x0789, 0x0f89, 0x0848, 0x1809, 0x2008, 0x40c8, 0x4770];
const istruzioni = (...parole: number[]) => {
  const dati = new Uint8Array(parole.length * 2);
  parole.forEach((p, i) => scriviU16(dati, i * 2, p));
  return dati;
};
/**
 * Quarta generazione. Il gioco disegna una lettera, copia la finestra sullo schermo e aspetta. Con "Veloce" qui continua a
 * disegnare finché la prossima è una lettera: si ferma prima di un comando, di un'attesa o della fine, così il gioco copia la
 * finestra come sempre. Una risposta "comando eseguito" chi disegna la ignora, e riprende al fotogramma dopo.
 * La domanda "si continua?" sta nel posto che avanza dalle due funzioni delle opzioni, riscritte più corte.
 * `velocita`: posizione, nella scheda del testo, del byte con l'attesa; il bit più alto serve ad altro.
 */
export function testiQuarta(codice: Uint8Array, velocita: 0x25 | 0x29): Ritocco[] | null {
  const opzione = trovaUno(codice, VELOCITA);
  const disegna = DISEGNA.flatMap((m) => trovaTutti(codice, m));
  const salva = opzione - SPAZIO_SALVA;
  if (opzione < 0 || opzione % 4 !== 0 || opzione + SPAZIO_VELOCITA > codice.length || disegna.length !== 1 || !salvaScelta(codice, salva)
    || !RIEMPITIVI.includes(u16(codice, opzione + SPAZIO_VELOCITA - 2))) return null;
  const domanda = salva + SALVA_CORTA.length * 2;
  const seguito = opzione + VELOCITA_CORTA.length * 2;
  const chiede = disegna[0]! + 12;
  return [
    [salva, istruzioni(
      ...SALVA_CORTA,
      // r1 = l'attesa di questo testo, senza il bit più alto.
      0x8800 | (velocita - 1) << 5 | 0x21, 0x0449, 0x0e49, 0xe000 | (seguito - (domanda + 6) - 4) >> 1,
    )],
    [opzione, istruzioni(
      ...VELOCITA_CORTA,
      // r2 = la prossima lettera, zero se è davvero una lettera; poi le tre cose insieme, risposta compresa: si continua solo se fa zero.
      0x6822, 0x8812, 0x0b52, 0x4311, 0x4301, 0x4770,
    )],
    [chiede, chiama(chiede, domanda)],
    [chiede + 4, istruzioni(0xd0f8, 0xbd10)], // se sì si torna a disegnare, altrimenti si esce con la risposta
  ];
}
