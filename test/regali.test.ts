import { describe, expect, it } from "vitest";
import { scriviU16, u16, type Byte } from "../src/core/binario.ts";
import { apriNarc } from "../src/core/narc.ts";
import { aggiungiRegalo, rigaDelRegalo, scriptMedaglia } from "../src/dati/regali.ts";
import { leggiSpecie, LEGGENDARI } from "../src/dati/specie.ts";
import { analizzaFamiglie, tettoForza } from "../src/random/famiglie.ts";
import { codiceDa, DIFFICOLTA, difficoltaDi, LIVELLI_LOTTE, negoziDa, negoziRiforniti, opzioniDa, PREDEFINITE, type Opzioni } from "../src/random/opzioni.ts";
import { QUINTA } from "../src/giochi/generazioni.ts";
import { scegliRegali } from "../src/random/regali.ts";
import { testoBoss, testoRiepilogo } from "../src/random/riepilogo.ts";
import { generaRom } from "../src/random/genera.ts";
import { evoluzioni, romDiGioco, statistiche } from "./dati-finti.ts";
import { fintoNarc } from "./finta-rom.ts";

const narc = (file: Byte[]) => apriNarc(fintoNarc(file));
const opzioni = (altre: Partial<Opzioni> = {}): Opzioni => ({ ...PREDEFINITE, seme: "DONO", ...altre });
const parole = (...p: number[]) => {
  const b = new Uint8Array(p.length * 2);
  p.forEach((x, i) => scriviU16(b, i * 2, x));
  return b;
};
/** Come nelle palestre: foto, medaglia, attesa, annuncio, poi parla il capopalestra (attore 4). */
const palestra = (medaglia: number) => parole(286, medaglia, 214, medaglia, 170, 52, 3, 0, 54, 60, 0x400, 4, 4, 2, 0, 62, 2);

/** Segue i salti e restituisce i comandi incontrati, con la squadra piena oppure no. */
function esegui(script: Uint8Array, piena: boolean, pc = 0): number[][] {
  const argomenti: Record<number, number> = {
    286: 1, 214: 1, 170: 0, 52: 2, 54: 0, 60: 5, 61: 4, 62: 0, 2: 0, 259: 2, 9: 1, 8: 1, 17: 1, 290: 4, 268: 4, 169: 1, 75: 0,
  };
  const fatti: number[][] = [];
  const pila: number[] = [];
  const distanza = () => new DataView(script.buffer, script.byteOffset).getInt32(pc, true);
  for (let passi = 0; passi < 60; passi++) {
    const c = u16(script, pc);
    pc += 2;
    if (c === 30) { pc += 4 + distanza(); continue; }
    if (c === 31) { pc++; const d = distanza(); pc += 4 + (pila.pop() === 1 ? 0 : d); continue; }
    if (c === 76) { fatti.push([c, script[pc]!]); pc += 1; continue; }
    if (c === 87) { fatti.push([c, script[pc]!, u16(script, pc + 1)]); pc += 3; continue; }
    const quanti = argomenti[c];
    if (quanti === undefined) throw new Error(`Comando ${c} inatteso`);
    const a = Array.from({ length: quanti }, (_, k) => u16(script, pc + k * 2));
    pc += quanti * 2;
    if (c === 9) pila.push(piena ? 6 : 3);
    if (c === 8) pila.push(a[0]!);
    if (c === 17) pila.push(pila.pop() === pila.pop() ? 1 : 0);
    fatti.push([c, ...a]);
    if (c === 2) return fatti;
  }
  throw new Error("Lo script non finisce");
}

