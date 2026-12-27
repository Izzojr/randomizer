// Quale Pokémon regalare dopo una medaglia: forte da grande, difficile da trovare e utile per la prossima palestra.
import type { Regalo } from "../dati/regali.ts";
import { BABY, type Specie } from "../dati/specie.ts";
import { evolvi, tettoForza, type Famiglie } from "./famiglie.ts";
import type { Opzioni } from "./opzioni.ts";
import { poolSpecie, utileContro } from "./percorsi.ts";
import { casuale } from "./rng.ts";

const FINALE_MINIMO = 480;
const FINALE_MASSIMO = 610;

/** `medaglia`: tappa della storia dopo cui arriva il regalo. */
export interface Occasione { medaglia: number; livello: number; prossimoTipo: number | null }

export function scegliRegali(
  occasioni: readonly Occasione[], specie: readonly Specie[], famiglie: Famiglie, o: Opzioni,
  { starter, selvatici }: { starter: readonly number[]; selvatici: ReadonlySet<number> },
): (Regalo & { medaglia: number })[] {
  const caso = casuale(o.seme, "regali");
  const prese = new Set(starter.map((id) => famiglie.famiglia[id]));
  const trovabili = new Set([...selvatici].map((id) => famiglie.famiglia[id]));
  return occasioni.flatMap(({ medaglia, livello, prossimoTipo }) => {
    const cresciute = poolSpecie(specie, false)
      .filter((s) => !BABY.has(s.id) && !prese.has(famiglie.famiglia[s.id]) && famiglie.livelloMinimo[s.id]! <= livello &&
        famiglie.forzaFinale[s.id]! >= FINALE_MINIMO && famiglie.forzaFinale[s.id]! <= FINALE_MASSIMO)
      .map((s) => specie[evolvi(s.id, livello, specie, caso)]!)
      .filter((s) => s.forza <= tettoForza(livello));
    let scelte = [...new Set(cresciute)];
    for (const criterio of [
      ...(o.tema === null ? [] : [(s: Specie) => s.tipi.includes(o.tema!)]),
      (s: Specie) => !trovabili.has(famiglie.famiglia[s.id]),
      (s: Specie) => prossimoTipo === null || utileContro(s, prossimoTipo),
    ]) {
      const filtrate = scelte.filter(criterio);
      if (filtrate.length >= 3) scelte = filtrate;
    }
    if (scelte.length === 0) return [];
    const scelta = caso.scegli(scelte).id;
    prese.add(famiglie.famiglia[scelta]);
    return [{ medaglia, specie: scelta, livello }];
  });
}
