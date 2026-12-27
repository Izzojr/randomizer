import { describe, expect, it } from "vitest";
import { leggiSalvataggio } from "../src/dati/salvataggio.ts";
import type { Atlante } from "../src/random/atlante.ts";
import { codiceDa, PREDEFINITE } from "../src/random/opzioni.ts";
import { avvisi, cerca, conSalvataggio, conteggio, diChi, doveSiTrova, famigliaDi, presaIn, prossimoBoss, SEMPRE_CON_STRUMENTO } from "../src/ui/compagno.ts";
import { chiaveDi, leggiDiario, nuovaPartita, riassumi, ricomincia, scriviDiario, unisci, type Cattura, type Partita } from "../src/ui/partite.ts";
import { TESTI } from "../src/i18n/lingua.ts";
import { salvataggioFinto, type PokemonFinto } from "./finto-salvataggio.ts";

const codice = (seme: string) => codiceDa({ ...PREDEFINITE, seme });
const partita = (gioco: string, seme: string, altro: Partial<Partita> = {}): Partita => ({ ...nuovaPartita(gioco, codice(seme), 1000), ...altro });
const cattura = (altro: Partial<Cattura>): Cattura => ({ id: "m1", specie: 1, soprannome: "", luogo: 10, origine: "zona", stato: "box", livello: 0, ...altro });

// Due famiglie da due (1-2 e 3-4) più una specie sola (5).
const atlante: Atlante = {
  versione: 1, tappe: [{ nome: "Komor", livello: 13 }, { nome: "Velia", livello: 18 }, { nome: "Artemisio", livello: 0 }, { nome: "Camelia", livello: 30 }], boss: [],
  luoghi: [
    { nome: "Percorso 19", zona: 10, numeri: [60], tappa: 0, speciale: null, chi: [[1, 2, 4, 0], [5, 3, 3, 1]] },
    { nome: "Grotta", zona: 20, numeri: [61, 62], tappa: 1, speciale: null, chi: [[1, 10, 12, 0], [3, 10, 14, 2]] },
    { nome: "Vetta", zona: 30, numeri: [70], tappa: -1, speciale: null, chi: [[4, 50, 55, 0]] },
  ],
  nomi: ["", "Larvitar", "Pupitar", "Flabébé", "Mr. Mime", "Ho-Oh"], tipi: [[], [5], [5], [0], [13], [9]], famiglia: [0, 1, 1, 3, 3, 5],
  evoluzioni: [[1, 2, 4, 30], [3, 4, 19, 221], [3, 4, 20, 221]], strumenti: { 221: "Roccia di Re" }, mosse: {}, vendita: [], starter: [3, 5, 2], regali: [],
};
const letto = (gioco: string, allenatore: number, pokemon: PokemonFinto[]) => leggiSalvataggio(salvataggioFinto(gioco, { allenatore, nome: "Anna", pokemon }))!;

describe("Pokémon nel salvataggio", () => {
  it.each(["ADA", "CPU", "IPG", "IRB", "IRE"])("legge squadra, Box e allenatore: %s", (gioco) => {
    const { allenatore, pokemon } = letto(gioco, 0xdeadbeef, [
      { id: 0x12345678, specie: 25, livello: 37, luogo: 60, preso: 4, nome: "Lampo" },
      { id: 0x9e3779b9, specie: 1, livello: 12, luogo: 61, preso: 10 },
      { id: 0xffffffff, specie: 494, box: 0 }, { id: 0x00ff00ff, specie: 151, box: 17, daUovo: true }, { id: 77, specie: 3, box: 1, uovo: true },
    ]);
    expect(allenatore).toEqual({ numero: 0xdeadbeef, nome: "Anna" });
    expect(pokemon.map((p) => [p.id, p.specie, p.livello, p.inSquadra])).toEqual([
      [0x12345678, 25, 37, true], [0x9e3779b9, 1, 12, true], [0xffffffff, 494, 0, false], [0x00ff00ff, 151, 0, false]]);
    expect(pokemon[0]).toMatchObject({ soprannome: "Lampo", luogo: 60, livelloPreso: 4, daUovo: false });
    expect(pokemon[1]!.soprannome).toBe("");
    expect(pokemon[3]!.daUovo).toBe(true);
  });
  it("legge ognuno dei 32 ordini possibili e salta i posti rovinati", () => {
    const tutti = Array.from({ length: 32 }, (_, i) => ({ id: (i << 13) + i + 1, specie: i + 1, luogo: 100 + i, box: i >> 3 }));
    for (const gioco of ["CPU", "IRE"]) expect(letto(gioco, 1, tutti).pokemon.map((p) => [p.specie, p.luogo])).toEqual(tutti.map((p) => [p.specie, p.luogo]));
    const dati = salvataggioFinto("IRE", { pokemon: [{ id: 5, specie: 7, box: 0 }, { id: 6, specie: 8, box: 0 }] });
    dati[0x400 + 40]! ^= 1;
    expect(leggiSalvataggio(dati)!.pokemon.map((p) => p.specie)).toEqual([8]);
  });
});

