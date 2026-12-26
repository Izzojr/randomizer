/** La stessa regola per Pokémon selvatici e allenatori, così restano in equilibrio. */
export function scala(livello: number, percentuale: number): number {
  const scalato = Math.round(livello * (1 + percentuale / 100));
  // Ai livelli 1-4 un +10% sparirebbe con l'arrotondamento: si sale sempre almeno di uno.
  const minimo = percentuale > 0 ? livello + 1 : 1;
  return Math.min(100, Math.max(minimo, scalato));
}

/**
 * La Hardcore ha livelli già più alti, decisi con l'utente; la percentuale scelta si aggiunge.
 * [dopo la percentuale, finale]; in mezzo si procede in linea retta.
 * Con +10% Komor passa da 13 a 20, Velia da 18 a 27, il Campione da 59 a 85.
 */
const CURVA = [[1, 1], [5, 6], [7, 10], [9, 13], [10, 17], [14, 20], [20, 27], [26, 35], [33, 44], [43, 58], [53, 69], [64, 83], [65, 85], [100, 100]] as const;
export function curva(livello: number): number {
  const k = Math.max(1, CURVA.findIndex(([x]) => livello <= x));
  const [[x0, y0], [x1, y1]] = [CURVA[k - 1]!, CURVA[k]!];
  return Math.round(y0 + (y1 - y0) * (livello - x0) / (x1 - x0));
}
/** I selvatici salgono la metà: così allenarsi non richiede ore, ma restano sotto gli allenatori. */
export const curvaSelvatici = (livello: number) => Math.round((livello + curva(livello)) / 2);

/** Livello finale di un allenatore, con le Lotte e la percentuale scelte. */
export const livelloAllenatore = (livello: number, lotte: number, percentuale: number) =>
  lotte === 4 ? curva(scala(livello, percentuale)) : scala(livello, percentuale);
