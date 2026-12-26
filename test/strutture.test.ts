import { describe, expect, it } from "vitest";
import { u16 } from "../src/core/binario.ts";
import { miglioraAperture } from "../src/dati/intelligenza.ts";
import type { DatiMosse } from "../src/dati/mosse.ts";
import { Script } from "../src/dati/script.ts";
import type { Specie } from "../src/dati/specie.ts";
import { analizzaFamiglie } from "../src/random/famiglie.ts";
import { casuale } from "../src/random/rng.ts";
import { CLIMA, resaConClima, soffreClima, velocitaConClima } from "../src/random/stima.ts";
import { abilitaMigliore } from "../src/random/strategia.ts";
import { comeApre, scegliStile, scegliStruttura, STRUTTURE } from "../src/random/strutture.ts";

const [TERRA, ACCIAIO, FUOCO, ACQUA] = [4, 8, 9, 10];
const [ACQUAGETTO, PIOGGIADANZA, DISTORTOZONA] = [55, 240, 433];
const pokemon = (id: number, altro: Partial<Specie> = {}): Specie => ({
  id, ps: 80, attacco: 90, difesa: 80, velocita: 80, attaccoSpeciale: 90, difesaSpeciale: 80, forza: 500,
  tipi: [ACQUA], abilita: [33, 0, 0], evoluzioni: [], macchine: new Uint8Array(16), cattura: 45, ...altro,
});
const dati = (note: (specie: number) => number[]): DatiMosse => ({
  mossa: (m) => ({ tipo: m === ACQUAGETTO ? ACQUA : 0, categoria: m === ACQUAGETTO ? 2 : 0, potenza: m === ACQUAGETTO ? 80 : 0, precisione: 100, priorita: 0, colpi: 1 }),
  note: (s) => note(s), potenza: () => 80, mt: [], cuordileone: null,
});

describe("clima", () => {
  it("rafforza le mosse giuste e punisce le altre", () => {
    expect(resaConClima(ACQUAGETTO, ACQUA, 100, CLIMA.pioggia)).toBe(1.5);
    expect(resaConClima(53, FUOCO, 100, CLIMA.pioggia)).toBe(0.5);
    expect(resaConClima(87, 12, 70, CLIMA.pioggia)).toBe(1); // Tuono non sbaglia mai
    expect(resaConClima(87, 12, 70, CLIMA.sole)).toBe(0.5);
    expect(resaConClima(76, 11, 100, CLIMA.sole)).toBe(1); // Solarraggio parte subito
    expect(resaConClima(76, 11, 100, 0)).toBe(0.5);
  });
  it("sabbia e abilità", () => {
    expect(soffreClima([ACQUA], 33, CLIMA.sabbia)).toBe(true);
    expect(soffreClima([TERRA], 33, CLIMA.sabbia)).toBe(false);
    expect(soffreClima([ACQUA], 98, CLIMA.sabbia)).toBe(false); // Magicscudo
    expect(velocitaConClima(33, CLIMA.pioggia)).toBe(2);
    expect(velocitaConClima(33, CLIMA.sole)).toBe(1);
  });
  it("l'abilità migliore dipende dalla strategia", () => {
    const s = pokemon(1, { abilita: [22, 33, 70] });
    expect(abilitaMigliore(s, CLIMA.pioggia)).toEqual({ posto: 2, numero: 33 });
    expect(abilitaMigliore(s, CLIMA.sole)).toEqual({ posto: 3, numero: 70 });
  });
});

