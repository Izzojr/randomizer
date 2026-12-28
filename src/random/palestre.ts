// Palestre che cambiano tipo, solo nella Hardcore dalla versione 7. Di Elettro, Ghiaccio o Drago ci sono pochi Pokémon
// forti: la squadra del capopalestra esce più debole delle altre e quasi uguale a ogni partita. Dove la scelta è troppo
// poca, tutta la palestra prende un altro tipo, con una forza simile ma più Pokémon, che nessun'altra palestra della
// regione usa già.
import type { Specie } from "../dati/specie.ts";
import { tettoForza, type Famiglie } from "./famiglie.ts";
import { casuale } from "./rng.ts";
import { possibiliIn } from "./strategia.ts";

export interface PalestraCambiata { capo: number; da: number; a: number }

/** Si guarda solo da quando il capopalestra ha sei Pokémon: prima ne bastano pochi e non deve diventare un muro. */
const SQUADRA_PIENA = 6;
/** Con meno famiglie forti di così la squadra di sei sarebbe quasi sempre la stessa. */
const POCHE = 9;
/** Il tipo nuovo deve dare una scelta vera. */
const ABBASTANZA = 10;
/** Un Pokémon è forte se arriva almeno a questa parte della forza massima per il suo livello… */
const PARTE = 0.85;
/** …ma da metà viaggio basta questa: oltre ci sono quasi solo i più ambiti. */
const FORZA_PIENA = 480;
/** Fra i tipi adatti si sceglie tra i più vicini alla forza che la palestra avrebbe avuto. */
const VICINI = 4;
const TIPI = 17;

export function cambiaPalestre(
  /** Le palestre di ogni regione: prima il capopalestra della storia, poi tutti gli altri della stessa palestra. */
  regioni: readonly (readonly (readonly number[])[])[],
  { tipoDi, livelloDi, quantiDi, pool, famiglie, seme }: {
    tipoDi: (allenatore: number) => number | null;
    /** Livello finale e numero di Pokémon con le opzioni scelte. */
    livelloDi: (allenatore: number) => number; quantiDi: (allenatore: number) => number;
    pool: readonly Specie[]; famiglie: Famiglie; seme: string;
  },
): { temi: Record<number, number>; cambiate: PalestraCambiata[] } {
  const temi: Record<number, number> = {};
  const cambiate: PalestraCambiata[] = [];
  regioni.forEach((palestre, r) => {
    const caso = casuale(seme, `palestre/${r}`);
    const usati = new Set(palestre.map(([capo]) => tipoDi(capo!)));
    for (const chi of palestre) {
      const [capo, da] = [chi[0]!, tipoDi(chi[0]!)];
      if (da === null || quantiDi(capo) < SQUADRA_PIENA) continue;
      const livello = livelloDi(capo);
      const minima = Math.min(FORZA_PIENA, tettoForza(livello) * PARTE);
      const adatte = possibiliIn({ grado: "boss", livello, campo: undefined }, pool, famiglie);
      /** Forza delle famiglie forti di un tipo, dalla più forte. */
      const forti = (tipo: number) => {
        const migliore = new Map<number, number>();
        for (const s of adatte) {
          const f = famiglie.famiglia[s.id]!;
          if (s.tipi.includes(tipo) && s.forza >= minima) migliore.set(f, Math.max(migliore.get(f) ?? 0, s.forza));
        }
        return [...migliore.values()].sort((a, b) => b - a);
      };
      const sue = forti(da);
      if (sue.length >= POCHE) continue;
      const media = (x: readonly number[]) => (x.length ? x.slice(0, 6).reduce((a, b) => a + b, 0) / Math.min(6, x.length) : minima);
      const proposte = Array.from({ length: TIPI }, (_, tipo) => ({ tipo, tutte: usati.has(tipo) ? [] : forti(tipo) }))
        .filter((x) => x.tutte.length >= Math.max(ABBASTANZA, sue.length + 2))
        .sort((x, y) => Math.abs(media(x.tutte) - media(sue)) - Math.abs(media(y.tutte) - media(sue)) || x.tipo - y.tipo)
        .slice(0, VICINI);
      if (proposte.length === 0) continue;
      const a = caso.scegli(proposte).tipo;
      usati.add(a);
      for (const id of chi) temi[id] = a;
      cambiate.push({ capo, da, a });
    }
  });
  return { temi, cambiate };
}
