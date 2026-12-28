// Il gioco non salva la natura dei Pokémon degli allenatori: la ricava ogni volta da valori
// individuali, livello, specie, numero e classe dell'allenatore. Il byte dei valori ha più numeri con
// lo stesso effetto (da 247 a 254 valgono 30): scegliendo quello giusto si sceglie anche la natura.
// Procedimento verificato sul codice ricostruito in https://github.com/fuddlesworth/pokebw2 (GPL-3.0);
// da confermare in gioco.

const MOLTIPLICA = (1566083941n << 32n) + 1812433253n;
const SOMMA = 2531011n;
const TUTTO = (1n << 64n) - 1n;

/** Numeri già calcolati: contano solo la somma dei quattro valori e la classe. */
const FATTI = new Map<number, number>();
/** Numero della natura, da 0 a 24. */
export function natura(byteValori: number, livello: number, specie: number, allenatore: number, classe: number): number {
  const somma = byteValori + livello + specie + allenatore;
  if (classe === 0) return somma % 25;
  const fatto = FATTI.get(somma * 256 + classe);
  if (fatto !== undefined) return fatto;
  let x = BigInt(somma);
  for (let i = 0; i < classe; i++) x = (x * MOLTIPLICA + SOMMA) & TUTTO;
  const numero = Number(((x >> 32n) * 0x10000n) >> 32n) % 25;
  FATTI.set(somma * 256 + classe, numero);
  return numero;
}

export type CalcoloNatura = typeof natura;

/** Classi di allenatore femminili: il sesso entra nel calcolo. Prima Sinnoh, poi Johto. */
const FEMMINILI_SINNOH: ReadonlySet<number> = new Set([
  1, 3, 5, 7, 8, 10, 13, 17, 18, 21, 22, 25, 26, 30, 33, 35, 36, 40, 43, 45, 50, 54, 56, 61, 66, 69, 72, 74, 76, 77, 78, 80,
  84, 85, 87, 88, 89, 90, 92, 94, 96, 98, 99, 101, 104,
]);
const FEMMINILI_JOHTO: ReadonlySet<number> = new Set([
  1, 3, 5, 7, 8, 10, 13, 17, 18, 21, 22, 25, 26, 30, 33, 35, 36, 40, 43, 45, 47, 50, 54, 56, 61, 62, 67, 70, 74, 76, 77, 80,
  82, 84, 85, 87, 88, 90, 92, 94, 96, 99, 101, 103, 105, 106, 107, 114, 126,
]);
/** Il gioco ripete lo stesso conto tante volte quante dice la classe: qui si fa una moltiplicazione e una somma sola. */
const GIRI: (readonly [per: number, piu: number])[] = [[1, 0]];
function giri(quanti: number): readonly [per: number, piu: number] {
  while (GIRI.length <= quanti) {
    const [per, piu] = GIRI.at(-1)!;
    GIRI.push([Math.imul(per, 1103515245), (Math.imul(piu, 1103515245) + 24691) | 0]);
  }
  return GIRI[quanti]!;
}
/** Quarta generazione: altro generatore di numeri, stessa idea. */
const calcolo = (femminili: ReadonlySet<number>): CalcoloNatura => (byteValori, livello, specie, allenatore, classe) => {
  const [per, piu] = giri(classe);
  const caso = classe === 0 ? 0 : (Math.imul(byteValori + livello + specie + allenatore, per) + piu) >>> 16;
  return (caso * 256 + (femminili.has(classe) ? 120 : 136)) % 25;
};
export const naturaQuarta = calcolo(FEMMINILI_SINNOH);
export const naturaJohto = calcolo(FEMMINILI_JOHTO);

/** Attacco, difesa, velocità, attacco speciale, difesa speciale. */
export const effetto = (numero: number): readonly number[] => EFFETTI[numero]!;
const EFFETTI = Array.from({ length: 25 }, (_, numero) => {
  const [su, giu] = [Math.floor(numero / 5), numero % 5];
  return [0, 1, 2, 3, 4].map((i) => (su === giu ? 1 : i === su ? 1.1 : i === giu ? 0.9 : 1));
});

/** Byte dei valori con lo stesso effetto pratico (30 o 31 su 31). */
const PIENI = [255, 254, 253, 252, 251, 250, 249, 248, 247];

/** Il byte che dà la natura migliore, secondo quanto conta ogni statistica. */
export function byteMigliore(
  pesi: readonly number[], livello: number, specie: number, allenatore: number, classe: number, calcolo: CalcoloNatura = natura,
): { byte: number; natura: readonly number[] } {
  let [meglio, alto] = [PIENI[0]!, -Infinity];
  for (const byte of PIENI) {
    const e = effetto(calcolo(byte, livello, specie, allenatore, classe));
    let voto = 0;
    for (let i = 0; i < 5; i++) voto += (e[i]! - 1) * pesi[i]!;
    if (voto > alto) {
      meglio = byte;
      alto = voto;
    }
  }
  return { byte: meglio, natura: effetto(calcolo(meglio, livello, specie, allenatore, classe)) };
}
