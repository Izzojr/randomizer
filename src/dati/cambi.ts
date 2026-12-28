// Quando un avversario ritira il suo Pokémon: i ritocchi dei codici dalla versione 3 alla 6, che dalla 7 restano come riserva se
// la decisione riscritta (cambi-quinta.ts e cambi-quarta.ts) non riconosce il gioco. Il gioco sa già farlo: se il colpo appena preso rende poco contro un compagno
// che ha una mossa superefficace, può mandare in campo lui. Qui si correggono solo i numeri che decidono quanto spesso.
// In Nero, Bianco e seguiti quel cambio non avviene mai, per un errore: il gioco rinuncia se le sette statistiche sono
// salite in tutto di almeno 4, ma le somma partendo da 6 l'una, e il totale supera sempre 4.
// Forma delle istruzioni ricavata leggendo pokebw2 (GPL-3.0), pokeplatinum e pokediamond (consultati, nessun codice copiato).
import { leggi, u16, u32, type Byte } from "../core/binario.ts";
import { ErroreRom } from "../core/errori.ts";
import type { Rom } from "../core/nds.ts";
import { cambiaOverlay } from "../core/overlay.ts";
import type { Pezzo } from "../core/patch.ts";
import { arrivoDi, combaciaQui, modello, trovaTutti } from "../core/thumb.ts";
import { puntiCambi, ritocchiCambi } from "./cambi-quinta.ts";
import { puntiCambiQuarta, ritocchiCambiQuarta, ritocchiForte } from "./cambi-quarta.ts";
import { applica, type Ritocco } from "./comodita.ts";

/** Una volta su due: così il cambio non è mai scontato. Nel gioco era una su tre. */
export const UNA_SU = 2;
const ERA_UNA_SU = 3;

const [STATISTICHE, NEUTRA, TROPPO_POTENZIATO] = [7, 6, 4];
const CHIAMATA = modello("BL");
const eSalto = (istruzione: number) => istruzione >> 12 === 0xd && (istruzione >> 8 & 15) < 14;
/** `mov rN, #n` */
const mette = (istruzione: number, n: number) => istruzione >> 11 === 4 && (istruzione & 255) === n;

/**
 * Dopo una chiamata: `totale += risposta`, `i++`, `cmp i, #…`, si ripete, `cmp totale, #4`, si esce. I registri possono
 * cambiare da un gioco all'altro. Restituisce la posizione del confronto con 4, oppure -1.
 */
function confrontoDopo(codice: Uint8Array, chiamata: number): number {
  const [a, b, fine, ripeti, confronto, esci] = [4, 6, 8, 10, 12, 14].map((d) => u16(codice, chiamata + d)) as [number, number, number, number, number, number];
  if (fine >> 11 !== 5 || confronto >> 11 !== 5 || (confronto & 255) !== TROPPO_POTENZIATO || !eSalto(ripeti) || !eSalto(esci)) return -1;
  const [i, totale] = [fine >> 8 & 7, confronto >> 8 & 7];
  const somma = (n: number) => n === (0x1800 | totale << 3 | totale) || n === (0x1800 | totale << 6 | totale);
  const avanza = (n: number) => n === (0x3001 | i << 8) || n === (0x1c40 | i << 3 | i);
  const indietro = (ripeti & 0x80) !== 0;
  return i !== totale && indietro && ((somma(a) && avanza(b)) || (avanza(a) && somma(b))) ? chiamata + 12 : -1;
}

/** Per il rapporto di controllo: un conto da 1 a 7 seguito a poca distanza da un confronto con 4. */
export function contiDelleStatistiche(codice: Uint8Array): number[] {
  const trovati: number[] = [];
  for (let p = 0; p + 16 <= codice.length; p += 2) {
    const n = u16(codice, p);
    if (n >> 11 !== 5 || ((n & 255) !== STATISTICHE && (n & 255) !== STATISTICHE + 1)) continue;
    if ([4, 6, 8].some((d) => u16(codice, p + d) >> 11 === 5 && (u16(codice, p + d) & 255) === TROPPO_POTENZIATO)) trovati.push(p);
  }
  return trovati;
}

/** Le posizioni del confronto con 4: se il gioco è quello atteso ce n'è una sola. */
const confronti = (codice: Uint8Array) => trovaTutti(codice.subarray(0, Math.max(0, codice.length - 16)), CHIAMATA)
  .map((p) => confrontoDopo(codice, p)).filter((p) => p >= 0);
/** Quanto dista quel confronto dalla chiamata che legge una statistica. */
const DALLA_CHIAMATA = 12;

/** La decisione riscritta da zero; null se qualche pezzo non è quello atteso. `perche` riceve il primo che non torna. */
export function cambiRagionatiQuinta(codice: Uint8Array, perche?: (motivo: string) => void): Ritocco[] | null {
  const trovati = confronti(codice);
  if (trovati.length !== 1) return perche?.(`statistiche (${trovati.length})`) ?? null;
  const punti = puntiCambi(codice, trovati[0]! - DALLA_CHIAMATA, perche);
  return punti && (ritocchiCambi(punti) ?? perche?.(`spazio (${punti.spazio})`) ?? null);
}