describe("una partita alla volta", () => {
  it("catture, nomi e tentativi restano separati, anche con lo stesso gioco", () => {
    const [a, b] = [partita("IREI", "AAAA", { nome: "Seria", catture: [cattura({})] }), partita("IREI", "BBBB")];
    const c = partita("CPUI", "AAAA", { catture: [cattura({ specie: 5 })] });
    const riletto = leggiDiario(scriviDiario([a, b, c]))!;
    expect(new Set(riletto.map(chiaveDi)).size).toBe(3);
    expect(riletto.map((p) => [p.nome, p.catture.length])).toEqual([["Seria", 1], ["", 0], ["", 1]]);
    // La copia di un altro dispositivo porta con sé anche le catture, e vale quella cambiata per ultima.
    const dopo = { ...a, cambiata: 5000, catture: [cattura({}), cattura({ id: "m2", luogo: 20 })] };
    expect(unisci([a, b], [dopo, c]).find((p) => chiaveDi(p) === chiaveDi(a))!.catture).toHaveLength(2);
    expect(unisci([dopo], [a])[0]!.catture).toHaveLength(2);
  });
  it("ricominciare chiude la volta prima senza perderla", () => {
    const p = partita("IREI", "AAAA", {
      esito: "persa", tappa: "Komor", allenatore: { numero: 7, nome: "Anna" }, catture: [cattura({ stato: "caduto" })], nome: "Seria", nuzlocke: "si",
      sfide: [{ amico: "Marco", risultato: "aperta" }],
    });
    const seconda = { ...p, ...ricomincia(p, 9000) };
    expect(seconda).toMatchObject({ esito: "daIniziare", tappa: "", catture: [], allenatore: null, nome: "Seria", nuzlocke: "si" });
    expect(seconda.sfide).toEqual(p.sfide);
    expect(seconda.tentativi).toEqual([expect.objectContaining({ esito: "persa", tappa: "Komor", chiuso: 9000, catture: p.catture })]);
    const terza = { ...seconda, ...ricomincia({ ...seconda, esito: "inCorso" }, 9500) };
    expect(terza.tentativi.map((t) => t.esito)).toEqual(["persa", "lasciata"]);
    expect(leggiDiario(scriviDiario([terza]))).toEqual([terza]);
    // Una ROM sola, ma due volte: persa la prima, finita la terza.
    expect(riassumi([{ ...terza, esito: "finita" }]).totale).toEqual({ create: 1, finite: 1, perse: 1 });
  });
  it("riconosce di chi è un salvataggio", () => {
    const p = partita("IREI", "AAAA", { allenatore: { numero: 1, nome: "Anna" }, tentativi: [{ ...partita("IREI", "x"), allenatore: { numero: 3, nome: "" }, chiuso: 1 }] });
    const altra = partita("IREI", "BBBB", { allenatore: { numero: 2, nome: "Anna" } });
    const altroGioco = partita("CPUI", "AAAA", { allenatore: { numero: 9, nome: "Anna" } });
    const chi = (numero: number, x = p) => diChi(x, [p, altra, altroGioco], { allenatore: { numero, nome: "" } });
    expect([chi(1).come, chi(2).come, chi(3).come, chi(9).come]).toEqual(["suo", "altra", "vecchio", "nuovo"]);
    expect(chi(2)).toEqual({ come: "altra", partita: altra });
    expect(chi(3)).toEqual({ come: "vecchio", tentativo: 1 });
    // Alla prima lettura va bene qualsiasi numero che non sia già di un'altra partita.
    expect([chi(5, { ...p, allenatore: null }).come, chi(2, { ...p, allenatore: null }).come]).toEqual(["suo", "altra"]);
  });
  it("i diari di prima valgono ancora e i dati strani non passano", () => {
    const { nome, nuzlocke, allenatore, catture, mostraTutto, tentativi, ...vecchia } = partita("IREI", "AAAA");
    expect([nome, nuzlocke, allenatore, catture, mostraTutto, tentativi]).toHaveLength(6);
    expect(leggiDiario(JSON.stringify({ partite: [vecchia] }))![0]).toEqual(partita("IREI", "AAAA"));
    const strana = {
      ...vecchia, nome: 5, nuzlocke: "forse", allenatore: { numero: -1 }, mostraTutto: "si", tentativi: [null, { esito: "boh", catture: "x" }],
      catture: [cattura({}), cattura({}), { id: "<b>" }, null, cattura({ id: "m3", specie: 9999 }), { ...cattura({ id: "m4" }), stato: "x", livello: 900, luogo: "a", origine: 3 }],
    };
    const [pulita] = leggiDiario(JSON.stringify({ partite: [strana] }))!;
    expect(pulita).toMatchObject({ nome: "", nuzlocke: "chiedi", allenatore: null, mostraTutto: false });
    expect(pulita!.catture).toEqual([cattura({}), cattura({ id: "m4", stato: "squadra", livello: 0, luogo: -1 })]);
    expect(pulita!.tentativi.map((t) => [t.esito, t.catture])).toEqual([["daIniziare", []], ["daIniziare", []]]);
  });
});

