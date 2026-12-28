// Mosse che tolgono un Pokémon alla squadra senza lasciare il tempo di reagire. Nella prima parte del viaggio nessun
// selvatico e nessun allenatore casuale le conosce: in una Nuzlocke basterebbe un turno sfortunato a rovinare tutto.
import type { DatiMosse } from "../dati/mosse.ts";

/** Mossa -> livello da cui è ammessa. */
const DA_LIVELLO: ReadonlyMap<number, number> = new Map([
  // Sonicboom toglie sempre 20 PS e Ira di Drago 40: prima di questi livelli è spesso tutta la vita di un Pokémon.
  [49, 10], [82, 20],
  // Autodistruzione, Esplosione, Azzardo; Destinobbligato e Ultimocanto portano con sé chi hanno davanti.
  ...[120, 153, 515, 194, 195].map((m) => [m, 30] as const),
  // Ghigliottina, Perforcorno, Abisso, Purogelo: KO in un colpo solo.
  ...[12, 32, 90, 329].map((m) => [m, 30] as const),
]);

/** Il livello da cui una mossa si può incontrare senza che sia un tradimento; 0 per tutte le altre. */
export const livelloAmmesso = (mossa: number) => DA_LIVELLO.get(mossa) ?? 0;
export const traditrice = (mossa: number, livello: number) => livello < livelloAmmesso(mossa);

/** Vero se, a uno di quei livelli, tra le ultime quattro mosse ce n'è una traditrice: sono quelle che conosce un selvatico. */
export function tradisce(specie: number, da: number, a: number, mosse: DatiMosse): boolean {
  for (let livello = da; livello <= a; livello++) if (mosse.note(specie, livello).slice(-4).some((m) => traditrice(m, livello))) return true;
  return false;
}
