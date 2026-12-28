// Palestre con pochi Pokémon forti del loro tipo: nella Hardcore ne prendono un altro.
import { describe, expect, it } from "vitest";
import type { Specie } from "../src/dati/specie.ts";
import { PROFILI } from "../src/giochi/profili.ts";
import type { Famiglie } from "../src/random/famiglie.ts";
import { cambiaPalestre } from "../src/random/palestre.ts";
import { regolePer } from "../src/random/strategia.ts";

const [NORMALE, LOTTA, VOLANTE, ELETTRO] = [0, 1, 2, 12];
/** Dodici famiglie forti di Normale, Lotta e Volante, solo cinque di Elettro. */
const specie = [NORMALE, LOTTA, VOLANTE, ELETTRO].flatMap((tipo, t) => Array.from({ length: tipo === ELETTRO ? 5 : 12 }, (_, i) => (
  { id: 200 + t * 12 + i, tipi: [tipo, tipo], forza: 500 + i, evoluzioni: [], abilita: [1, 0, 0], attacco: 100, attaccoSpeciale: 60 }))) as unknown as Specie[];
const famiglie = {
  famiglia: Array.from({ length: 300 }, (_, i) => i), livelloMinimo: Array.from({ length: 300 }, () => 1), speciali: new Set<number>(),
} as unknown as Famiglie;
const regioni = [[[1, 11, 12], [2, 21], [3]]];
const originali: Record<number, number> = { 1: ELETTRO, 2: LOTTA, 3: NORMALE };
const prova = (seme: string, quanti = 6) => cambiaPalestre(regioni, {
  tipoDi: (id) => originali[id] ?? null, livelloDi: () => 60, quantiDi: () => quanti, pool: specie, famiglie, seme,
});

describe("palestre che cambiano tipo", () => {
  it("cambia solo quella con poca scelta, tutta insieme, con un tipo che le altre non usano", () => {
    for (let s = 0; s < 20; s++) {
      const { temi, cambiate } = prova(`S${s}`);
      expect(cambiate).toEqual([{ capo: 1, da: ELETTRO, a: VOLANTE }]);
      expect(temi).toEqual({ 1: VOLANTE, 11: VOLANTE, 12: VOLANTE });
    }
  });

  it("le prime palestre, con squadre piccole, restano del loro tipo", () => {
    expect(prova("S1", 5).cambiate).toEqual([]);
  });

  it("vale solo per la Hardcore, dalla versione 7: i codici già condivisi restano uguali", () => {
    expect(regolePer({ lotte: 4, versione: 7 })?.cambiaPalestre).toBe(true);
    for (const x of [{ lotte: 4, versione: 6 }, { lotte: 3, versione: 7 }, { lotte: 2, versione: 7 }]) expect(regolePer(x)?.cambiaPalestre).toBeUndefined();
  });

  it("in ogni gioco i capipalestra degli elenchi sono boss e nessun allenatore è in due palestre", () => {
    for (const { limiti, prefisso } of PROFILI as readonly { limiti: (typeof PROFILI)[number]["limiti"]; prefisso?: string }[]) {
      const tutte = (limiti.palestre ?? []).flat();
      expect([prefisso, tutte.length > 0]).toEqual([prefisso, true]);
      expect(tutte.every(([capo]) => limiti.boss.includes(capo!))).toBe(true);
      expect(new Set(tutte.flat()).size).toBe(tutte.flat().length);
    }
  });
});
