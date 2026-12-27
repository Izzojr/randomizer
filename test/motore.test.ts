// Che cosa deve restare vero nel tempo: i codici già condivisi e gli errori spiegati a chi gioca.
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { codiceErrore, ErroreRom } from "../src/core/errori.ts";
import { TESTI } from "../src/i18n/lingua.ts";
import { PROFILI_JOHTO } from "../src/giochi/johto.ts";
import { PROFILI_QUARTA } from "../src/giochi/quarta.ts";
import { generaRom } from "../src/random/genera.ts";
import { codiceDa, MOTORE, motoreDi, opzioniDa, PREDEFINITE } from "../src/random/opzioni.ts";
import { romDiGioco } from "./dati-finti.ts";
import { romJohto } from "./dati-johto.ts";
import { romQuarta } from "./dati-quarta.ts";

const ROM = {
  "Nero 2": () => romDiGioco(),
  Platino: () => romQuarta(PROFILI_QUARTA.find((p) => p.codice === "CPUI")!),
  HeartGold: () => romJohto(PROFILI_JOHTO.find((p) => p.codice === "IPKI")!),
};
const NORMALE = "P3.L2.E1.G0.W0.X0.A0.N0.R0.S0.CODICE";
const DIFFICILE = "P4.L3.E1.G1.W20.X0.A0.N1.R0.S0.CODICE";
const UN_TIPO = "P3.L2.E1.G0.W0.X0.A0.N0.R0.S0.T9.V2.CODICE";

/** Impronta di ciò che si incontra in quella partita: specie e livelli di selvatici e allenatori. */
async function impronta(gioco: keyof typeof ROM, codice: string) {
  const { riepilogo: { zone, lotte } } = await generaRom(new Blob([ROM[gioco]()]), opzioniDa(codice)!);
  return createHash("sha256").update(JSON.stringify([zone, lotte.squadre.map((s) => s.pokemon)])).digest("hex").slice(0, 16);
}

describe("codici già condivisi", () => {
  // Se questo test fallisce, le partite con i codici vecchi sono cambiate. Se è voluto,
  // aumenta MOTORE (o MOTORE_TIPO) in `src/random/opzioni.ts` e aggiorna le impronte.
  it.each([
    ["Nero 2", NORMALE, "dced2a8da0a205bf"], ["Nero 2", DIFFICILE, "aae2b6025076151c"], ["Platino", NORMALE, "a0f7619851024baf"],
    ["Platino", DIFFICILE, "14b180756111a391"], ["HeartGold", NORMALE, "bbfe3ca982d2e1c4"], ["HeartGold", DIFFICILE, "9c224499ef882e0a"],
    ["Nero 2", UN_TIPO, "4b94c6c8a06a51c2"], ["Platino", UN_TIPO, "f7d7afe831a2f1f4"], ["HeartGold", UN_TIPO, "8989e00d2e79f1ae"],
  ] as const)("%s, %s: sempre la stessa partita", async (gioco, codice, attesa) => {
    expect(await impronta(gioco, codice)).toBe(attesa);
  });

  it("un codice dice da quale versione viene; i primi non lo dicevano", () => {
    expect(motoreDi(NORMALE)).toBe(1);
    expect(motoreDi("P3.L2.E1.G0.W0.X0.S3-1-4-7.V12.SEME")).toBe(12);
    expect(opzioniDa("P3.L2.E1.G0.W0.X0.S3-1-4-7.V12.SEME")).toMatchObject({ starterScelti: [1, 4, 7], seme: "SEME" });
    expect(motoreDi(codiceDa({ ...PREDEFINITE, seme: "V9" }))).toBe(MOTORE);
  });
});

describe("avanzamento ed errori", () => {
  it("la creazione dice a che punto è, senza mai tornare indietro", async () => {
    const parti: number[] = [];
    await generaRom(new Blob([romDiGioco()]), opzioniDa(NORMALE)!, (p) => parti.push(p));
    expect(parti.length).toBeGreaterThan(5);
    expect(parti).toEqual([...parti].sort((a, b) => a - b));
    expect(parti.every((p) => p > 0 && p < 1)).toBe(true);
  });

  it("riconosce il file perso e la memoria finita", () => {
    expect(codiceErrore(new DOMException("The requested file could not be read", "NotReadableError"))).toBe("file_perso");
    expect(codiceErrore(new RangeError("Array buffer allocation failed"))).toBe("memoria");
    expect(codiceErrore(new RangeError("Out of memory"))).toBe("memoria");
    expect(codiceErrore(new ErroreRom("narc_non_valido", "prova"))).toBe("narc_non_valido");
    for (const strano of [new TypeError("x is undefined"), null, "testo"]) expect(codiceErrore(strano)).toBe("sconosciuto");
    for (const testi of Object.values(TESTI)) expect(testi.errori).toMatchObject({ file_perso: expect.any(String), memoria: expect.any(String) });
  });
});
