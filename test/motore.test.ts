// Che cosa deve restare vero nel tempo: i codici già condivisi e gli errori spiegati a chi gioca.
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { codiceErrore, ErroreRom } from "../src/core/errori.ts";
import { TESTI } from "../src/i18n/lingua.ts";
import { PROFILI_JOHTO } from "../src/giochi/johto.ts";
import { PROFILI_QUARTA } from "../src/giochi/quarta.ts";
import { generaRom } from "../src/random/genera.ts";
import { codiceAttuale, codiceDa, MOTORE, motoreDi, opzioniDa, PREDEFINITE } from "../src/random/opzioni.ts";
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
/** Le stesse partite con i generatori della versione 3. */
const terza = (codice: string) => codice.replace(/(\.V2)?\.CODICE$/, ".V3.CODICE");

/** La versione 4 cambia solo i negozi: i Pokémon sono quelli della 3. */
const quarta = (codice: string) => terza(codice).replace(".V3.", ".V4.");

/** Dalla 5 chi all'inizio ha una mossa traditrice cede il posto. */
const quinta = (codice: string) => terza(codice).replace(".V3.", ".V5.");

/** Dalla 6 le prime zone cambiano di più tra una partita e l'altra e in Hardcore l'inizio è meno tranquillo. */
const sesta = (codice: string) => terza(codice).replace(".V3.", ".V6.");
/** Dalla 7 boss e rivali sono più duri, in Difficile e soprattutto in Hardcore. */
const settima = (codice: string) => terza(codice).replace(".V3.", ".V7.");
/** La 8 è la 7 con gli avversari allenati anche nei giochi veri: dove quel pezzo non c'è, come qui, i Pokémon sono gli stessi. */
const ottava = (codice: string) => terza(codice).replace(".V3.", ".V8.");
/** La 9 è la 8 con gli avversari allenati anche in Nero, Bianco e seguiti. */
const nona = (codice: string) => terza(codice).replace(".V3.", ".V9.");
/** Dalla 10 i boss della Hardcore sono ancora più duri; le altre difficoltà restano quelle della 7. */
const decima = (codice: string) => terza(codice).replace(".V3.", ".V10.");
const HARDCORE = "P6.L4.E1.G0.W10.X1.A0.N0.R0.S0.CODICE";

/** Impronta di ciò che si incontra in quella partita: specie e livelli di selvatici e allenatori. */
async function impronta(gioco: keyof typeof ROM, codice: string) {
  const { riepilogo: { zone, lotte } } = await generaRom(new Blob([ROM[gioco]()]), opzioniDa(codice)!);
  return createHash("sha256").update(JSON.stringify([zone, lotte.squadre.map((s) => s.pokemon)])).digest("hex").slice(0, 16);
}

