// Pokémon in regalo dopo una medaglia, per Nero 2 e Bianco 2. Comandi degli script dalla
// decompilazione pokebw2 (GPL-3.0): https://github.com/fuddlesworth/pokebw2
// La sequenza è quella con cui il gioco consegna i Pokémon dei fossili; il messaggio è già nella ROM.
import { u16, type Byte } from "../core/binario.ts";
import type { Narc } from "../core/narc.ts";
import { devia, Script } from "./script.ts";

const C = {
  metti: 9, mettiNumero: 8, confronta: 17, salta: 30, saltaSe: 31, messaggio: 52, chiudiMessaggio: 54,
  parla: 60, parlaChiInteragisce: 61, chiudiFumetto: 62, attendiLettura: 75, nomeGiocatore: 76, nomeSpecie: 87,
  musichetta: 169, attendiMusichetta: 170, medaglia: 214, contaSquadra: 259, inSquadra: 268, fotoVittoria: 286, nelBox: 290,
} as const;
const TESTI_DELLO_SCRIPT = 0x400;
const APPOGGIO = 0x8010;
const UGUALE = 1;
const DALLA_PILA = 0xff;
const MUSICHETTA_POKEMON = 0x518;
const SQUADRA_PIENA = 6;
/** Il messaggio "hai ricevuto la medaglia" segue di poco la consegna. */
const DISTANZA_MASSIMA = 160;

export interface TestoRegalo { file: number; riga: number }
export interface Regalo { specie: number; livello: number }

/** Punto in cui il gioco annuncia la medaglia e forma del fumetto che segue; null se lo script è diverso. */
function annuncio(script: Uint8Array, medaglia: number): { pos: number; fumetto: number[] } | null {
  for (let pos = 0; pos + 8 <= script.length; pos++) {
    if (u16(script, pos) !== C.fotoVittoria || u16(script, pos + 2) !== medaglia ||
      u16(script, pos + 4) !== C.medaglia || u16(script, pos + 6) !== medaglia) continue;
    for (let q = pos + 8; q < pos + DISTANZA_MASSIMA && q + 20 <= script.length; q++) {
      if (u16(script, q) !== C.messaggio || u16(script, q + 6) !== C.chiudiMessaggio) continue;
      const comando = u16(script, q + 8);
      if ((comando !== C.parla && comando !== C.parlaChiInteragisce) || u16(script, q + 10) !== TESTI_DELLO_SCRIPT) continue;
      const argomenti = comando === C.parla ? 3 : 2;
      return { pos: q, fumetto: [comando, ...Array.from({ length: argomenti }, (_, k) => u16(script, q + 14 + k * 2))] };
    }
  }
  return null;
}

/** File dello script in cui si vince quella medaglia (0 la prima); -1 se non si trova. */
export const scriptMedaglia = (script: Narc, medaglia: number) => script.file.findIndex((s) => annuncio(s, medaglia) !== null);

/**
 * Subito dopo l'annuncio della medaglia, chi l'ha consegnata regala un Pokémon. Con la squadra piena finisce
 * nel Box. L'annuncio originale diventa un salto a un blocco in fondo al file, che lo ripete e poi torna indietro.
 */
export function aggiungiRegalo(script: Byte, medaglia: number, { specie, livello }: Regalo, testo: TestoRegalo): Byte | null {
  const punto = annuncio(script, medaglia);
  if (!punto) return null;
  const { pos, fumetto: [parla, ...posto] } = punto;
  const b = new Script(script.length);
  b.comando(C.messaggio, u16(script, pos + 2), u16(script, pos + 4), C.chiudiMessaggio);
  b.comando(C.contaSquadra, APPOGGIO, 0, C.metti, APPOGGIO, C.mettiNumero, SQUADRA_PIENA, C.confronta, UGUALE, C.saltaSe);
  b.ottetto(DALLA_PILA);
  const seCePosto = b.salto();
  b.comando(C.nelBox, APPOGGIO, specie, 0, livello, C.salta);
  const fatto = b.salto();
  seCePosto(b.qui);
  b.comando(C.inSquadra, APPOGGIO, specie, 0, livello);
  fatto(b.qui);
  b.comando(C.nomeGiocatore);
  b.ottetto(0);
  b.comando(C.nomeSpecie);
  b.ottetto(1);
  b.comando(specie, C.musichetta, MUSICHETTA_POKEMON);
  b.comando(parla!, testo.file, testo.riga, ...posto);
  b.comando(C.attendiMusichetta, C.attendiLettura, C.chiudiFumetto, C.salta);
  b.salto()(pos + 8);
  return devia(script, pos, C.salta, b);
}

/** La riga deve contenere il nome di chi gioca (casella 0) e del Pokémon (casella 1). */
export function rigaDelRegalo(riga: string | undefined): boolean {
  return riga !== undefined && riga.includes("\uf000\u0100\u0001\u0000") && riga.includes("\uf000\u0101\u0001\u0001");
}
