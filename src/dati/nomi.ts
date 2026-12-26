// Nomi di specie, mosse, strumenti e luoghi presi dalla ROM, nella lingua del gioco.
import type { Narc } from "../core/narc.ts";
import type { Profilo } from "../giochi/profili.ts";
import { leggiNomi } from "./testo.ts";
import { comeNome, leggiNomiQuarta } from "./testo-quarta.ts";

/** Meno nomi di così vuol dire che il file è un altro. */
const MINIMO_NOMI: Record<4 | 5, Record<keyof Profilo["testi"], number>> = {
  4: { specie: 494, strumenti: 460, mosse: 467, luoghi: 100, allenatori: 800, classi: 90 },
  5: { specie: 650, strumenti: 500, mosse: 500, luoghi: 50, allenatori: 300, classi: 50 },
};
/** Nomi presi dalla ROM, nella lingua del gioco; null se il file non è quello previsto. */
export function nomiDa(testi: Narc, { generazione, testi: numeri }: Pick<Profilo, "generazione" | "testi">, quali: keyof Profilo["testi"]): string[] | null {
  const minimo = MINIMO_NOMI[generazione][quali];
  if (generazione === 5) return leggiNomi(testi, numeri[quali], minimo);
  const nomi = leggiNomiQuarta(testi, numeri[quali], minimo);
  return quali === "specie" ? nomi?.map(comeNome) ?? null : nomi;
}
