// Soldi vinti lottando: la scheda degli allenatori (quinta generazione) e la tabella delle classi (quarta).
import { describe, expect, it } from "vitest";
import { scriviU16, u16, type Byte } from "../src/core/binario.ts";
import { apriNarc } from "../src/core/narc.ts";
import { alzaPremi, alzaPremiQuinta, puntiPremi } from "../src/dati/premi.ts";
import { codiceDa, opzioniDa, PREDEFINITE, PREMI_SCELTE, VOLTE_PREMI } from "../src/random/opzioni.ts";
import { fintoNarc } from "./finta-rom.ts";

const SINNOH = [
  0, 0, 4, 4, 4, 4, 4, 8, 4, 8, 4, 8, 8, 8, 6, 12, 12, 12, 4, 8, 16, 16, 2, 16, 15, 15, 8, 20, 2, 8, 8, 30, 40, 40, 50, 50, 14, 16, 10, 15, 15, 12,
  4, 4, 1, 1, 8, 5, 12, 8, 8, 30, 6, 15, 15, 8, 8, 6, 6, 10, 5, 5, 30, 25, 30, 30, 30, 30, 30, 50,
];
/** Codice finto: istruzioni a caso, la tabella e altri dati dopo. */
function conTabella(tabella: Uint8Array, pos = 0x1234): Byte {
  const codice = Uint8Array.from({ length: 0x4000 }, (_, i) => (i * 37 + (i >> 5)) & 0xff);
  codice.set(tabella, pos);
  codice.fill(0xf7, pos + tabella.length, pos + tabella.length + 16);
  return codice;
}
const coppie = (premi: readonly number[]) => {
  const dati = new Uint8Array(premi.length * 4);
  premi.forEach((v, i) => { scriviU16(dati, i * 4, i); scriviU16(dati, i * 4 + 2, v); });
  return dati;
};

describe("soldi dalle lotte", () => {
  it("quinta generazione: cresce il premio di ogni allenatore, e nient'altro", () => {
    const schede = [0, 10, 30, 200].map((premio) => { const d = new Uint8Array(20).fill(7); d[17] = premio; return d; });
    const record = apriNarc(fintoNarc(schede));
    alzaPremiQuinta(record, 1.5);
    expect(record.file.map((f) => f[17])).toEqual([0, 15, 45, 255]);
    record.file.forEach((f) => expect([...f.subarray(0, 17), ...f.subarray(18, 20)].every((b) => b === 7)).toBe(true));
  });

  it("Sinnoh: trova la tabella delle classi, cambia quella e lascia stare il resto", () => {
    const prima = conTabella(Uint8Array.from(SINNOH));
    const dopo = alzaPremi(prima, 2)!;
    expect([...dopo.subarray(0x1234, 0x1234 + SINNOH.length)]).toEqual(SINNOH.map((v) => v * 2));
    dopo.forEach((b, i) => { if (i < 0x1234 || i >= 0x1234 + SINNOH.length) expect(b).toBe(prima[i]); });
    // Il messaggio della vincita ha cinque cifre: anche al livello 100, con la Monetamuleto, deve bastare.
    expect(Math.max(...alzaPremi(prima, 3)!.subarray(0x1234, 0x1234 + SINNOH.length)) * 4 * 100 * 2).toBeLessThan(100_000);
  });
  it("una classe con un premio diverso non ferma le altre", () => {
    const tabella = SINNOH.map((v, i) => (i === 47 ? 9 : v));
    expect(puntiPremi(conTabella(Uint8Array.from(tabella)))!.punti).toHaveLength(SINNOH.length);
  });

  it("Johto: la tabella ha il numero della classe prima di ogni premio, che non deve cambiare", () => {
    const premi = SINNOH.map((v, i) => (i === 31 ? 8 : v));
    // Dopo le prime trenta i numeri delle classi non sono più in fila.
    const classe = (i: number) => (i === 30 ? 100 : i);
    const tabella = coppie(premi);
    premi.forEach((_, i) => scriviU16(tabella, i * 4, classe(i)));
    const dopo = alzaPremi(conTabella(tabella), 2)!;
    premi.forEach((v, i) => expect([u16(dopo, 0x1234 + i * 4), u16(dopo, 0x1234 + i * 4 + 2)]).toEqual([classe(i), v * 2]));
    expect(u16(dopo, 0x1234 + premi.length * 4)).toBe(0xf7f7);
  });
  it("se la tabella manca, o ce ne sono due, non tocca niente", () => {
    expect(alzaPremi(conTabella(new Uint8Array(0)), 2)).toBeNull();
    const doppia = conTabella(Uint8Array.from(SINNOH));
    doppia.set(SINNOH, 0x3000);
    expect(alzaPremi(doppia, 2)).toBeNull();
  });

  it("sta nel codice solo quando è accesa, e solo dalla versione 7", () => {
    for (const premi of PREMI_SCELTE) {
      const codice = codiceDa({ ...PREDEFINITE, premi, seme: "PROVA" });
      expect(opzioniDa(codice)?.premi).toBe(premi);
      expect(/\.D\d\./.test(codice)).toBe(premi !== "normali");
    }
    expect(opzioniDa("P3.L2.E1.G0.W0.X0.A0.N0.R0.S0.D2.V6.PROVA")).toBeNull();
    expect(opzioniDa("P3.L2.E1.G0.W0.X0.A0.N0.R0.S0.D4.V7.PROVA")).toBeNull();
    expect(opzioniDa("P3.L2.E1.G0.W0.X0.D2")).toMatchObject({ seme: "D2", premi: "normali" });
    expect(Object.values(VOLTE_PREMI)).toEqual([...Object.values(VOLTE_PREMI)].sort((a, b) => a - b));
  });
});
