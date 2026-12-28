import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { LINGUE, nomeSfida, TESTI, testoVariante } from "../src/i18n/lingua.ts";
import { generaRom } from "../src/random/genera.ts";
import { TUTTI_I_PROFILI } from "../src/giochi/profili.ts";
import { codiceAttuale, codiceDa, COMODITA, MOTORE, opzioniDa, PREDEFINITE } from "../src/random/opzioni.ts";
import {
  conComodita, conUnTipo, nuovaSfida, NOMI_RICETTE, nuzlockeDi, primoGiorno, REGOLE_SFIDA, regoleDi, senzaComodita, settimanaDi,
  sfidaDelCodice, sfidaDi, TIPI_SFIDA, TRAGUARDI, TRAGUARDO_DI, ultimoGiorno, type Ricetta, type Voglia,
} from "../src/random/sfide.ts";
import { categoriaDi, conTappa, nomeDifficolta, nomePartita, tappaTraguardo, tappeDi, vinta } from "../src/ui/partite.ts";
import { PROFILI_QUARTA } from "../src/giochi/quarta.ts";
import { romQuarta } from "./dati-quarta.ts";

const CODICI = [
  // Già uscite: 21 e 28 dicembre 2026.
  "P3.L1.E1.G0.W0.X0.A0.N2.R0.S0.SETTIMANA1",
  "P5.L2.E1.G0.W0.X0.A0.N0.R0.S0.SETTIMANA2",
  "P3.L3.E1.G0.W10.X0.A0.N0.R0.S0.T9.V2.SETTIMANA3",
  "P6.L4.E1.G0.W10.X1.A0.N0.R0.S0.SETTIMANA4",
  "P3.L1.E1.G0.W0.X0.A0.N0.R0.S0.SETTIMANA5",
  "P3.L2.E1.G0.W0.X0.A0.N0.R0.S0.CAP.SETTIMANA6",
  "P3.L3.E1.G0.W10.X0.A0.N0.R0.S0.SETTIMANA7",
  "P6.L4.E1.G0.W10.X1.A0.N0.R0.S0.SETTIMANA8",
  "P3.L1.E1.G0.W0.X0.A0.N0.R0.S0.T13.V2.SETTIMANA9",
  "P3.L2.E1.G0.W0.X0.A0.N0.R0.S0.CSO.SETTIMANA10",
  "P5.L3.E1.G0.W10.X0.A0.N0.R0.S0.SETTIMANA11",
  "P6.L4.E1.G0.W10.X1.A0.N0.R0.S0.SETTIMANA12",
];
const VOGLIA: Voglia = { tipo: null, traguardo: null, tema: null };
const semi = (quanti: number) => Array.from({ length: quanti }, (_, i) => (i * 2654435761 >>> 0).toString(16).toUpperCase().padStart(8, "0"));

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
  it("dà sempre gli stessi codici e le stesse regole", () => {
    expect(CODICI.map((_, i) => sfidaDi(i + 1).codice)).toEqual(CODICI);
    const tutto = Array.from({ length: 120 }, (_, i) => sfidaDi(i + 1)).map((s) => [s.codice, s.tipo, s.ricetta, s.traguardo, ...s.varianti].join());
    expect(createHash("sha256").update(tutto.join("\n")).digest("hex").slice(0, 16)).toBe("69cfd6f834679d79");
    // Per queste è stato controllato che una soluzione esista.
    for (const n of [8, 20, 32, 44, 56]) expect(sfidaDi(n).codice).toBe(`P6.L4.E1.G0.W10.X1.A0.N0.R0.S0.SETTIMANA${n}`);
    for (let n = 1; n < 400; n++) {
      const { codice, opzioni, tipo } = sfidaDi(n);
      expect(opzioniDa(codice)).toEqual(opzioni);
      expect(categoriaDi(codice)).toBe(tipo === "impossibile" ? "personalizzata" : tipo);
      expect(opzioni).toMatchObject({ starter: "originali", regali: false });
      expect(sfidaDelCodice(codice)).toEqual(sfidaDi(n));
    }
  });
  it("sale di difficoltà e in un giro non si ripete, tranne quella impossibile", () => {
    const giro = Array.from({ length: 24 }, (_, i) => sfidaDi(i + 1));
    expect(giro.map((s) => TIPI_SFIDA.indexOf(s.tipo))).toEqual([0, 1, 2, 3, 0, 1, 2, 4, 0, 1, 2, 3, 0, 1, 2, 3, 0, 1, 2, 4, 0, 1, 2, 3]);
    expect(new Set(giro.map((s) => `${s.tipo} ${s.ricetta}`)).size).toBe(23);
    // Il tipo cambia ogni volta, anche al giro dopo.
    const temi = Array.from({ length: 24 * 3 }, (_, i) => sfidaDi(i + 1).opzioni.tema).filter((x) => x !== null);
    expect(new Set(temi.slice(0, 9)).size).toBe(9);
  });
  it("le due già uscite restano senza traguardo; poi più è difficile, più è lunga", () => {
    expect([1, 2, 3, 4, 5, 6, 8].map((n) => sfidaDi(n).traguardo)).toEqual([null, null, 8, "lega", 3, 5, "lega"]);
  });
});

