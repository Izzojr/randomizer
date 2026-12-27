// Legge e cambia gli oggetti che si trovano a terra, in vista o nascosti.
import { scriviU16, u16, u32, type Byte } from "../core/binario.ts";
import type { Narc } from "../core/narc.ts";
import type { DatiOggetti } from "../giochi/luoghi-nascosti.ts";

/** Un oggetto a terra: che cos'è e dove è scritto. `dove`: numero del file di script, oppure null per il codice principale. */
export interface Posto { id: number; dove: number | null; pos: number }
const FINE_ELENCO = 0xfd13;
/** Meno di così vuol dire che non è il file giusto. */
const MINIMO = 50;

export function leggiOggetti(script: Narc, codice: Uint8Array | null, dati: DatiOggetti): Posto[] | null {
  const posti: Posto[] = [];
  for (const { file, salta, comando, variabile, rientro } of dati.terra) {
    const d = script.file[file];
    if (!d) return null;
    let trovati = 0;
    for (let n = 0; n * 4 + 4 <= d.length && u16(d, n * 4) !== FINE_ELENCO; n++) {
      const inizio = n * 4 + 4 + u32(d, n * 4) + rientro;
      if (inizio + 6 > d.length) break;
      if (salta.includes(n) || u16(d, inizio) !== comando || u16(d, inizio + 2) !== variabile) continue;
      posti.push({ id: u16(d, inizio + 4), dove: file, pos: inizio + 4 });
      trovati++;
    }
    if (trovati < MINIMO) return null;
  }
  if (dati.nascosti && codice) {
    const { posizione, quanti } = dati.nascosti;
    if (posizione + quanti * 8 > codice.length) return null;
    const nascosti = Array.from({ length: quanti }, (_, i) => ({ id: u16(codice, posizione + i * 8), dove: null, pos: posizione + i * 8 }));
    // Nella tabella vera ci sono solo strumenti: se compaiono altri numeri è la tabella sbagliata.
    if (nascosti.some(({ id }) => id < 1 || id > ULTIMO_QUARTA)) return null;
    posti.push(...nascosti);
  }
  return posti;
}
const ULTIMO_QUARTA = 536;

/** Scrive gli oggetti negli script; quelli del codice principale si restituiscono a parte. */
export function scriviOggetti(script: Narc, posti: readonly Posto[]): Posto[] {
  const aperti = new Map<number, Byte>();
  for (const { id, dove, pos } of posti) {
    if (dove === null) continue;
    if (!aperti.has(dove)) aperti.set(dove, script.file[dove]!.slice());
    scriviU16(aperti.get(dove)!, pos, id);
  }
  aperti.forEach((dati, file) => { script.file[file] = dati; });
  return posti.filter((p) => p.dove === null);
}