describe("regali dopo le palestre", () => {
  const testo = { file: 439, riga: 7 };

  it("consegna il Pokémon in squadra o nel Box, poi riprende la scena originale", () => {
    const prima = palestra(3);
    const originale = esegui(prima, false);
    const dopo = aggiungiRegalo(prima, 3, { specie: 147, livello: 30 }, testo)!;
    for (const piena of [false, true]) {
      const fatti = esegui(dopo, piena);
      const consegne = fatti.filter(([c]) => c === 268 || c === 290);
      expect(consegne).toEqual([[piena ? 290 : 268, 0x8010, 147, 0, 30]]);
      expect(fatti).toContainEqual([87, 1, 147]);
      expect(fatti).toContainEqual([60, 439, 7, 4, 2, 0]); // stesso attore e stessa posizione
      const inizio = fatti.findIndex(([c]) => c === 259);
      const fine = fatti.findIndex(([c], i) => i > inizio && c === 62);
      expect([...fatti.slice(0, inizio), ...fatti.slice(fine + 1)]).toEqual(originale);
    }
  });

  it("a Boreduopoli, in Nero e Bianco, regala il Pokémon con tutti e due i capipalestra", () => {
    // Prima un capopalestra, poi l'altro: stessa medaglia, ma chi parla e la forma del fumetto cambiano.
    const primo = palestra(7);
    const secondo = parole(286, 7, 214, 7, 170, 52, 10, 0, 54, 61, 0x400, 4, 0, 0, 62, 2);
    const insieme = new Uint8Array([...primo, ...secondo]);
    const dopo = aggiungiRegalo(insieme, 7, { specie: 610, livello: 41 }, { file: 160, riga: 7 })!;
    expect([...dopo.subarray(0, 10)]).toEqual([...insieme.subarray(0, 10)]);
    for (const [inizio, fumetto] of [[0, [60, 160, 7, 4, 2, 0]], [primo.length, [61, 160, 7, 0, 0]]] as const) {
      const originale = esegui(insieme, false, inizio);
      for (const piena of [false, true]) {
        const fatti = esegui(dopo, piena, inizio);
        expect(fatti.filter(([c]) => c === 268 || c === 290)).toEqual([[piena ? 290 : 268, 0x8010, 610, 0, 41]]);
        expect(fatti).toContainEqual(fumetto);
        const da = fatti.findIndex(([c]) => c === 259);
        const a = fatti.findIndex(([c], i) => i > da && c === 62);
        expect([...fatti.slice(0, da), ...fatti.slice(a + 1)]).toEqual(originale);
      }
    }
  });

  it("trova la palestra giusta e non tocca script diversi", () => {
    const script = narc([parole(2, 2), palestra(1), palestra(3)]);
    expect([1, 3, 5].map((m) => scriptMedaglia(script, m))).toEqual([1, 2, -1]);
    expect(aggiungiRegalo(palestra(1), 3, { specie: 1, livello: 5 }, testo)).toBeNull();
    expect(rigaDelRegalo("\uf000\u0100\u0001\u0000 riceve\n\uf000\u0101\u0001\u0001!")).toBe(true);
    expect(rigaDelRegalo("Una riga qualunque")).toBe(false);
    expect(rigaDelRegalo(undefined)).toBe(false);
  });

  it("sceglie Pokémon forti, diversi e adatti al livello", () => {
    const specie = leggiSpecie(narc(statistiche()), narc(evoluzioni()));
    const famiglie = analizzaFamiglie(specie);
    const occasioni = QUINTA.tappeConRegalo.map((medaglia, i) => ({ medaglia, livello: 25 + i * 15, prossimoTipo: i }));
    const visti = new Set<string>();
    for (let n = 0; n < 20; n++) {
      const regali = scegliRegali(occasioni, specie, famiglie, opzioni({ seme: `R${n}` }), { starter: [10], selvatici: new Set() });
      expect(regali).toHaveLength(4);
      expect(new Set(regali.map((r) => famiglie.famiglia[r.specie])).size).toBe(4);
      for (const r of regali) {
        expect(LEGGENDARI.has(r.specie)).toBe(false);
        expect(famiglie.livelloMinimo[r.specie]).toBeLessThanOrEqual(r.livello);
        expect(specie[r.specie]!.forza).toBeLessThanOrEqual(tettoForza(r.livello));
      }
      visti.add(regali.map((r) => r.specie).join());
    }
    expect(visti.size).toBeGreaterThan(15);
  });

  it("le istruzioni dicono quando arrivano, il file dei segreti dice quali", async () => {
    const { riepilogo } = await generaRom(new Blob([romDiGioco()]), opzioni({ percorsi: 1, lotte: 0 }));
    const nomi: string[] = [];
    nomi[147] = "Dratini";
    const r = { ...riepilogo, nomi, regali: [{ tappa: "Velia", specie: 147, livello: 25 }] };
    expect(testoRiepilogo(r)).toMatch(/medaglia di Velia/);
    expect(testoRiepilogo(r)).not.toContain("Dratini");
    expect(testoBoss(r)).toContain("Da Velia: Dratini (livello 25)");
    // Se non si possono aggiungere, la ROM si crea lo stesso e le istruzioni lo dicono.
    const senza = await generaRom(new Blob([romDiGioco()]), opzioni({ percorsi: 1, lotte: 0, regali: true }));
    expect(testoRiepilogo(senza.riepilogo)).toContain("non è stato possibile");
  });
});

describe("le quattro difficoltà", () => {
  it("si riconoscono dalle scelte e restano nel codice", () => {
    for (const [nome, scelte] of Object.entries(DIFFICOLTA)) {
      const o = opzioni({ ...scelte, regali: true });
      expect(difficoltaDi(o)).toBe(nome);
      expect(opzioniDa(codiceDa(o))).toEqual(o);
    }
    expect(difficoltaDi(PREDEFINITE)).toBe("normale");
    expect(difficoltaDi(opzioni({ livelli: 30 }))).toBeNull();
    // I codici di prima non avevano i regali.
    expect(opzioniDa("P6.L4.E1.G0.W10.X1.A0.N0.S0.HARDCORE3")).toMatchObject({ regali: false, seme: "HARDCORE3" });
  });
  it("i negozi si accendono con qualsiasi difficoltà, che resta la stessa", () => {
    for (const nome of Object.keys(DIFFICOLTA) as (keyof typeof DIFFICOLTA)[]) {
      for (const accesi of [true, false]) {
        const o = opzioni({ ...DIFFICOLTA[nome], negozi: negoziDa(accesi, DIFFICOLTA[nome].lotte) });
        expect([nome, accesi, negoziRiforniti(opzioniDa(codiceDa(o))!), difficoltaDi(o)]).toEqual([nome, accesi, accesi, nome]);
      }
    }
    // Chi non li tocca ha lo stesso codice di prima dell'interruttore.
    for (const lotte of LIVELLI_LOTTE) expect(negoziDa(lotte === 4, lotte)).toBe("auto");
  });
});
