import { describe, expect, it } from "vitest";
import { TESTI } from "../src/i18n/lingua.ts";
import { codiceDa, opzioniDa } from "../src/random/opzioni.ts";
import { nuzlockeDi, primoGiorno, regoleDi, settimanaDelCodice, settimanaDi, sfidaDi, ultimoGiorno } from "../src/random/settimana.ts";
import { categoriaDi, nomeDifficolta, nomePartita } from "../src/ui/partite.ts";

const CODICI = [
  "P3.L1.E1.G0.W0.X0.A0.N2.R0.S0.SETTIMANA1",
  "P5.L2.E1.G0.W0.X0.A0.N0.R0.S0.SETTIMANA2",
  "P3.L3.E1.G0.W10.X0.A0.N2.R0.S0.SETTIMANA3",
  "P6.L4.E1.G0.W10.X1.A0.N0.R0.S0.SETTIMANA4",
  "P3.L1.E1.G0.W0.X0.A0.N0.R0.S0.SETTIMANA5",
  "P3.L2.E1.G0.W20.X0.A0.N0.R0.S0.SETTIMANA6",
  "P3.L3.E1.G0.W10.X0.A0.N0.R0.S0.SETTIMANA7",
  "P6.L4.E1.G0.W10.X1.A0.N0.R0.S0.SETTIMANA8",
  "P3.L1.E1.G0.W0.X0.A0.N0.R0.S0.SETTIMANA9",
  "P3.L2.E1.G0.W0.X0.A0.N0.R0.S0.SETTIMANA10",
  "P5.L3.E1.G0.W10.X0.A0.N0.R0.S0.SETTIMANA11",
  "P5.L4.E1.G0.W10.X1.A0.N0.R0.S0.SETTIMANA12",
  "P3.L1.E1.G0.W0.X0.A0.N2.R0.S0.SETTIMANA13",
];

describe("sfida della settimana", () => {
  it("comincia ogni lunedì, secondo il calendario di chi guarda", () => {
    const il = (anno: number, mese: number, giorno: number, ora = 12) => settimanaDi(new Date(anno, mese - 1, giorno, ora));
    expect([il(2026, 12, 21, 0), il(2026, 12, 27, 23), il(2026, 12, 28, 0), il(2027, 1, 3, 23), il(2027, 1, 4, 0)]).toEqual([1, 1, 2, 2, 3]);
    // Un anno intero, cambi dell'ora compresi: ogni settimana dura sette giorni.
    const giorni = Array.from({ length: 52 * 7 }, (_, i) => settimanaDi(new Date(2026, 11, 21 + i, 1)));
    expect(giorni).toEqual(giorni.map((_, i) => Math.floor(i / 7) + 1));
    expect(il(2020, 1, 1)).toBe(1);
  });
  it("va da lunedì a domenica", () => {
    expect([1, 2, 60].map((n) => primoGiorno(n).getUTCDay())).toEqual([1, 1, 1]);
    expect(primoGiorno(2).toISOString().slice(0, 10)).toBe("2026-12-28");
    expect([1, 2, 60].map((n) => ultimoGiorno(n).getUTCDay())).toEqual([0, 0, 0]);
    expect(ultimoGiorno(1).toISOString().slice(0, 10)).toBe("2026-12-27");
  });
  // Questi codici non devono cambiare mai: chi ha una versione vecchia della pagina giocherebbe un'altra sfida.
  it("dà sempre gli stessi codici", () => {
    expect(Array.from({ length: 13 }, (_, i) => sfidaDi(i + 1).codice)).toEqual(CODICI);
    expect(Array.from({ length: 12 }, (_, i) => sfidaDi(i + 1).varianti.join("+"))).toEqual([
      "negozi", "imprevedibili", "negozi", "strumenti", "tre", "livelli", "strumenti", "tre+limite+strumenti",
      "nuzlocke", "tre", "imprevedibili", "imprevedibili+strumenti",
    ]);
    for (let n = 1; n < 400; n++) {
      const { codice, opzioni } = sfidaDi(n);
      expect(opzioniDa(codice)).toEqual(opzioni);
      expect(categoriaDi(codice)).toBe(sfidaDi(n).impossibile ? "personalizzata" : sfidaDi(n).difficolta);
      expect(opzioni).toMatchObject({ starter: "originali", regali: false });
      expect(settimanaDelCodice(codice)).toBe(n);
    }
  });
  it("riconosce una sfida solo se nessuno ha toccato le scelte", () => {
    const { codice, opzioni } = sfidaDi(3);
    expect(settimanaDelCodice(codice.replace(".SETT", ".V2.SETT"))).toBe(3);
    for (const altro of [
      codiceDa({ ...opzioni, regali: true }), codice.replace("SETTIMANA3", "SETTIMANA2"), codice.replace("SETTIMANA3", "SETTIMANA03"),
      codice.replace("SETTIMANA3", "SETTIMANA"), codice.replace("SETTIMANA3", "ABC3"), "", "ciao",
    ]) expect(settimanaDelCodice(altro)).toBeNull();
  });
  it("in un giro non ripete mai la stessa combinazione", () => {
    const giro = Array.from({ length: 12 }, (_, i) => sfidaDi(i + 1));
    expect(new Set(giro.map((s) => [s.difficolta, ...s.varianti].join())).size).toBe(12);
  });
  it("ricorda le regole da seguire solo in quella partita", () => {
    expect(regoleDi(sfidaDi(12).codice)).toEqual(["strumenti"]);
    expect(regoleDi(sfidaDi(9).codice)).toEqual(["nuzlocke"]);
    expect(regoleDi(sfidaDi(5).codice)).toEqual(["tre"]);
    expect(regoleDi(sfidaDi(1).codice)).toEqual([]);
    expect(regoleDi(sfidaDi(5).codice.replace("R0", "R1"))).toEqual([]);
    expect(regoleDi("")).toEqual([]);
    // Hardcore compresa: lì la Nuzlocke fa già parte della difficoltà.
    const quando = (valore: string) => Array.from({ length: 12 }, (_, i) => i + 1).filter((n) => nuzlockeDi(sfidaDi(n).codice) === valore);
    expect(quando("si")).toEqual([4, 9, 12]);
    expect(nuzlockeDi(codiceDa({ ...sfidaDi(4).opzioni, seme: "ALTRO" }))).toBe("chiedi");
    // Quella impossibile si riprova finché si trova la soluzione.
    expect(quando("no")).toEqual([8]);
    expect(nomeDifficolta(TESTI.it, sfidaDi(8).codice)).toBe("Impossibile");
  });
  it("dà il nome alla partita, finché chi gioca non ne sceglie uno", () => {
    const { codice } = sfidaDi(2);
    expect(nomePartita(TESTI.it, { nome: "", codice })).toBe("Settimana 2");
    expect(nomePartita(TESTI.en, { nome: " ", codice })).toBe("Week 2");
    expect(nomePartita(TESTI.it, { nome: "Seria", codice })).toBe("Seria");
  });
});
