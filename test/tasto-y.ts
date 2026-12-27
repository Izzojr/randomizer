// Il pezzo di gioco che risponde al tasto Y, ricostruito a mano con la stessa forma: niente codice originale.
import { scriviU16, scriviU32, type Byte } from "../src/core/binario.ts";
import { chiama } from "../src/core/thumb.ts";

export const [BASE_EVENTI, BASE_CAMPO] = [0x02155160, 0x02187f00];
export const [DOMANDA, CREA, TABELLA] = [0x1000, 0x400, 0x1800];
/** Funzioni che stanno nel codice principale: gioco in corso, salvataggio, strumenti registrati, quanti sono. */
export const FUNZIONI = [0x020120f4, 0x02012ebc, 0x0200c404, 0x0200c468];
export const [FILE_PC, PRIMO] = [3, 10090];

const parole = (d: Uint8Array, pos: number, ...n: number[]) => n.forEach((x, i) => scriviU16(d, pos + i * 2, x));
const riempito = (lunghezza: number) => {
  const d = new Uint8Array(lunghezza);
  for (let i = 0; i < lunghezza; i += 2) scriviU16(d, i, 0x46c0);
  return d;
};

/** `pila`: byte in più che la funzione tiene sulla pila; `chiamate`: da dove si fa la domanda. */
export function tastoY({ pila = 0, chiamate = [0x200, 0x600] } = {}): { eventi: Byte; campo: Byte } {
  const eventi = riempito(0x2000);
  parole(eventi, DOMANDA, 0xb508);
  const catena = (inizio: number) => FUNZIONI.forEach((f, i) => eventi.set(chiama(inizio + i * 4, f - BASE_EVENTI), inizio + i * 4));
  catena(DOMANDA + 2);
  parole(eventi, DOMANDA + 18, 0x2800, 0xd001, 0x2001, 0xbd08, 0x2000, 0xbd08, 0);

  const apre = DOMANDA + 32;
  parole(eventi, apre, 0xb5f8, pila ? 0xb080 | pila >> 2 : 0x46c0, 0x1c05, 0x1c0e, 0x1c17); // si mettono da parte i tre argomenti
  catena(apre + 10);
  parole(eventi, apre + 26, 0x2801, 0xd102);

  parole(eventi, CREA, 0xb518, 0xbd18);
  const avviso = 0x1400;
  parole(eventi, avviso, 0xb538, 0x4904, 0x1c14, 0x2200, 0x2315); // ldr r1, =2006; r2 = 0; r3 = memoria
  eventi.set(chiama(avviso + 10, CREA), avviso + 10);
  parole(eventi, avviso + 14, 0xbd38);
  scriviU32(eventi, ((BASE_EVENTI + avviso + 6) & ~3) - BASE_EVENTI + 16, 2006);
  [[10100, 10104, 7], [PRIMO, PRIMO + 9, FILE_PC], [10000, 10089, 9]].forEach((riga, i) => parole(eventi, TABELLA + i * 10, ...riga, 57, 300 + i));

  const campo = riempito(0x1000);
  for (const pos of chiamate) {
    campo.set(chiama(pos, BASE_EVENTI + DOMANDA - BASE_CAMPO), pos);
    parole(campo, pos + 4, 0x2800, 0xd010);
  }
  return { eventi, campo };
}

/** Le dissolvenze di Nero e Bianco, che hanno numeri diversi da quelle dei seguiti. */
export const DISSOLVENZE_PRIMI = { alNero: [430, 433], dalNero: [429, 433] };
/** File dello script del PC: una voce, le dissolvenze e il Box aperto in quattro modi. */
export function scriptPc(modi = [0, 1, 2, 3], { alNero = [420, 423], dalNero = [419, 423] } = {}): Byte {
  const d = new Uint8Array(96);
  scriviU32(d, 0, 4); // lo script comincia dopo la voce, la fine dell'elenco e due byte
  parole(d, 4, 0xfd13, 0, 46, ...alNero, ...modi.flatMap((m) => [335, 0x8029, m]), ...dalNero, 47, 2);
  return d;
}
