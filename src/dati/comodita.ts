// Piccole modifiche al codice del gioco, una per comodità. Ogni funzione controlla di trovare le istruzioni originali:
// se qualcosa non torna restituisce null e il gioco resta com'era.
// MN, MT, corsa e barre: i punti da cambiare vengono da Universal Pokémon Randomizer FVX (GPL-3.0),
// https://github.com/upr-fvx/universal-pokemon-randomizer-fvx (crediti loro a Mikelan98, AdAstra, totally_anonymous, drayano60).
// Testi istantanei: scritti da noi leggendo le decompilazioni pokeplatinum, pokediamond, pokeheartgold e pokebw2.
import { scriviU16, u32, type Byte } from "../core/binario.ts";
import { arrivoDi, chiama, combaciaQui, modello, trovaTutti, trovaUno } from "../core/thumb.ts";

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

/** Quante lettere per volta, a fotogramma: una pagina intera compare in un attimo senza appesantire il gioco. */
export const LETTERE_PER_VOLTA = 16;
/** Attese tra una lettera e l'altra per le cinque velocità; un numero negativo dice quante lettere scrivere insieme. */
const ATTESE = [3, 1, -2, -4, 6].map((n) => n & 0xff);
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
  const veloce = -LETTERE_PER_VOLTA & 0xff;
  return [[indicate[0]!, byte(veloce, veloce, veloce, veloce)]];
}

/** Attesa scelta nelle opzioni: 8, 4 o 1 fotogrammi. La funzione occupa 26 byte. */
const VELOCITA = modello("08 B5 BL 00 28 01 D1 08 20 08 BD 01 28 01 D1 04 20 08 BD 01 20 08 BD");
/** Disegna finché c'è un comando da eseguire subito (risposta 2), poi restituisce la risposta. L'ordine dei due dati può cambiare. */
const DISEGNA = ["20 7A 21 1C", "21 1C 20 7A", "60 7A 21 1C", "21 1C 60 7A"].map((dati) => (
  modello(`10 B5 04 1C ${dati} BL 02 28 F9 D0 10 BD 00 00`)));
/** `ldr r0, [r4, #4]` e la chiamata che copia la finestra sullo schermo. */
const COPIA_FINESTRA = modello("60 68 BL");
/**
 * Quarta generazione. Il gioco disegna una lettera, copia la finestra sullo schermo e aspetta il fotogramma dopo. Qui
 * continua a disegnare finché il testo non finisce o non aspetta un tasto, e copia la finestra una volta sola. Le istruzioni
 * in più stanno nel posto lasciato libero dalla funzione della velocità, che ora risponde sempre "la più alta".
 * `velocita`: posizione, nella scheda del testo, del byte che dice anche se la finestra va copiata.
 */
export function testiQuarta(codice: Uint8Array, velocita: 0x25 | 0x29): Ritocco[] | null {
  const opzione = trovaUno(codice, VELOCITA);
  const disegna = DISEGNA.flatMap((m) => trovaTutti(codice, m));
  if (opzione < 0 || disegna.length !== 1) return null;
  const [inizio] = disegna as [number];
  const copia = trovaTutti(codice, modello("BL")).filter((p) => arrivoDi(codice, p) === inizio).flatMap((p) => {
    const vicine = Array.from({ length: 24 }, (_, i) => p + 4 + i * 2).filter((q) => combaciaQui(codice, q, COPIA_FINESTRA));
    return vicine.slice(0, 1).map((q) => arrivoDi(codice, q + 2));
  });
  if (new Set(copia).size !== 1) return null;

  const [dopo, fine] = [opzione + 4, inizio + 16];
  const aggiunta = new Uint8Array(22);
  [
    0x1c21, 0x3100 | velocita, 0x7809, 0x09c9, // r1 = "la finestra si copia?"
    0xd004, 0xb401, 0x6860, // se no si esce; se sì si mette da parte la risposta e si prende la finestra
  ].forEach((parola, i) => scriviU16(aggiunta, i * 2, parola));
  aggiunta.set(chiama(dopo + 14, copia[0]!), 14);
  scriviU16(aggiunta, 18, 0xbc01);
  scriviU16(aggiunta, 20, 0xbd10);
  return [
    [opzione, byte(0x01, 0x20, 0x70, 0x47)], // sempre la velocità più alta
    [dopo, aggiunta],
    [inizio + 12, byte(0xc1, 0x07)], // la risposta è pari: c'è ancora da disegnare
    [fine, chiama(fine, dopo)],
  ];
}
