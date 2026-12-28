// Nomi di specie, mosse, strumenti e luoghi presi dalla ROM, nella lingua del gioco.
import type { Narc } from "../core/narc.ts";
import type { Profilo } from "../giochi/profili.ts";
import { leggiNomi } from "./testo.ts";
import { comeNome, leggiNomiQuarta } from "./testo-quarta.ts";

/** Meno nomi di così vuol dire che il file è un altro. */
const MINIMO_NOMI: Record<4 | 5, Record<keyof Profilo["testi"], number>> = {
  4: { specie: 494, strumenti: 460, mosse: 467, luoghi: 100, allenatori: 700, classi: 90, abilita: 124 },
  5: { specie: 650, strumenti: 500, mosse: 500, luoghi: 50, allenatori: 300, classi: 50, abilita: 165 },
};
/** Nomi presi dalla ROM, nella lingua del gioco; null se il file non è quello previsto. */
export function nomiDa(testi: Narc, { generazione, testi: numeri }: Pick<Profilo, "generazione" | "testi">, quali: keyof Profilo["testi"]): string[] | null {
  const minimo = MINIMO_NOMI[generazione][quali];
  // Il gioco scrive "PKMN" con due simboli suoi, che fuori da lì non si leggono.
  if (generazione === 5) return leggiNomi(testi, numeri[quali], minimo)?.map((n) => n.replaceAll("\u2486", "PK").replaceAll("\u2487", "MN")) ?? null;
  const nomi = leggiNomiQuarta(testi, numeri[quali], minimo);
  return quali === "specie" ? nomi?.map(comeNome) ?? null : nomi;
}

/** Lo strumento 84 nelle lingue dei giochi, senza spazi e maiuscole. */
const PIETRAIDRICA = new Map([
  ["pietraidrica", "italiano"], ["waterstone", "inglese"], ["pierreeau", "francese"], ["wasserstein", "tedesco"],
  ["piedraagua", "spagnolo"], ["みずのいし", "giapponese"], ["물의돌", "coreano"],
]);
/**
 * Lingua in cui sono scritti davvero i testi. Il codice del gioco non basta: esistono ROM inglesi tradotte in italiano,
 * e lì le frasi aggiunte da noi devono essere in italiano. Se il nome non si riconosce vale la lingua del profilo.
 */
export function linguaDeiTesti(testi: Narc, profilo: Pick<Profilo, "generazione" | "testi" | "lingua">): string {
  const nome = nomiDa(testi, profilo, "strumenti")?.[84] ?? "";
  return PIETRAIDRICA.get(nome.toLowerCase().replaceAll(/[\s-]/g, "")) ?? profilo.lingua;
}
