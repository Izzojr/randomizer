/** La stessa regola per Pokémon selvatici e allenatori, così restano in equilibrio. */
export function scala(livello: number, percentuale: number): number {
  const scalato = Math.round(livello * (1 + percentuale / 100));
  // Ai livelli 1-4 un +10% sparirebbe con l'arrotondamento: si sale sempre almeno di uno.
  const minimo = percentuale > 0 ? livello + 1 : 1;
  return Math.min(100, Math.max(minimo, scalato));
}
