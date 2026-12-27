/** Tipi nell'ordine della quinta generazione. */
export const TIPI = [
  "normale", "lotta", "volante", "veleno", "terra", "roccia", "coleottero", "spettro", "acciaio",
  "fuoco", "acqua", "erba", "elettro", "psico", "ghiaccio", "drago", "buio",
] as const;

/** Per ogni tipo che attacca: [superefficace, poco efficace, nessun effetto]. */
const EFFICACIA: readonly (readonly [number[], number[], number[]])[] = [
  [[], [5, 8], [7]],
  [[0, 5, 8, 14, 16], [2, 3, 6, 13], [7]],
  [[1, 6, 11], [5, 8, 12], []],
  [[11], [3, 4, 5, 7], [8]],
  [[3, 5, 8, 9, 12], [6, 11], [2]],
  [[2, 6, 9, 14], [1, 4, 8], []],
  [[11, 13, 16], [1, 2, 3, 7, 8, 9], []],
  [[7, 13], [8, 16], [0]],
  [[5, 14], [8, 9, 10, 12], []],
  [[6, 8, 11, 14], [5, 9, 10, 15], []],
  [[4, 5, 9], [10, 11, 15], []],
  [[4, 5, 10], [2, 3, 6, 8, 9, 11, 15], []],
  [[2, 10], [11, 12, 15], [4]],
  [[1, 3], [8, 13], [16]],
  [[2, 4, 11, 15], [8, 9, 10, 14], []],
  [[15], [8], []],
  [[7, 13], [1, 8, 16], []],
];

/** Lo stesso, già pronto per ogni coppia di tipi: si consulta milioni di volte. */
const MOLTIPLICATORI = EFFICACIA.map(([forte, debole, nulla]) =>
  TIPI.map((_, t) => (nulla.includes(t) ? 0 : forte.includes(t) ? 2 : debole.includes(t) ? 0.5 : 1)));

/** Moltiplicatore del danno di un attacco contro uno o due tipi. */
export function efficacia(attacco: number, difesa: readonly number[]): number {
  const riga = MOLTIPLICATORI[attacco];
  let x = 1;
  if (riga) for (const t of difesa) x *= riga[t] ?? 1;
  return x;
}

/** I tipi che colpiscono forte un tipo. */
export const debolezze = (tipo: number) => TIPI.map((_, t) => t).filter((t) => efficacia(t, [tipo]) > 1);
