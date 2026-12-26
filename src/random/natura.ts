// Il gioco non salva la natura dei Pokémon degli allenatori: la ricava ogni volta da valori
// individuali, livello, specie, numero e classe dell'allenatore. Il byte dei valori ha più numeri con
// lo stesso effetto (da 247 a 254 valgono 30): scegliendo quello giusto si sceglie anche la natura.
// Procedimento verificato sul codice ricostruito in https://github.com/fuddlesworth/pokebw2 (GPL-3.0);
// da confermare in gioco.

const MOLTIPLICA = (1566083941n << 32n) + 1812433253n;
const SOMMA = 2531011n;
const TUTTO = (1n << 64n) - 1n;

/** Numero della natura, da 0 a 24. */
export function natura(byteValori: number, livello: number, specie: number, allenatore: number, classe: number): number {
  let x = BigInt(byteValori + livello + specie + allenatore);
  if (classe === 0) return Number(x) % 25;
  for (let i = 0; i < classe; i++) x = (x * MOLTIPLICA + SOMMA) & TUTTO;
  return Number(((x >> 32n) * 0x10000n) >> 32n) % 25;
}

/** Attacco, difesa, velocità, attacco speciale, difesa speciale. */
export function effetto(numero: number): number[] {
  const [su, giu] = [Math.floor(numero / 5), numero % 5];
  return [0, 1, 2, 3, 4].map((i) => (su === giu ? 1 : i === su ? 1.1 : i === giu ? 0.9 : 1));
}

/** Byte dei valori con lo stesso effetto pratico (30 o 31 su 31). */
const PIENI = [255, 254, 253, 252, 251, 250, 249, 248, 247];

/** Il byte che dà la natura migliore, secondo quanto conta ogni statistica. */
export function byteMigliore(
  pesi: readonly number[], livello: number, specie: number, allenatore: number, classe: number,
): { byte: number; natura: number[] } {
  let [meglio, alto] = [{ byte: 255, natura: effetto(natura(255, livello, specie, allenatore, classe)) }, -Infinity];
  for (const byte of PIENI) {
    const e = effetto(natura(byte, livello, specie, allenatore, classe));
    const voto = e.reduce((t, x, i) => t + (x - 1) * pesi[i]!, 0);
    if (voto > alto) [meglio, alto] = [{ byte, natura: e }, voto];
  }
  return meglio;
}
