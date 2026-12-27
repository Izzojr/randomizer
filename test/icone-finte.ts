// Un archivio di icone con la forma di quelli veri ma con disegni inventati: ogni punto ha un colore calcolato.
import { scriviU16, scriviU32, type Byte } from "../src/core/binario.ts";
import { PESO_ICONA } from "../src/dati/icone.ts";

function grafico(sigla: string, nomeBlocco: string, testa: number, dati: Uint8Array): Byte {
  const tutto = new Uint8Array(16 + 8 + testa + dati.length);
  const scrivi = (testo: string, pos: number) => tutto.set([...testo].map((c) => c.charCodeAt(0)), pos);
  scrivi(sigla, 0);
  scriviU16(tutto, 12, 16);
  scriviU16(tutto, 14, 1);
  scrivi(nomeBlocco, 16);
  scriviU32(tutto, 20, tutto.length - 16);
  tutto.set(dati, 24 + testa);
  return tutto;
}
/** Tavolozza n: tutti i colori con rosso n+1, verde pari al numero del colore. */
export function iconeFinte(generazione: 4 | 5, disegno = (specie: number, x: number, y: number) => (specie + x + y) % 16): Byte[] {
  const colori = new Uint8Array(3 * 16 * 2);
  for (let i = 0; i < 48; i++) scriviU16(colori, i * 2, ((i >> 4) + 1) * 10 | (i & 15) * 2 << 5 | 31 << 10);
  const [primo, passo, quante] = generazione === 5 ? [8, 2, 650] : [7, 1, 494];
  const file: Byte[] = Array.from({ length: primo + quante * passo }, () => new Uint8Array(4));
  file[0] = grafico("RLCN", "TTLP", 16, colori);
  for (let s = 0; s < quante; s++) {
    const punti = new Uint8Array(PESO_ICONA * 2);
    for (let y = 0; y < 32; y++) {
      for (let x = 0; x < 32; x++) {
        const i = ((y >> 3) * 4 + (x >> 3)) * 64 + (y & 7) * 8 + (x & 7);
        punti[i >> 1]! |= disegno(s, x, y) << (i & 1) * 4;
      }
    }
    file[primo + s * passo] = grafico("RGCN", "RAHC", 24, punti);
  }
  return file;
}
