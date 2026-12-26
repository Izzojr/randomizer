import { scriviU16, scriviU32, u16, u32, type Byte } from "../core/binario.ts";
import type { Narc } from "../core/narc.ts";

const chiaveIniziale = (riga: number) => (0x7c89 + riga * 0x2983) & 0xffff;
const prossima = (chiave: number) => ((chiave << 3) | (chiave >>> 13)) & 0xffff;

/** Primo codice delle righe compresse, per esempio i nomi degli allenatori. */
const COMPRESSA = 0xf100;

/** Caratteri da 9 bit, uno dopo l'altro dal bit più basso di ogni parola; 0x1ff chiude la riga. */
function espandi(codici: readonly number[]): number[] {
  const chiari: number[] = [];
  let resto = 0;
  let bit = 0;
  for (const parola of codici.slice(1)) {
    resto |= parola << bit;
    bit += 16;
    for (; bit >= 9; bit -= 9, resto >>>= 9) {
      const c = resto & 0x1ff;
      if (c === 0x1ff) return chiari;
      if (c < 0x100) chiari.push(c); // oltre ci sono solo simboli speciali del gioco
    }
  }
  return chiari;
}

/** Decodifica un file di testo di quinta generazione (righe cifrate con XOR). */
export function leggiTesto(dati: Uint8Array): string[] {
  if (dati.length < 16) return [];
  const quante = u16(dati, 2);
  const sezione = u32(dati, 12);
  if (sezione + 4 + quante * 8 > dati.length) return [];
  const righe: string[] = [];
  for (let i = 0; i < quante; i++) {
    const inizio = sezione + u32(dati, sezione + 4 + i * 8);
    const lunghezza = u16(dati, sezione + 8 + i * 8);
    if (inizio + lunghezza * 2 > dati.length) return [];
    let chiave = chiaveIniziale(i);
    const codici: number[] = [];
    for (let j = 0; j < lunghezza; j++) {
      codici.push(u16(dati, inizio + j * 2) ^ chiave);
      chiave = prossima(chiave);
    }
    const chiari = codici[0] === COMPRESSA ? espandi(codici) : codici;
    const fine = chiari.indexOf(0xffff);
    righe.push(String.fromCharCode(...(fine < 0 ? chiari : chiari.slice(0, fine))));
  }
  return righe;
}

/** Riscrive solo le righe indicate; le altre restano identiche, byte per byte. */
export function scriviRighe(dati: Byte, nuove: ReadonlyMap<number, string>): Byte {
  const quante = u16(dati, 2);
  const sezione = u32(dati, 12);
  const righe = Array.from({ length: quante }, (_, i) => {
    const testo = nuove.get(i);
    if (testo === undefined) {
      const inizio = sezione + u32(dati, sezione + 4 + i * 8);
      return dati.subarray(inizio, inizio + u16(dati, sezione + 8 + i * 8) * 2);
    }
    const riga = new Uint8Array((testo.length + 1) * 2);
    let chiave = chiaveIniziale(i);
    for (let j = 0; j <= testo.length; j++) {
      scriviU16(riga, j * 2, (j === testo.length ? 0xffff : testo.charCodeAt(j)) ^ chiave);
      chiave = prossima(chiave);
    }
    return riga;
  });
  const tabella = 4 + quante * 8;
  const lunga = righe.reduce((somma, r) => somma + r.length, tabella);
  const uscita = new Uint8Array(sezione + lunga);
  uscita.set(dati.subarray(0, sezione + tabella));
  scriviU32(uscita, 4, lunga);
  scriviU32(uscita, sezione, lunga);
  let pos = tabella;
  righe.forEach((r, i) => {
    scriviU32(uscita, sezione + 4 + i * 8, pos);
    scriviU16(uscita, sezione + 8 + i * 8, r.length / 2);
    uscita.set(r, sezione + pos);
    pos += r.length;
  });
  return uscita;
}

/** Il gioco scrive i simboli di maschio e femmina con due codici suoi. */
const simboli = (nome: string) => nome.replace(/\u246d/g, "♂").replace(/\u246e/g, "♀");

/** Elenco di nomi dal file indicato; null se non sembra quello giusto. */
export function leggiNomi(testi: Narc, numero: number, minimo: number): string[] | null {
  const file = testi.file[numero];
  if (!file) return null;
  const righe = leggiTesto(file);
  return righe.length >= minimo ? righe.map(simboli) : null;
}
