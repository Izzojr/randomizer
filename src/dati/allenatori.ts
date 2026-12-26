import { ErroreRom } from "../core/errori.ts";

export const CON_MOSSE = 1;
export const CON_STRUMENTO = 2;

/** Byte per Pokémon: 8 fissi, poi strumento (2) e mosse (8) se presenti. */
export const passo = (tipo: number) =>
  8 + (tipo & CON_STRUMENTO ? 2 : 0) + (tipo & CON_MOSSE ? 8 : 0);

/**
 * Posizioni dei Pokémon di un allenatore. In ogni posto: livello a +2, specie a +4, forma a +6.
 * Restituisce un elenco vuoto per le voci segnaposto.
 */
export function postiSquadra(record: Uint8Array, squadra: Uint8Array): number[] {
  if (record.length < 20) return [];
  const lunghezza = passo(record[0]!);
  const numero = record[3]!;
  if (numero > 6 || squadra.length < numero * lunghezza) {
    throw new ErroreRom("formato_inatteso", "Squadra incoerente con il record dell'allenatore.");
  }
  return Array.from({ length: numero }, (_, i) => i * lunghezza);
}
