// Dove si trovano, nel codice di Diamante, Perla, Platino, HeartGold e SoulSilver, il punto che consuma le MT e quelli che
// proteggono le mosse MN. Posizioni da Universal Pokémon Randomizer FVX (GPL-3.0), romentries/gen4_offsets.ini:
// https://github.com/upr-fvx/universal-pokemon-randomizer-fvx
// Prima di scrivere si controlla comunque che lì ci siano le istruzioni attese.

export interface PuntiQuarta {
  /** Il salto che decide se togliere la MT dalla borsa; null se in quella versione non è noto. */
  mt: number | null;
  /** Chiamate a "è una mossa MN?" nel codice principale. */
  mn: readonly number[];
  /** La stessa chiamata nella scheda del Pokémon durante la lotta: numero dell'overlay e posizione. */
  mnInLotta: readonly [overlay: number, posizione: number];
  /** Overlay della lotta, con le barre dei PS e dell'esperienza. */
  lotta: number;
}
type Riga = readonly [mt: number | null, ...mn: number[]];

const EUROPA_DP: Riga = [0x76fe3, 0x7a73e];
const DP: Record<string, Riga> = {
  E: [0x76f87, 0x7a6e2], I: [0x76fc3, 0x7a71e], D: EUROPA_DP, F: EUROPA_DP, S: EUROPA_DP, J: [null, 0x809f8], K: [0x7744b, 0x7b116],
};
const EUROPA_PT: Riga = [0x8668b, 0x8ce72];
const PT: Record<string, Riga> = {
  E: [0x865eb, 0x8cdd2], I: EUROPA_PT, D: EUROPA_PT, F: EUROPA_PT, S: EUROPA_PT, J: [0x85ea7, 0x8c556], K: [0x86ad7, 0x8d86e],
};
const OVEST_HG: Riga = [0x825a7, 0x890a8, 0x8917a];
const HG: Record<string, Riga> = {
  E: OVEST_HG, I: OVEST_HG, D: OVEST_HG, F: OVEST_HG, S: [0x8259f, 0x890a0, 0x89172], J: [0x81fff, 0x889d0, 0x88aa2],
  K: [0x826ab, 0x8976c, 0x8983e],
};
const GIOCHI: Record<string, { righe: Record<string, Riga>; mnInLotta: readonly [number, number]; lotta: number }> = {
  ADA: { righe: DP, mnInLotta: [9, 0x94e], lotta: 11 },
  APA: { righe: { ...DP, J: [null, 0x809fc] }, mnInLotta: [9, 0x94e], lotta: 11 },
  CPU: { righe: PT, mnInLotta: [13, 0x94e], lotta: 16 },
  IPK: { righe: HG, mnInLotta: [8, 0x93a], lotta: 12 },
  IPG: { righe: { ...HG, S: OVEST_HG, K: [0x826a3, 0x89764, 0x89836] }, mnInLotta: [8, 0x93a], lotta: 12 },
};

export function puntiQuarta(codice: string): PuntiQuarta {
  const { righe, mnInLotta, lotta } = GIOCHI[codice.slice(0, 3)]!;
  const lettera = codice[3]!;
  const [mt, ...mn] = righe[lettera]!;
  return { mt, mn, lotta, mnInLotta: lettera === "J" && righe !== HG && codice.slice(0, 3) !== "CPU" ? [mnInLotta[0], 0x1580] : mnInLotta };
}
/** Overlay in cui il giocatore cammina, nella quinta generazione. */
export const passeggiata = (codice: string) => (codice.startsWith("IRB") || codice.startsWith("IRA") ? 21 : 36);
/** Overlay con gli strumenti registrati e l'avvio degli script, nella quinta generazione. */
export const eventi = (codice: string) => (codice.startsWith("IRB") || codice.startsWith("IRA") ? 10 : 12);