describe("regole della Nuzlocke", () => {
  it("dice il livello massimo del prossimo boss", () => {
    expect(prossimoBoss({ tappa: "" }, atlante)).toEqual({ tappa: 0, nome: "Komor", livello: 13 });
    expect(prossimoBoss({ tappa: "Velia" }, atlante)).toMatchObject({ nome: "Camelia", livello: 30 });
    expect(prossimoBoss({ tappa: "Camelia" }, atlante)).toBeNull();
  });
  it("avvisa per zona già usata e doppioni; starter e regali non usano la zona", () => {
    const starter = cattura({ id: "m1", specie: 3, origine: "starter" });
    const prima = cattura({ id: "m2", specie: 1 });
    const nuova = { id: "m9", specie: 2, luogo: 10, origine: "zona" as const };
    expect(avvisi([starter], atlante, { ...nuova, specie: 5 })).toEqual({ giaPresa: null, doppione: null });
    expect(avvisi([starter, prima], atlante, nuova)).toEqual({ giaPresa: prima, doppione: prima });
    expect(avvisi([starter, prima], atlante, { ...nuova, luogo: 20 })).toEqual({ giaPresa: null, doppione: prima });
    expect(avvisi([starter, prima], atlante, { ...nuova, specie: 5, origine: "regalo" })).toEqual({ giaPresa: null, doppione: null });
    // Un incontro mancato usa la zona, ma quel Pokémon non lo si ha.
    const mancato = cattura({ id: "m3", specie: 1, stato: "mancato" });
    expect(avvisi([mancato], atlante, nuova)).toEqual({ giaPresa: mancato, doppione: null });
    expect(presaIn([starter], 10)).toBeUndefined();
    expect(presaIn([starter, mancato], 10)).toBe(mancato);
    expect(conteggio([starter, prima, mancato, cattura({ id: "m4", luogo: 20, stato: "caduto" })])).toEqual({ vivi: 2, caduti: 1, zone: 2 });
  });
});

