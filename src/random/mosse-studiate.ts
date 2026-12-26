import { MOSSA_CUORDILEONE, type DatiMosse } from "../dati/mosse.ts";
import { impara, type Specie } from "../dati/specie.ts";
import { tettoPotenza } from "./famiglie.ts";

/** MT83, Cuordileone: il bit è il numero della MT meno uno. */
const BIT_CUORDILEONE = 82;

/** Mosse che fanno saltare un turno, non mandano KO, sacrificano chi le usa o funzionano solo in casi rari. */
export const SCOMODE: ReadonlySet<number> = new Set([
  13, 19, 49, 63, 76, 91, 120, 130, 138, 143, 153, 173, 248, 264, 291, 307, 308, 338, 340, 353, 387, 416,
  82, 206, 439, 459, 467, 507, 553, 554,
]);
/** Mosse senza danno che il gioco sa usare bene, dalla più utile. */
const UTILI = [
  147, 79, 86, 261, 504, 483, 349, 14, 417, 347, 489, 339, 92, 73, 95, 78, 47, 281, MOSSA_CUORDILEONE,
  468, 74, 336, 109, 48, 77, 105, 113, 115,
];

/**
 * Fino a quattro mosse scelte: il miglior attacco del proprio tipo, altri attacchi di tipi
 * diversi e al massimo una mossa di supporto. I posti che avanzano restano vuoti: con Ruggito
 * o Colpocoda l'avversario sprecherebbe turni. Usa solo mosse che la specie può davvero conoscere.
 */
export function mosseStudiate(s: Specie, livello: number, dati: DatiMosse, boss = false): number[] {
  const note = dati.note(s.id, livello);
  const tetto = tettoPotenza(livello);
  const valore = (m: number) => {
    const { tipo, categoria, potenza, precisione } = dati.mossa(m);
    // La precisione 101 significa "non fallisce mai".
    return potenza * Math.min(precisione, 100) / 100 *
      (categoria === 1 ? s.attacco : s.attaccoSpeciale) * (s.tipi.includes(tipo) ? 1.5 : 1);
  };
  const attacchi = note.filter((m) => {
    const x = dati.mossa(m);
    return x.categoria > 0 && x.potenza >= 20 && x.potenza <= tetto && !SCOMODE.has(m);
  }).sort((a, b) => valore(b) - valore(a) || a - b);
  const utili = UTILI.filter((m) => note.includes(m));
  if (utili.length === 0 && impara(s, BIT_CUORDILEONE)) utili.push(MOSSA_CUORDILEONE);

  const scelte: number[] = [];
  const tipi = new Set<number>();
  for (const m of attacchi) {
    if (scelte.length === 3 || tipi.has(dati.mossa(m).tipo)) continue;
    scelte.push(m);
    tipi.add(dati.mossa(m).tipo);
  }
  // Chi ha un solo attacco lo usa e basta. Senza attacchi restano le mosse che conosce.
  const supporto = boss || attacchi.length >= 2 ? utili.slice(0, 1) : [];
  const altre = attacchi.length > 0 ? [] : [...note].reverse();
  for (const m of [...supporto, ...attacchi, ...altre]) {
    if (scelte.length === 4) break;
    if (!scelte.includes(m) && dati.mossa(m).potenza <= tetto) scelte.push(m);
  }
  return scelte;
}
