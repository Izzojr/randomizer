export interface Casuale {
  /** Numero in [0, 1). */
  numero(): number;
  scegli<T>(elenco: readonly T[]): T;
}

/** FNV-1a: trasforma il seme testuale in un numero a 32 bit. */
function impronta(testo: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < testo.length; i++) h = Math.imul(h ^ testo.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

/**
 * Generatore mulberry32. `ambito` rende indipendenti le parti del gioco:
 * cambiare il livello delle lotte non cambia i Pokémon dei percorsi.
 */
export function casuale(seme: string, ambito: string): Casuale {
  let stato = impronta(`${seme}/${ambito}`);
  const numero = () => {
    stato = (stato + 0x6d2b79f5) >>> 0;
    let t = Math.imul(stato ^ (stato >>> 15), 1 | stato);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 0x100000000;
  };
  return {
    numero,
    scegli<T>(elenco: readonly T[]): T {
      if (elenco.length === 0) throw new Error("Scelta da un elenco vuoto.");
      return elenco[Math.floor(numero() * elenco.length)]!;
    },
  };
}
