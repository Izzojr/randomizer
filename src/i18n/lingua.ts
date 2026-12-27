import en from "./en.json" with { type: "json" };
import it from "./it.json" with { type: "json" };
import type { Extra } from "../random/opzioni.ts";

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
  nome === "box" ? testi.novita.aprireIlBox[regione ?? "unima"] : testi.novita.voci[nome].testo);
