// Scelte che dipendono da altre: bloccarne una è giusto solo se non cambia davvero niente, e non bloccarla solo se cambia qualcosa.
import { describe, expect, it } from "vitest";
import { PROFILI_QUARTA } from "../src/giochi/quarta.ts";
import { TESTI } from "../src/i18n/lingua.ts";
import { generaRom } from "../src/random/genera.ts";
import { AGGIUNTE_SCELTE, codiceDa, DIFFICOLTA, ferme, LEGGENDARI_SCELTE, LIVELLI, LIVELLI_LOTTE, opzioniDa, PREDEFINITE, pulisci, type Opzioni } from "../src/random/opzioni.ts";
import { romDiGioco } from "./dati-finti.ts";
import { romQuarta } from "./dati-quarta.ts";

const o = (altre: Partial<Opzioni>): Opzioni => ({ ...PREDEFINITE, seme: "PROVA", ...altre });
const ROM = { "Nero 2": new Blob([romDiGioco()]), Platino: new Blob([romQuarta(PROFILI_QUARTA.find((p) => p.codice === "CPUI")!)]) };
/** Il gioco creato, byte per byte. */
async function crea(rom: Blob, opzioni: Opzioni) {
  return Buffer.from(await (await generaRom(rom, opzioni)).rom.arrayBuffer());
}

describe("scelte bloccate da altre", () => {
  it("sono queste", () => {
    expect(LIVELLI.flatMap((percorsi) => LIVELLI_LOTTE.map((lotte) => `${percorsi}${lotte} ${ferme({ percorsi, lotte }).join("+")}`)).filter((x) => x.length > 3)).toEqual([
      "10 aggiunte+leggendari+tema", "11 tema", "12 tema", "13 tema", "14 tema", "20 aggiunte+tema", "21 tema", "22 tema", "23 tema", "24 tema",
      "30 aggiunte", "40 aggiunte", "50 aggiunte", "60 aggiunte",
    ]);
  });
  it.each(Object.keys(ROM) as (keyof typeof ROM)[])("%s: quelle bloccate non cambiano neanche un byte", async (gioco) => {
    const prove = [
      ...AGGIUNTE_SCELTE.map((aggiunte) => o({ percorsi: 3, lotte: 0, aggiunte })),
      ...LEGGENDARI_SCELTE.map((leggendari) => o({ percorsi: 1, lotte: 0, leggendari })),
    ];
    for (const prova of prove) {
      expect(pulisci(prova)).not.toHaveProperty("aggiunte", prova.aggiunte === PREDEFINITE.aggiunte ? "mai" : prova.aggiunte);
      expect((await crea(ROM[gioco], prova)).equals(await crea(ROM[gioco], pulisci(prova))), codiceDa(prova)).toBe(true);
    }
  }, 30_000);
  it("quelle sbloccate invece servono", async () => {
    const diverse = async (a: Partial<Opzioni>, b: Partial<Opzioni>) => !(await crea(ROM["Nero 2"], o(a))).equals(await crea(ROM["Nero 2"], o(b)));
    expect(await diverse({ percorsi: 3, lotte: 2, aggiunte: "due" }, { percorsi: 3, lotte: 2 })).toBe(true);
    expect(await diverse({ percorsi: 3, tema: 9 }, { percorsi: 3 })).toBe(true);
  });
  it("il codice dice solo ciò che succede; il resto non si tocca", () => {
    const tutto = o({ percorsi: 1, lotte: 0, aggiunte: "due", tema: 9, livelli: 20, extra: ["mn", "box"] });
    expect(pulisci(tutto)).toEqual({ ...tutto, aggiunte: PREDEFINITE.aggiunte, tema: null });
    for (const quale of Object.values(DIFFICOLTA)) expect(pulisci(o(quale))).toEqual(o(quale));
    // I codici vecchi con scelte senza effetto restano validi.
    const vecchio = "P1.L0.E1.G0.W0.X0.A3.N0.R0.S0.T9.V2.VECCHIO";
    expect(opzioniDa(vecchio)).toMatchObject({ aggiunte: "due", tema: 9 });
  });
  it("la pagina spiega sempre il perché", () => {
    for (const testi of Object.values(TESTI)) for (const nome of ["aggiunte", "leggendari", "tema"] as const) expect(testi.bloccate[nome]).toContain("🔒");
  });
});
