import { ErroreRom } from "../core/errori.ts";

/** Erba, erba scura, erba mossa, surf, surf mosso, pesca, pesca mossa. */
export const GRUPPI = [12, 12, 12, 5, 5, 5, 5] as const;
/** Un blocco: 8 byte di frequenze più 56 posti da 4 byte. Le zone stagionali ne hanno quattro. */
export const DIM_BLOCCO = 232;

export interface Posto {
  /** Posizione nel file: specie+forma (2 byte), livello minimo, livello massimo. */
  pos: number;
  gruppo: number;
  indice: number;
}

export function posti(zona: Uint8Array): Posto[] {
  if (zona.length % DIM_BLOCCO !== 0) {
    throw new ErroreRom("formato_inatteso", `Zona di ${zona.length} byte.`);
  }
  const elenco: Posto[] = [];
  for (let blocco = 0; blocco < zona.length; blocco += DIM_BLOCCO) {
    let pos = blocco + 8;
    GRUPPI.forEach((quanti, gruppo) => {
      for (let indice = 0; indice < quanti; indice++, pos += 4) elenco.push({ pos, gruppo, indice });
    });
  }
  return elenco;
}

/** Surf e pesca: qui servono Pokémon che nuotano. */
export const inAcqua = (p: Posto) => p.gruppo >= 3;

/** Erba, surf e pesca "mossi": incontri che capitano solo ogni tanto. */
export const mosso = (p: Posto) => p.gruppo === 2 || p.gruppo === 4 || p.gruppo === 6;

/** Posti con probabilità del 5% o meno. */
export const raro = (p: Posto) => p.indice >= (p.gruppo < 3 ? 6 : 2);
