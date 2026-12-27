// Scambi con i personaggi: danno un Pokémon nuovo, di forza simile a quello di prima. Quello che chiedono resta lo stesso
// se si può ancora catturare; altrimenti diventa quello che ha preso il suo posto nei percorsi.
import type { Specie } from "../dati/specie.ts";
import type { Cambio, Scambio } from "../dati/scambi.ts";
import type { Famiglie } from "./famiglie.ts";
import { poolSpecie, type ZonaCambiata } from "./percorsi.ts";
import { casuale } from "./rng.ts";

const TOLLERANZE = [0.08, 0.15, 0.3, Infinity];
const ABBASTANZA = 6;

export function mescolaScambi(
  scambi: readonly Scambio[], specie: readonly Specie[], famiglie: Famiglie, seme: string,
  { selvatici, zone, viaggio, tema, evitati }: {
    /** Specie che si trovano in giro adesso. */
    selvatici: ReadonlySet<number>;
    zone: readonly ZonaCambiata[];
    /** Zone in ordine di viaggio. */
    viaggio: readonly number[];
    tema: number | null;
    /** Starter: ce li hanno già tutti. */
    evitati: readonly number[];
  },
): Cambio[] {
  const caso = casuale(seme, "scambi");
  const famiglia = (id: number) => famiglie.famiglia[id]!;
  const ordine = new Map(viaggio.map((z, i) => [z, i]));
  const cambi = [...zone].sort((a, b) => (ordine.get(a.zona) ?? Infinity) - (ordine.get(b.zona) ?? Infinity)).flatMap((z) => z.cambi);
  const presi = new Set(evitati.map(famiglia));
  const trovabili = new Set([...selvatici].map(famiglia));
  return scambi.map((prima) => {
    const alSuoPosto = selvatici.has(prima.chiesto) ? undefined
      : cambi.find((c) => c.da === prima.chiesto) ?? cambi.find((c) => famiglia(c.da) === famiglia(prima.chiesto));
    const chiesto = alSuoPosto?.a ?? prima.chiesto;
    const forza = specie[prima.dato]!.forza;
    let possibili = poolSpecie(specie, false).filter((s) => famiglia(s.id) !== famiglia(prima.dato) && famiglia(s.id) !== famiglia(chiesto) &&
      !presi.has(famiglia(s.id)) && famiglie.livelloMinimo[s.id]! <= famiglie.livelloMinimo[prima.dato]! + 5);
    for (const criterio of [
      (s: Specie) => tema === null || s.tipi.includes(tema),
      // Vale la pena scambiare per qualcuno che non si trova nell'erba.
      (s: Specie) => !trovabili.has(famiglia(s.id)),
    ]) {
      const filtrate = possibili.filter(criterio);
      if (filtrate.length > 0) possibili = filtrate;
    }
    const simili = TOLLERANZE.map((t) => possibili.filter((s) => Math.abs(s.forza - forza) <= forza * t));
    const scelte = simili.find((e) => e.length >= ABBASTANZA) ?? simili.at(-1)!;
    const dato = scelte.length > 0 ? caso.scegli(scelte).id : prima.dato;
    presi.add(famiglia(dato));
    return { prima, dopo: { voce: prima.voce, chiesto, dato } };
  });
}