describe("strategie di squadra", () => {
  const trova = (nome: string) => STRUTTURE.find((t) => t.nome === nome)!;
  const specie = [pokemon(0), ...Array.from({ length: 20 }, (_, i) => pokemon(i + 1))];
  const famiglie = analizzaFamiglie(specie);
  const conPioggia = dati((s) => (s <= 4 ? [ACQUAGETTO, PIOGGIADANZA] : [ACQUAGETTO]));
  const scegli = (seme: string, altro = {}, d = conPioggia) => scegliStruttura(
    { grado: "boss", livello: 40, tipo: null, quanti: 6, esclusa: null, evolcondensa: true, ...altro }, specie.slice(1), famiglie, d, casuale(seme, "x"), new Map(), true,
  );
  const cento = Array.from({ length: 200 }, (_, i) => `S${i}`);

  it("prepara il campo con l'abilità o con la mossa", () => {
    expect(comeApre(trova("pioggia"), pokemon(1, { abilita: [2, 0, 0] }), 40, dati(() => []))).toBe("abilita");
    expect(comeApre(trova("pioggia"), pokemon(1), 40, dati(() => [PIOGGIADANZA]))).toBe("mossa");
    expect(comeApre(trova("pioggia"), pokemon(1), 40, dati(() => []))).toBeNull();
    // Chi è veloce non può sfruttare la Distortozona.
    expect(comeApre(trova("distortozona"), pokemon(1, { velocita: 110 }), 40, dati(() => [DISTORTOZONA]))).toBeNull();
    expect(comeApre(trova("distortozona"), pokemon(1, { velocita: 30, tipi: [ACCIAIO] }), 40, dati(() => [DISTORTOZONA]))).toBe("mossa");
  });
  it("sceglie solo ciò che i Pokémon disponibili sanno fare", () => {
    expect(new Set(cento.map((s) => scegli(s)?.nome))).toEqual(new Set([undefined, "pioggia"]));
    expect(cento.every((s) => scegli(s, {}, dati(() => [ACQUAGETTO])) === null)).toBe(true);
  });
  it("resta una sorpresa: meno di metà dei boss, pochi allenatori scelti, mai gli altri", () => {
    const quante = (altro: object) => cento.filter((s) => scegli(s, altro) !== null).length / cento.length;
    expect(quante({})).toBeGreaterThan(0.3);
    expect(quante({})).toBeLessThan(0.5);
    expect(quante({ grado: "scelto" })).toBeLessThan(0.3);
    expect(quante({ grado: "normale" })).toBe(0);
    expect(quante({ grado: "rivale" })).toBe(0);
    expect(quante({ livello: 15 })).toBe(0); // prima palestra
    expect(quante({ quanti: 2 })).toBe(0);
  });
  it("chi non ha una strategia non gioca sempre allo stesso modo", () => {
    const modi = new Set(cento.map((s) => { const f = scegliStile(casuale(s, "x")); return [0, 1, 2, 3, 4, 5].map((i) => f(i, 5)).join(); }));
    expect(modi.size).toBeGreaterThanOrEqual(4);
  });
});

describe("script delle aperture", () => {
  /** L'inizio dello script del gioco: basta per riconoscerlo. */
  function originale() {
    const b = new Script(0);
    b.comando(81); b.numero(0); b.comando(31); b.comando(22); b.numero(0); b.numero(0);
    for (const effetto of [137, 136, 115, 164]) { b.comando(48); b.numero(effetto); b.numero(0); }
    return Uint8Array.from(b.byte);
  }
  const nuovo = miglioraAperture(originale())!;
  interface Turno { effetto: number; entrato?: boolean; clima?: number; ps?: number; caso?: number; compagno?: boolean }
  /** Interprete dei comandi usati, con il comportamento del gioco. */
  function punti({ effetto, entrato = true, clima = 0, ps = 100, caso = 255, compagno = false }: Turno): number {
    const v = new DataView(nuovo.buffer);
    let [pc, voto, letto] = [0, 0, 0];
    const numero = () => { pc += 4; return v.getInt32(pc - 4, true); };
    const salta = (vero: boolean) => { const d = numero(); if (vero) pc += d; };
    for (let passi = 0; passi < 60; passi++) {
      const c = u16(nuovo, pc);
      pc += 2;
      if (c === 77) return voto;
      else if (c === 81) salta(compagno);
      else if (c === 67) { expect(numero()).toBe(1); letto = Number(entrato); }
      else if (c === 21) { const n = numero(); salta(letto === n); }
      else if (c === 5) { expect(numero()).toBe(1); const n = numero(); salta(ps < n); }
      else if (c === 48) { const n = numero(); salta(effetto === n); }
      else if (c === 47) letto = clima;
      else if (c === 76) salta(true);
      else if (c === 0) { const n = numero(); salta(caso < n); }
      else if (c === 4) voto += numero();
      else throw new Error(`Comando ${c} inatteso`);
    }
    throw new Error("Lo script non finisce");
  }

  it("premia clima, Distortozona, campo e potenziamenti appena entrati", () => {
    for (const [effetto, clima] of [[137, 1], [136, 2], [164, 3], [115, 4]]) {
      expect(punti({ effetto: effetto! })).toBe(5);
      expect(punti({ effetto: effetto!, clima: clima! })).toBe(0); // già attivo
      expect(punti({ effetto: effetto!, clima: (clima! % 4) + 1 })).toBe(5);
    }
    expect(punti({ effetto: 259 })).toBe(5);
    for (const effetto of [65, 35, 112, 249, 266]) expect(punti({ effetto })).toBe(3);
    expect(punti({ effetto: 53 })).toBe(2);
    expect(punti({ effetto: 53, caso: 10 })).toBe(0);
  });
  it("negli altri casi non cambia niente", () => {
    expect(punti({ effetto: 0 })).toBe(0); // un attacco qualunque
    expect(punti({ effetto: 136, entrato: false })).toBe(0);
    expect(punti({ effetto: 136, ps: 20 })).toBe(0);
    expect(punti({ effetto: 136, compagno: true })).toBe(0);
    expect(miglioraAperture(new Uint8Array(156))).toBeNull();
    expect(miglioraAperture(nuovo)).toBeNull();
  });
});