/** Fin dove arriva il resto della funzione, partendo dal confronto. */
const RESTO = 0x198;
/** Quinta generazione: il limite diventa quello giusto e, se il punto è chiaro, il cambio un po' più probabile. */
export function cambiQuinta(codice: Uint8Array): Ritocco[] | null {
  const trovati = confronti(codice);
  if (trovati.length !== 1) return null;
  const [qui] = trovati as [number];
  const ritocchi: Ritocco[] = [[qui, new Uint8Array([STATISTICHE * NEUTRA + TROPPO_POTENZIATO])]];
  const probabilita: number[] = [];
  for (let p = qui + 4; p + 2 <= Math.min(codice.length, qui + RESTO); p += 2) if (mette(u16(codice, p), ERA_UNA_SU)) probabilita.push(p);
  if (probabilita.length === 1) ritocchi.push([probabilita[0]!, new Uint8Array([UNA_SU])]);
  return ritocchi;
}

/** "Chi è immune, una volta su 2" e poi "chi resiste, una volta su 3": due chiamate alla stessa funzione. */
const CHI_E_IMMUNE = modello("02 20 00 90 .. .. .. .. .. .. 08 23 BL 00 28 .. D0");
const CHI_RESISTE = modello("03 20 00 90 .. .. .. .. .. .. 04 23 BL 00 28");
const ALLA_CHIAMATA = 12;
/** Le due chiamate, se sono chiare: quella per chi è immune e quella per chi resiste. */
function coppia(codice: Uint8Array): { immune: number; resiste: number } | null {
  const trovati = trovaTutti(codice, CHI_E_IMMUNE).flatMap((p) => {
    const dopo = p + CHI_E_IMMUNE.length;
    const secondo = [0, 2, 4, 6, 8, 10].map((d) => dopo + d).find((q) => combaciaQui(codice, q, CHI_RESISTE));
    const stessa = secondo !== undefined && arrivoDi(codice, p + ALLA_CHIAMATA) === arrivoDi(codice, secondo + ALLA_CHIAMATA);
    return stessa ? [{ immune: p, resiste: secondo }] : [];
  });
  return trovati.length === 1 ? trovati[0]! : null;
}
export function cambiQuarta(codice: Uint8Array): Ritocco[] | null {
  const trovata = coppia(codice);
  return trovata && [[trovata.resiste, new Uint8Array([UNA_SU])]];
}
/** Come cambiRagionatiQuinta, per la quarta generazione. */
export function cambiRagionatiQuarta(codice: Uint8Array, perche?: (motivo: string) => void): Ritocco[] | null {
  const trovata = coppia(codice);
  if (!trovata) return perche?.("le due chiamate") ?? null;
  const inizio = arrivoDi(codice, trovata.immune + ALLA_CHIAMATA);
  const punti = puntiCambiQuarta(codice, inizio, perche);
  if (!punti) return null;
  const nuovi = ritocchiCambiQuarta(punti);
  if (!nuovi) return perche?.(`spazio (${punti.spazio})`) ?? null;
  return [...nuovi, ...(ritocchiForte(codice, inizio, trovata.immune) ?? [])];
}

/** Il codice della lotta è di gran lunga il più grande: gli overlay più piccoli non si aprono nemmeno. */
const MINIMO = 0x20000;
/** Numeri degli overlay abbastanza grandi da contenere la lotta. */
export async function overlayDellaLotta(rom: Rom): Promise<number[]> {
  const [inizio, lunga] = [u32(rom.intestazione, 0x50), u32(rom.intestazione, 0x54)];
  const tabella = await leggi(rom.blob, inizio, inizio + lunga);
  return Array.from({ length: tabella.length >> 5 }, (_, i) => i * 32)
    .filter((pos) => u32(tabella, pos + 8) >= MINIMO).map((pos) => u32(tabella, pos));
}
/** Cerca quel punto nella quinta generazione e lo corregge; null se non c'è o se non è chiaro. `riscrivi`: la decisione nuova, dalla versione 7. */
export async function correggiCambiQuinta(
  rom: Rom, fatte: { modifiche: ReadonlyMap<number, Byte>; altri: readonly Pezzo[] }, riscrivi = false,
): Promise<{ id: number; dati: Byte; voce: Pezzo; ragionati: boolean } | null> {
  const trovati: { id: number; dati: Byte; voce: Pezzo; ragionati: boolean }[] = [];
  for (const numero of await overlayDellaLotta(rom)) {
    try {
      let ragionati = false;
      const fatto = await cambiaOverlay(rom, numero, (codice) => {
        const nuovi = riscrivi ? cambiRagionatiQuinta(codice) : null;
        ragionati = nuovi !== null;
        const ritocchi = nuovi ?? cambiQuinta(codice);
        return ritocchi && applica(codice, ritocchi);
      }, fatte);
      if (fatto) trovati.push({ ...fatto, ragionati });
    } catch (e) {
      if (!(e instanceof ErroreRom)) throw e;
    }
  }
  return trovati.length === 1 ? trovati[0]! : null;
}