describe("sfida al volo", () => {
  it("si riconosce dal solo codice, con le sue regole e il suo traguardo", () => {
    for (const seme of semi(3000)) {
      const s = nuovaSfida(VOGLIA, [], seme);
      expect(sfidaDelCodice(s.codice)).toEqual(s);
      expect(s.traguardo).toBe(TRAGUARDO_DI[s.tipo]);
      expect(s.tipo).not.toBe("impossibile");
      expect(s.settimana).toBeNull();
    }
  });
  it("quelle impossibili restano alla versione 6, che ha una soluzione; le altre usano l'ultima", () => {
    for (const tipo of TIPI_SFIDA) for (const seme of ["AAAA0001", "AAAA0002", "AAAA0003"]) {
      const { codice, opzioni } = nuovaSfida({ tipo, traguardo: null, tema: null }, [], seme);
      expect(opzioni.versione, codice).toBe(tipo === "impossibile" ? 6 : MOTORE);
      expect(codiceAttuale(codice), codice).toBe(true);
      expect(sfidaDelCodice(codice)?.tipo).toBe(tipo);
    }
  });

  it("rispetta quello che si chiede", () => {
    for (const tipo of TIPI_SFIDA) for (const traguardo of TRAGUARDI) for (const tema of [null, 15]) for (const seme of semi(12)) {
      const s = nuovaSfida({ tipo, traguardo, tema }, [], seme);
      expect(s).toMatchObject({ tipo, traguardo });
      // In Hardcore non ce n'è una con un solo tipo: la pagina lo blocca, e il resto della richiesta vale lo stesso.
      if (tema !== null) expect(s.opzioni.tema).toBe(conUnTipo(tipo) ? tema : null);
      expect(sfidaDelCodice(s.codice)).toEqual(s);
    }
    expect(TIPI_SFIDA.filter(conUnTipo)).toEqual(["facile", "normale", "difficile", "impossibile"]);
    for (const seme of semi(200)) expect(nuovaSfida({ ...VOGLIA, tema: 3 }, [], seme).opzioni.tema).toBe(3);
  });
  it("non ripropone le ultime viste, finché ce ne sono altre", () => {
    for (const tipo of TIPI_SFIDA) {
      let viste: Ricetta[] = [];
      for (const seme of semi(60)) {
        const { ricetta } = nuovaSfida({ ...VOGLIA, tipo }, viste.slice(0, 5), seme);
        expect(ricetta).not.toBe(viste[0]);
        viste = [ricetta, ...viste];
      }
      expect(new Set(viste).size).toBeGreaterThan(tipo === "impossibile" ? 1 : 3);
    }
  });
  it("tutte le ricette prima o poi escono, tranne quella chiesta apposta", () => {
    const uscite = new Set(semi(4000).map((seme) => nuovaSfida(VOGLIA, [], seme).ricetta));
    expect(NOMI_RICETTE.filter((r) => !uscite.has(r))).toEqual(["impossibile", "incubo"]);
  });
  // Il numero della ricetta è nel codice: se ne aggiungono altre solo in fondo. La versione dei generatori può salire.
  it("le ricette già uscite non cambiano mai", () => {
    expect([
      "P3.L1.E1.G0.W0.X0.A0.N2.R0.S0.SFIDA1101AAAAAAAA", "P3.L2.E1.G0.W0.X0.A3.N2.R0.S0.SFIDA2211AAAAAAAA",
      "P3.L3.E1.G0.W10.X0.A0.N0.R0.S0.CAP.SFIDA3320AAAAAAAA", "P5.L4.E1.G0.W10.X1.A0.N0.R0.S0.SFIDA4419AAAAAAAA",
      "P6.L4.E1.G0.W10.X1.A0.N0.R0.S0.T9.V2.SFIDA5422AAAAAAAA",
    ].map((codice) => sfidaDelCodice(codice)?.ricetta)).toEqual(["spesa", "folla", "rovescio", "selva", "incubo"]);
    const tutte = NOMI_RICETTE.flatMap((r, i) => TIPI_SFIDA.flatMap((tipo, t) => {
      const seme = semi(4000).find((x) => nuovaSfida({ ...VOGLIA, tipo }, [], x).ricetta === r);
      const s = seme && nuovaSfida({ ...VOGLIA, tipo, traguardo: 3 }, [], seme);
      return s ? [`${i + 1} ${t} ${r} ${s.varianti.join("+")} ${codiceDa({ ...s.opzioni, versione: s.opzioni.tema === null ? 1 : 2 }).replace(/\.T\d+/, ".T").replace(/SFIDA.*/, "")}`] : [];
    }));
    expect(createHash("sha256").update(tutte.join("\n")).digest("hex").slice(0, 16)).toBe("41371ef2a9dcd199");
  });
  it("quello che è già obbligatorio in Hardcore non si ripete tra le regole", () => {
    for (const seme of semi(800)) {
      const s = nuovaSfida(VOGLIA, [], seme);
      if (s.tipo === "hardcore") expect(s.varianti).not.toContain("nuzlocke");
      if (s.tipo === "hardcore" || s.varianti.includes("nuzlocke")) expect(s.varianti).not.toContain("limite");
    }
  });
});