describe("Pokémon dal salvataggio alla partita", () => {
  const leggi = (catture: Cattura[], pokemon: PokemonFinto[]) => conSalvataggio(catture, letto("IRE", 1, pokemon).pokemon, atlante);
  it("riconosce zona, starter e regali", () => {
    const catture = leggi([], [
      { id: 1, specie: 4, livello: 9, luogo: 99, preso: 5 }, { id: 2, specie: 2, livello: 31, luogo: 60, preso: 3, nome: "Sasso" },
      { id: 3, specie: 3, luogo: 62, preso: 12, box: 0 }, { id: 4, specie: 5, luogo: 62, preso: 20, box: 0 }, { id: 5, specie: 1, luogo: 60, preso: 1, daUovo: true, box: 1 },
    ]);
    expect(catture.map((c) => [c.id, c.origine, c.luogo, c.stato, c.livello])).toEqual([
      ["s1", "starter", -1, "squadra", 9], ["s2", "zona", 10, "squadra", 31], ["s3", "zona", 20, "box", 0], ["s4", "regalo", 20, "box", 0], ["s5", "regalo", 10, "box", 0]]);
    expect(catture[1]!.soprannome).toBe("Sasso");
  });
  it("aggiorna chi c'era già, senza doppi e senza riportare in vita nessuno", () => {
    const aMano = [cattura({ id: "m1", specie: 1, luogo: 10, soprannome: "Rocky" }), cattura({ id: "m2", specie: 3, luogo: 20, stato: "mancato" })];
    const prima = leggi(aMano, [{ id: 8, specie: 1, livello: 7, luogo: 60, preso: 3 }]);
    expect(prima.map((c) => [c.id, c.soprannome, c.stato])).toEqual([["s8", "Rocky", "squadra"], ["m2", "", "mancato"]]);
    const dopo = leggi(prima.map((c) => (c.id === "s8" ? { ...c, stato: "caduto" as const } : c)), [{ id: 8, specie: 2, luogo: 60, preso: 3, box: 0 }]);
    expect(dopo[0]).toMatchObject({ id: "s8", specie: 2, stato: "caduto", livello: 7, soprannome: "Rocky" });
    // Chi non è più nel salvataggio, per esempio perché liberato, resta scritto ma non in squadra.
    expect(leggi(prima, [])[0]).toMatchObject({ id: "s8", stato: "box" });
  });
  it("mette la squadra nell'ordine del gioco", () => {
    const due = leggi([], [{ id: 2, specie: 1, luogo: 60, preso: 3 }, { id: 1, specie: 5, luogo: 60, preso: 3 }]);
    expect(leggi(due, [{ id: 1, specie: 5 }, { id: 2, specie: 1 }]).map((c) => c.id)).toEqual(["s1", "s2"]);
  });
});

describe("ricerca", () => {
  it("trova un nome senza badare ad accenti, maiuscole e segni", () => {
    expect(cerca(atlante, "flabe")).toEqual([3]);
    expect(cerca(atlante, "HOOH")).toEqual([5]);
    expect(cerca(atlante, "itar")).toEqual([1, 2]);
    expect([cerca(atlante, "  "), cerca(atlante, "zzz")]).toEqual([[], []]);
  });
  it("dice dove si trova, in ordine di viaggio, e come evolve", () => {
    expect(doveSiTrova(atlante, 1).map((r) => [r.luogo.nome, r.minimo, r.massimo])).toEqual([["Percorso 19", 2, 4], ["Grotta", 10, 12]]);
    expect(doveSiTrova(atlante, 3)).toMatchObject([{ acqua: true, raro: false }]);
    expect(famigliaDi(atlante, 2)).toEqual([{ da: 1, a: 2, metodo: 4, valore: 30 }]);
    // Di giorno e di notte con lo stesso strumento: per chi gioca è una regola sola.
    expect(famigliaDi(atlante, 4)).toEqual([{ da: 3, a: 4, metodo: SEMPRE_CON_STRUMENTO, valore: 221 }]);
  });
  it("sa dire in ogni lingua come si evolve, qualunque sia il metodo", () => {
    for (const { partita: { evolve } } of Object.values(TESTI)) {
      for (const metodo of [...Array.from({ length: 27 }, (_, i) => i + 1), SEMPRE_CON_STRUMENTO, "altro"]) {
        expect([metodo, typeof (evolve as Record<string, string>)[metodo]]).toEqual([metodo, "string"]);
      }
    }
  });
});