describe("codici già condivisi", () => {
  // Se questo test fallisce, le partite con i codici vecchi sono cambiate. Se è voluto, le novità vanno dietro una
  // versione nuova (MOTORE in `src/random/opzioni.ts`), con le sue impronte: quelle già scritte qui restano.
  it.each([
    ["Nero 2", NORMALE, "dced2a8da0a205bf"], ["Nero 2", DIFFICILE, "aae2b6025076151c"], ["Platino", NORMALE, "a0f7619851024baf"],
    ["Platino", DIFFICILE, "14b180756111a391"], ["HeartGold", NORMALE, "bbfe3ca982d2e1c4"], ["HeartGold", DIFFICILE, "9c224499ef882e0a"],
    ["Nero 2", UN_TIPO, "4b94c6c8a06a51c2"], ["Platino", UN_TIPO, "f7d7afe831a2f1f4"], ["HeartGold", UN_TIPO, "8989e00d2e79f1ae"],
    ["Nero 2", terza(NORMALE), "694a835f3f608161"], ["Nero 2", terza(DIFFICILE), "1f13d6916adbf337"], ["Platino", terza(NORMALE), "9c801cdd1e777305"],
    ["Platino", terza(DIFFICILE), "5a906880a53de61e"], ["HeartGold", terza(NORMALE), "8fb847738f9fc0c6"], ["HeartGold", terza(DIFFICILE), "45d6280d9868f2e6"],
    ["Nero 2", terza(UN_TIPO), "b8d0668ea2837dd3"], ["Platino", terza(UN_TIPO), "037515c7105c4b70"], ["HeartGold", terza(UN_TIPO), "076aac6678adfd44"],
  ] as const)("%s, %s: sempre la stessa partita", async (gioco, codice, attesa) => {
    expect(await impronta(gioco, codice)).toBe(attesa);
  });

  it.each([
    ["Nero 2", DIFFICILE, "1f13d6916adbf337"], ["Platino", NORMALE, "9c801cdd1e777305"], ["HeartGold", UN_TIPO, "076aac6678adfd44"],
  ] as const)("%s, %s: con la versione 4 cambiano i negozi e non i Pokémon", async (gioco, codice, attesa) => {
    expect(await impronta(gioco, quarta(codice))).toBe(attesa);
  });

  it.each([
    ["Nero 2", quinta(NORMALE), "694a835f3f608161"], ["Nero 2", quinta(DIFFICILE), "1f13d6916adbf337"], ["Platino", quinta(NORMALE), "b4e4a9349ec0bcf2"], ["Platino", quinta(DIFFICILE), "b24a036d4b29e535"],
    ["HeartGold", quinta(NORMALE), "6fffee8b5bbf5f7c"], ["HeartGold", quinta(DIFFICILE), "7458197a69ac6eec"], ["HeartGold", quinta(UN_TIPO), "e9562b8d59aef629"],
  ] as const)("%s, %s: anche la versione 5 dà sempre la stessa partita", async (gioco, codice, attesa) => {
    expect(await impronta(gioco, codice)).toBe(attesa);
  });

  it("la pagina sa ancora rifare i codici di prima, tranne i primi con un solo tipo", () => {
    for (const c of [NORMALE, DIFFICILE, UN_TIPO, terza(NORMALE), terza(UN_TIPO), quarta(NORMALE), quarta(UN_TIPO), quinta(NORMALE), quinta(UN_TIPO), sesta(NORMALE), sesta(UN_TIPO), settima(NORMALE), settima(UN_TIPO), ottava(NORMALE), ottava(UN_TIPO), nona(NORMALE), nona(UN_TIPO), decima(NORMALE), decima(UN_TIPO)]) expect(codiceAttuale(c), c).toBe(true);
    for (const c of [UN_TIPO.replace(".V2", ""), terza(NORMALE).replace("V3", "V11")]) expect(codiceAttuale(c), c).toBe(false);
  });

  it.each([
    ["Nero 2", sesta(NORMALE), "79b75b6e41fd34b1"], ["Nero 2", sesta(HARDCORE).replace("N0", "N1"), "f9198b7603f3c7d9"], ["Platino", sesta(NORMALE), "de2472566409a331"], ["Platino", sesta(DIFFICILE), "80dc0e8db3eac15e"],
    ["HeartGold", sesta(NORMALE), "6347d8d3becfc24d"], ["HeartGold", sesta(HARDCORE), "fc810435784e6a83"], ["HeartGold", sesta(UN_TIPO), "fa30524211344a4f"],
    ["Nero 2", sesta(HARDCORE).replace("N0", "N1").replace(".V6", ".CL.V6"), "f9198b7603f3c7d9"], ["HeartGold", sesta(HARDCORE).replace(".V6", ".CL.V6"), "69125e17e41fc979"],
  ] as const)("%s, %s: anche la versione 6 dà sempre la stessa partita", async (gioco, codice, attesa) => {
    expect(await impronta(gioco, codice)).toBe(attesa);
  });

  it.each([
    ["Nero 2", settima(NORMALE), "79b75b6e41fd34b1"], ["Platino", settima(NORMALE), "de2472566409a331"], ["HeartGold", settima(NORMALE), "6347d8d3becfc24d"],
  ] as const)("%s, %s: la versione 7 non cambia la Normale", async (gioco, codice, attesa) => {
    expect(await impronta(gioco, codice)).toBe(attesa);
  });

  it.each([
    ["Nero 2", settima(DIFFICILE), "e10def362ce11e81"], ["Nero 2", settima(HARDCORE).replace("N0", "N1"), "f0046b32a9fafb4e"], ["Nero 2", settima(HARDCORE).replace("N0", "N1").replace(".V7", ".CL.V7"), "f0046b32a9fafb4e"],
    ["Platino", settima(DIFFICILE), "1323bd5e5e8307ae"], ["Platino", settima(HARDCORE), "8af367e803cd6e1f"], ["HeartGold", settima(HARDCORE), "7c029ff124f9574d"], ["HeartGold", settima(HARDCORE).replace(".V7", ".CL.V7"), "b29830b37cb311da"],
  ] as const)("%s, %s: anche la versione 7 dà sempre la stessa partita", async (gioco, codice, attesa) => {
    expect(await impronta(gioco, codice)).toBe(attesa);
  });

  it.each([
    ["Nero 2", ottava(NORMALE), "79b75b6e41fd34b1"], ["Nero 2", ottava(HARDCORE).replace("N0", "N1"), "f0046b32a9fafb4e"], ["Platino", ottava(HARDCORE), "8af367e803cd6e1f"],
    ["Platino", ottava(DIFFICILE), "1323bd5e5e8307ae"], ["HeartGold", ottava(NORMALE), "6347d8d3becfc24d"], ["HeartGold", ottava(HARDCORE).replace(".V8", ".CL.V8"), "b29830b37cb311da"],
  ] as const)("%s, %s: la versione 8 ha gli stessi Pokémon della 7", async (gioco, codice, attesa) => {
    expect(await impronta(gioco, codice)).toBe(attesa);
  });

  it.each([
    ["Nero 2", nona(NORMALE), "79b75b6e41fd34b1"], ["Nero 2", nona(HARDCORE).replace("N0", "N1"), "f0046b32a9fafb4e"], ["Platino", nona(HARDCORE), "8af367e803cd6e1f"],
    ["HeartGold", nona(HARDCORE).replace(".V9", ".CL.V9"), "b29830b37cb311da"],
  ] as const)("%s, %s: anche la versione 9", async (gioco, codice, attesa) => {
    expect(await impronta(gioco, codice)).toBe(attesa);
  });

  it.each([
    ["Nero 2", decima(NORMALE), "79b75b6e41fd34b1"], ["Platino", decima(DIFFICILE), "1323bd5e5e8307ae"], ["HeartGold", decima(NORMALE), "6347d8d3becfc24d"],
    ["Nero 2", decima(HARDCORE).replace("N0", "N1"), "f0046b32a9fafb4e"], ["Platino", decima(HARDCORE), "aa1be3173a5d252e"], ["HeartGold", decima(HARDCORE).replace(".V10", ".CL.V10"), "7d9fdff9743d35c8"],
  ] as const)("%s, %s: la versione 10 cambia solo la Hardcore", async (gioco, codice, attesa) => {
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