describe("riconoscere una sfida", () => {
  it("vale solo se nessuno ha toccato le scelte", () => {
    const { codice, opzioni } = sfidaDi(4);
    expect(sfidaDelCodice(codice.replace(".SETT", ".V2.SETT"))?.settimana).toBe(4);
    for (const altro of [
      codiceDa({ ...opzioni, regali: true }), codice.replace("SETTIMANA4", "SETTIMANA2"), codice.replace("SETTIMANA4", "SETTIMANA04"),
      codice.replace("SETTIMANA4", "SETTIMANA"), codice.replace("SETTIMANA4", "ABC4"), "", "ciao",
    ]) expect(sfidaDelCodice(altro)).toBeNull();
    const volo = nuovaSfida({ ...VOGLIA, tipo: "facile", tema: 9 }, [], "0A1B2C3D");
    for (const altro of [
      codiceDa({ ...volo.opzioni, livelli: 10 }), codiceDa({ ...volo.opzioni, tema: null }), volo.codice.replace("SFIDA1", "SFIDA4"),
      volo.codice.replace("SFIDA1", "SFIDA6"), volo.codice.replace(/SFIDA11\d\d/, "SFIDA1199"), volo.codice.slice(0, -1),
    ]) expect(sfidaDelCodice(altro), altro).toBeNull();
    // Il vecchio link di prova finiva così: non è una sfida al volo.
    expect(sfidaDelCodice("P3.L1.E1.G0.W0.X0.A0.N0.R1.S1.SFIDA1")).toBeNull();
  });
  it("le Comodità si possono accendere senza uscirne", async () => {
    const platino = new Blob([romQuarta(PROFILI_QUARTA.find((p) => p.codice === "CPUI")!)]);
    for (const s of [sfidaDi(4), sfidaDi(9), sfidaDi(10), nuovaSfida({ ...VOGLIA, tema: 9 }, [], "0A1B2C3D")]) {
      const comoda = codiceDa(conComodita(s.opzioni, COMODITA));
      expect(comoda).not.toBe(s.codice);
      expect(senzaComodita(comoda)).toBe(s.codice);
      expect(sfidaDelCodice(comoda)).toMatchObject({ ricetta: s.ricetta, settimana: s.settimana, traguardo: s.traguardo, codice: comoda });
      expect(regoleDi(comoda)).toEqual(regoleDi(s.codice));
      expect(codiceDa(conComodita(opzioniDa(comoda)!, []))).toBe(s.codice);
      // E i Pokémon restano davvero gli stessi.
      const [prima, dopo] = await Promise.all([s.codice, comoda].map(async (codice) => {
        const { riepilogo: { zone, lotte } } = await generaRom(platino, opzioniDa(codice)!);
        return JSON.stringify([zone, lotte.squadre]);
      }));
      expect(dopo).toBe(prima);
    }
  });
  it("ricorda le regole da seguire solo in quella partita", () => {
    expect(regoleDi(sfidaDi(4).codice)).toEqual(["strumenti"]);
    expect(regoleDi(sfidaDi(7).codice)).toEqual(["nuzlocke", "arcobaleno"]);
    expect(regoleDi(sfidaDi(1).codice)).toEqual([]);
    expect(regoleDi(sfidaDi(5).codice.replace("R0", "R1"))).toEqual([]);
    expect(regoleDi("")).toEqual([]);
    // Hardcore compresa: lì la Nuzlocke fa già parte della difficoltà.
    const quando = (valore: string) => Array.from({ length: 24 }, (_, i) => i + 1).filter((n) => nuzlockeDi(sfidaDi(n).codice) === valore);
    expect(quando("si")).toEqual([4, 7, 12, 13, 14, 16, 19, 24]);
    expect(nuzlockeDi(codiceDa({ ...sfidaDi(4).opzioni, seme: "ALTRO" }))).toBe("chiedi");
    // Quella impossibile si riprova finché si trova la soluzione.
    expect(quando("no")).toEqual([8, 20]);
    expect(nomeDifficolta(TESTI.it, sfidaDi(8).codice)).toBe("Impossibile");
  });
  it("dà il nome alla partita, finché chi gioca non ne sceglie uno", () => {
    const { codice } = sfidaDi(2);
    expect(nomePartita(TESTI.it, { nome: "", codice })).toBe("Settimana 2");
    expect(nomePartita(TESTI.en, { nome: " ", codice })).toBe("Week 2");
    expect(nomePartita(TESTI.it, { nome: "Seria", codice })).toBe("Seria");
    const volo = nuovaSfida({ tipo: "normale", traguardo: null, tema: 9 }, ["tipoNuzlocke"], "0A1B2C3D");
    expect(nomePartita(TESTI.it, { nome: "", codice: volo.codice })).toBe("Un tipo fisso: Fuoco");
  });
  it("ogni sfida ha nome e spiegazioni in tutte le lingue", () => {
    for (const lingua of LINGUE) {
      const testi = TESTI[lingua];
      expect(Object.keys(testi.sfide.ricette)).toEqual(NOMI_RICETTE);
      expect(new Set(Object.values(testi.sfide.ricette)).size).toBe(NOMI_RICETTE.length);
      for (const s of [...Array.from({ length: 24 }, (_, i) => sfidaDi(i + 1)), ...semi(400).map((seme) => nuovaSfida(VOGLIA, [], seme))]) {
        const scritte = [nomeSfida(testi, s), ...s.varianti.flatMap((v) => Object.values(testoVariante(testi, v, s.opzioni.tema)))];
        for (const x of scritte) expect(x).toMatch(/^[^{}]+$/);
        if (s.opzioni.tema !== null) expect(scritte.join()).toContain(testi.tipi[s.opzioni.tema]);
      }
      expect(REGOLE_SFIDA.every((r) => testi.sfide.varianti[r].testo)).toBe(true);
    }
  });
});

