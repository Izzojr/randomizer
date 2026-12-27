import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { TUTTI_I_PROFILI } from "../src/giochi/profili.ts";
import { TESTI } from "../src/i18n/lingua.ts";
import { codiceDa, DIFFICOLTA, PREDEFINITE, type Difficolta } from "../src/random/opzioni.ts";
import {
  chiaveDi, classifica, leggiDiario, linkRacconto, LUNGHEZZA_NOTE, nuovaPartita, racconto, riassumi, scriviDiario, SFIDE_MASSIME, tappeDi, unisci,
  type Partita,
} from "../src/ui/partite.ts";

const codice = (d: Difficolta, seme: string) => codiceDa({ ...PREDEFINITE, ...DIFFICOLTA[d], seme });
const partita = (gioco: string, d: Difficolta, seme: string, altro: Partial<Partita> = {}): Partita => (
  { ...nuovaPartita(gioco, codice(d, seme), 1000), ...altro });

describe("diario", () => {
  it("si salva e si rilegge uguale, per tutti i giochi", () => {
    const partite = TUTTI_I_PROFILI.map((p, i) => partita(p.codice, "hardcore", `S${i}`, {
      creata: 9000 - i, esito: "persa", tappa: tappeDi(p.codice)[1]!, voto: "dura", note: "Però! 😅", sfide: [{ amico: "Marco", risultato: "vinta" }],
    }));
    expect(new Set(partite.map((p) => p.gioco.slice(0, 3))).size).toBe(9);
    expect(leggiDiario(scriviDiario(partite))).toEqual(partite);
  });
  it("scarta ciò che non è un diario e aggiusta i campi strani", () => {
    for (const testo of ["", "null", "[]", "{}", "ciao", '{"partite":3}']) expect(leggiDiario(testo)).toBeNull();
    const buona = partita("IREI", "facile", "A");
    const strane = [null, 4, {}, { ...buona, gioco: "XXXX" }, { ...buona, codice: "<b>" }, {
      ...buona, esito: "boh", tappa: "Pippo", voto: 3, note: "x".repeat(5000), creata: "ieri", cambiata: Infinity,
      sfide: [null, { amico: 5, risultato: "?" }, ...Array(50).fill({ amico: "y".repeat(99), risultato: "pari" })],
    }];
    const [sola, ...altre] = leggiDiario(JSON.stringify({ partite: strane }))!;
    expect(altre).toEqual([]);
    expect(sola).toMatchObject({ ...buona, creata: 0, cambiata: 0, note: "x".repeat(LUNGHEZZA_NOTE), sfide: expect.any(Array) });
    expect(sola!.sfide).toHaveLength(SFIDE_MASSIME);
    expect(sola!.sfide.slice(0, 2)).toEqual([{ amico: "", risultato: "aperta" }, { amico: "", risultato: "aperta" }]);
  });
  it("unendo due copie non conta due volte la stessa partita e tiene l'ultima modifica", () => {
    const [vecchia, nuova] = [partita("IREI", "facile", "A"), partita("IREI", "facile", "A", { cambiata: 5000, esito: "finita" })];
    const altra = partita("IREE", "facile", "A", { creata: 2000 });
    expect(unisci([vecchia], [nuova, altra])).toEqual([altra, nuova]);
    expect(unisci([nuova], [vecchia])).toEqual([nuova]);
    expect(chiaveDi(altra)).not.toBe(chiaveDi(nuova));
  });
  it("conta partite create, finite e perse per difficoltà e per gioco", () => {
    const { totale, difficolta, giochi } = riassumi([
      partita("IREI", "hardcore", "A", { esito: "persa" }), partita("IREE", "hardcore", "B", { esito: "finita" }), partita("CPUI", "facile", "C"),
      { ...partita("CPUI", "facile", "D"), codice: codiceDa({ ...PREDEFINITE, percorsi: 5, seme: "D" }) },
    ]);
    expect(totale).toEqual({ create: 4, finite: 1, perse: 1 });
    expect(Object.fromEntries(difficolta)).toEqual({
      facile: { create: 1, finite: 0, perse: 0 }, normale: { create: 0, finite: 0, perse: 0 }, difficile: { create: 0, finite: 0, perse: 0 },
      hardcore: { create: 2, finite: 1, perse: 1 }, personalizzata: { create: 1, finite: 0, perse: 0 },
    });
    expect(giochi).toEqual([["IRE", 2], ["CPU", 2]]);
  });
  it("tiene i conti delle sfide amico per amico", () => {
    expect(classifica([
      partita("IREI", "facile", "A", { sfide: [{ amico: "Marco", risultato: "vinta" }, { amico: "Lea", risultato: "pari" }] }),
      partita("IREI", "facile", "B", { sfide: [{ amico: " marco ", risultato: "persa" }, { amico: "", risultato: "aperta" }] }),
    ])).toEqual([
      ["Marco", { aperta: 0, vinta: 1, persa: 1, pari: 0 }], ["Lea", { aperta: 0, vinta: 0, persa: 0, pari: 1 }], ["", { aperta: 1, vinta: 0, persa: 0, pari: 0 }],
    ]);
  });
  it("il racconto dice ciò che serve per regolare il gioco, senza i nomi degli amici", () => {
    const p = partita("IREI", "hardcore", "A", { esito: "persa", tappa: "Komor", voto: "facile", note: "Velia & co #1", sfide: [{ amico: "Marco", risultato: "vinta" }] });
    expect(racconto(p, TESTI.it).split("\n")).toEqual([
      "Gioco: Nero 2 (IREI)", "Difficoltà scelta: Hardcore Nuzlocke", `Codice: ${p.codice}`, "Com'è andata: Persa 💀", "Ultimo boss battuto: Komor",
      "La difficoltà: Più facile di quanto promesso", "", "Velia & co #1",
    ]);
    expect(racconto(p, TESTI.en)).toContain("Last boss beaten: Cheren");
    const link = new URL(linkRacconto("https://github.com/tizio/progetto", p, TESTI.it));
    expect(link.origin + link.pathname).toBe("https://github.com/tizio/progetto/issues/new");
    expect(link.searchParams.get("racconto")).toBe(racconto(p, TESTI.it));
    expect(link.href).not.toContain("Marco");
    // Il modulo pubblico deve avere il campo che la pagina riempie.
    expect(readFileSync(`.github/ISSUE_TEMPLATE/${link.searchParams.get("template")}`, "utf8")).toContain("id: racconto");
  });
});
