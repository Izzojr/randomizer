import en from "./en.json" with { type: "json" };
import it from "./it.json" with { type: "json" };
import type { Extra } from "../random/opzioni.ts";
import type { Sfida, Variante } from "../random/sfide.ts";

export type Lingua = "it" | "en";
/** I testi italiani fanno da modello: se in inglese ne manca uno, il controllo dei tipi si ferma. */
export type Testi = typeof it;
export const TESTI: Record<Lingua, Testi> = { it, en };
export const LINGUE = ["it", "en"] as const satisfies readonly Lingua[];

export const riempi = (testo: string, valori: Record<string, string | number>) =>
  testo.replace(/\{(\w+)\}/g, (_, chiave) => String(valori[chiave]));
/** I boss nei profili hanno il nome italiano. */
export const nomeTappa = (testi: Testi, nome: string) => (testi.tappe as Record<string, string>)[nome] ?? nome;

/** Che cosa fa una novità e come si usa in quel gioco. `regione`: null nella quinta generazione. */
export const comeSiUsa = (testi: Testi, nome: Extra, regione: "sinnoh" | "johto" | null): string => (
  nome === "box" ? testi.novita.aprireIlBox[regione ?? "unima"]
    : nome === "condividi" && regione ? testi.novita.condividiQuarta : testi.novita.voci[nome].testo);

/** Il nome di una sfida; se è su un solo tipo dice anche quale. */
export const nomeSfida = (testi: Testi, { ricetta, opzioni }: Pick<Sfida, "ricetta" | "opzioni">): string => (
  testi.sfide.ricette[ricetta] + (opzioni.tema === null ? "" : `: ${testi.tipi[opzioni.tema]!}`));
/** Nome e spiegazione di un ingrediente: le novità usano gli stessi testi delle opzioni. */
export function testoVariante(testi: Testi, variante: Variante, tema: number | null): { nome: string; testo: string } {
  if (variante === "scambi" || variante === "oggetti") return testi.novita.voci[variante];
  if (variante !== "unTipo") return testi.sfide.varianti[variante];
  const tipo = { tipo: testi.tipi[tema ?? 0]! };
  return { nome: riempi(testi.novita.tema.regola, tipo), testo: riempi(testi.novita.tema.testo, tipo) };
}