describe("traguardo", () => {
  const partita = (gioco: string, codice: string, tappa = "") => ({ gioco, codice, tappa, esito: "inCorso" as const });
  const attesi: Record<string, string[]> = {
    ADAE: ["Marzia", "Fannie", "Corrado", "Camilla"], CPUI: ["Fannie", "Omar", "Corrado", "Camilla"], IPKI: ["Chiara", "Furio", "Sandra", "Lance"],
    IRBI: ["Artemisio", "Rafan", "Aristide e Iris", "Ghecis"], IRAI: ["Artemisio", "Rafan", "Aristide e Iris", "Ghecis"], IREI: ["Artemisio", "Rafan", "Ciprian", "Iris"],
  };
  it("in ogni gioco corrisponde a un boss del viaggio, sempre più avanti", () => {
    for (const { codice } of TUTTI_I_PROFILI) {
      const posti = TRAGUARDI.map((t) => tappeDi(codice).indexOf(tappaTraguardo(codice, t)));
      expect(posti.every((x) => x >= 0), codice).toBe(true);
      expect(posti, codice).toEqual([...posti].sort((a, b) => a - b));
    }
    expect(Object.fromEntries(Object.keys(attesi).map((g) => [g, TRAGUARDI.map((t) => tappaTraguardo(g, t))]))).toEqual(attesi);
  });
  it("arrivarci chiude la sfida; prima no, e in una partita normale non succede niente", () => {
    const { codice } = nuovaSfida({ ...VOGLIA, tipo: "facile" }, [], "0A1B2C3D");
    expect(conTappa(partita("IREI", codice), "Velia")).toEqual({ tappa: "Velia", esito: "inCorso" });
    expect(conTappa(partita("IREI", codice), "Artemisio")).toEqual({ tappa: "Artemisio", esito: "finita" });
    expect(conTappa({ ...partita("IREI", codice), esito: "daIniziare" as never }, "Komor").esito).toBe("inCorso");
    expect(conTappa({ ...partita("IREI", codice), esito: "abbandonata" as never }, "Artemisio").esito).toBe("abbandonata");
    expect(vinta(partita("IREI", codice, "Komor"))).toBe(false);
    expect(vinta(partita("IREI", codice, "Rafan"))).toBe(true);
    const libera = codiceDa({ ...PREDEFINITE, seme: "ABC" });
    expect(conTappa(partita("IREI", libera), "Artemisio").esito).toBe("inCorso");
    // Le prime due settimane non avevano un traguardo.
    expect(conTappa(partita("IREI", sfidaDi(1).codice), "Artemisio").esito).toBe("inCorso");
  });
});
