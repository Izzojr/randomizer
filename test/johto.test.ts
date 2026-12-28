import { describe, expect, it } from "vitest";
import { scriviU32, u16, u32, uguali, type Byte } from "../src/core/binario.ts";
import { apriBlz } from "../src/core/compressione.ts";
import { leggiCodice } from "../src/core/codice.ts";
import { apriNarc } from "../src/core/narc.ts";
import { apriRom, idDi, leggiFile } from "../src/core/nds.ts";
import { idFile, voceOverlay } from "../src/core/overlay.ts";
import { postiSquadra } from "../src/dati/allenatori.ts";
import { apriArchivi } from "../src/dati/archivi.ts";
import { LEGGENDARI, leggiSpecie, nuota, SOLO_ACQUA } from "../src/dati/specie.ts";
import { leggiTestoQuarta } from "../src/dati/testo-quarta.ts";
import { riconosci, type SpecialiJohto } from "../src/giochi/profili.ts";
import { PROFILI_JOHTO } from "../src/giochi/johto.ts";
import { generaRom } from "../src/random/genera.ts";
import { opzioniDa } from "../src/random/opzioni.ts";
import { testoBoss, testoRiepilogo } from "../src/random/riepilogo.ts";
import { cifraQuarta } from "./dati-quarta.ts";
import { mtDi, PRIMA_PALESTRA, romJohto, SCHERMATA, TANA, TESTI_PALESTRA, VERSI } from "./dati-johto.ts";
import { esegui, type Partita } from "./storia-quarta.ts";

const profilo = (codice: string) => PROFILI_JOHTO.find((p) => p.codice === codice)!;
const [ORO, ARGENTO] = [profilo("IPKI"), profilo("IPGE")];
const CODICI = {
  facile: "P3.L1.E1.G0.W0.X0.SEME", normale: "P4.L2.E1.G0.W0.X0.R1.SEME",
  difficile: "P5.L3.E1.G0.W10.X1.SEME", hardcore: "P6.L4.E1.G0.W10.X1.A0.N0.R1.S1.SEME",
};
const genera = async (p: typeof ORO, codice: string, rom = romJohto(p)) => {
  const originale = new Blob([rom]);
  return { originale, ...await generaRom(originale, opzioniDa(codice)!) };
};
/** La partita Hardcore richiede qualche secondo: si crea una volta sola. */
let pronta: ReturnType<typeof genera> | undefined;
const hardcore = () => (pronta ??= genera(ORO, CODICI.hardcore));
const archivio = async (blob: Blob, percorso: string) => {
  const rom = await apriRom(blob);
  return apriNarc(await leggiFile(rom, idDi(rom, percorso)));
};
const codiceDi = async (blob: Blob) => leggiCodice(await apriRom(blob));

describe("profili di HeartGold e SoulSilver", () => {
  it("ogni versione ha il suo codice e si riconosce", async () => {
    expect(new Set(PROFILI_JOHTO.map((p) => p.codice)).size).toBe(14);
    for (const p of [ORO, ARGENTO]) expect(riconosci(await apriRom(new Blob([romJohto(p)])))).toBe(p);
  });
  it("ogni zona del viaggio compare una volta sola e ogni boss ha una tappa", () => {
    const zone = ORO.tappe.flatMap((t) => t.luoghi.flat());
    expect(new Set(zone).size).toBe(zone.length);
    expect(zone.some((z) => ORO.zone.inutili.includes(z) || z >= ORO.zone.quante)).toBe(false);
    // Tutte le altre sono nell'elenco di quelle che non servono.
    expect([...zone, ...ORO.zone.inutili].sort((a, b) => a - b)).toEqual(Array.from({ length: ORO.zone.quante }, (_, i) => i));
    const boss = ORO.tappe.flatMap((t) => [...t.boss.flat(), ...t.altri ?? []]);
    expect(new Set(boss).size).toBe(boss.length);
    expect(boss.every((b) => ORO.limiti.boss.includes(b))).toBe(true);
  });
});

it("andata e ritorno non cambiano un byte, codice compreso", async () => {
  const rom = await apriRom(new Blob([romJohto(ORO)]));
  for (const [id, dati] of (await apriArchivi(rom, ORO)).salva()) expect(uguali(dati, await leggiFile(rom, id))).toBe(true);
  expect((await leggiCodice(rom)).compresso).toBe(true);
});

describe("ROM create", () => {
  it.each(Object.entries(CODICI))("%s: dati validi, il resto com'era", async (nome, codice) => {
    const { originale, rom, riepilogo } = await (nome === "hardcore" ? hardcore() : genera(nome === "facile" ? ARGENTO : ORO, codice));
    const p = nome === "facile" ? ARGENTO : ORO;
    const { record, squadre, evoluzioni } = await apriArchivi(await apriRom(rom), p);
    record.file.forEach((scheda, id) => {
      for (const pos of postiSquadra(scheda, squadre.file[id]!)) {
        const [livello, specie] = [squadre.file[id]![pos + 2]!, u16(squadre.file[id]!, pos + 4)];
        expect(livello >= 1 && livello <= 100 && specie >= 1 && specie <= 493).toBe(true);
      }
    });
    // Niente scambi, e niente luoghi di Sinnoh: qui non ci sono.
    expect(evoluzioni.file.some((e) => [0, 6, 12, 18, 24, 30, 36].some((pos) => [5, 6, 7].includes(u16(e, pos))))).toBe(false);
    const evolute = await archivio(rom, p.archivi.evoluzioni);
    expect(evolute.file.some((e) => [0, 6, 12, 18, 24, 30, 36].some((pos) => u16(e, pos) >= 24))).toBe(false);
    const [prima, dopo] = [await archivio(originale, p.archivi.selvatici), await archivio(rom, p.archivi.selvatici)];
    expect(dopo.file.every((z, i) => z.length === 196 && uguali(z.subarray(0, 8), prima.file[i]!.subarray(0, 8)))).toBe(true);
    expect(ORO.zone.inutili.every((z) => uguali(dopo.file[z]!, prima.file[z]!))).toBe(true);
    expect(uguali(dopo.file[1]!, prima.file[1]!)).toBe(false);
    dopo.file.forEach((z, i) => {
      for (let pos = 20; pos < 196; pos += 2) {
        if (pos >= 100 && pos < 188 && (pos - 100) % 4 === 0) continue; // livelli
        const [vecchia, nuova] = [u16(prima.file[i]!, pos), u16(z, pos)];
        expect(nuova <= 493 && (nuova === 0) === (vecchia === 0)).toBe(true);
      }
    });
    expect(riepilogo.regali).toHaveLength(codice.includes(".R1.") ? 4 : 0);
    expect([riepilogo.starterAssenti, riepilogo.nomiVecchi, riepilogo.specialiOriginali, riepilogo.negoziAssenti]).toEqual([false, false, false, false]);
  }, 60_000);

  it("chi ha sesso e abilità obbligati li perde solo se cambia Pokémon", async () => {
    const { originale, rom } = await hardcore();
    const [prima, dopo] = [await archivio(originale, ORO.archivi.squadre), await archivio(rom, ORO.archivi.squadre)];
    for (let id = 5; id < 700; id += 5) {
      const uguale = u16(prima.file[id]!, 4) === u16(dopo.file[id]!, 4);
      expect(dopo.file[id]![1]).toBe(uguale ? 0x21 : 0);
    }
  });

  it("il codice torna alla stessa lunghezza: cambiano solo negozi e starter", async () => {
    const { originale, rom, riepilogo } = await hardcore();
    const [a, b] = [await codiceDi(originale), await codiceDi(rom)];
    expect([b.lungo, b.inizio, b.dati.length, b.compresso]).toEqual([a.lungo, a.inizio, a.dati.length, true]);
    const diversi = [...a.dati.keys()].filter((i) => a.dati[i] !== b.dati[i]);
    expect(diversi.length).toBeGreaterThan(20);
    expect(Math.min(...diversi)).toBeGreaterThan(0xfc000);
    expect([0, 4, 8].map((k) => u32(b.dati, 0xfd000 + k))).toEqual(riepilogo.starter);
    expect(riepilogo.venditaEvoluzioni.map((v) => v.negozio)).toEqual(["johto4", "johto5"]);
    expect(riepilogo.negozi).toHaveLength(13);
  });

  it("se il codice non ci sta, starter e negozi restano originali e il resto si crea", async () => {
    const { originale, rom, riepilogo } = await genera(ORO, "P3.L1.E1.G0.W0.X0.N2.R1.S1.SEME", romJohto(ORO, { margine: 0 }));
    expect([riepilogo.starter, riepilogo.starterAssenti, riepilogo.negoziAssenti]).toEqual([null, true, true]);
    expect(riepilogo.regali).toHaveLength(4);
    expect(uguali((await codiceDi(originale)).dati, (await codiceDi(rom)).dati)).toBe(true);
    for (const percorso of [ORO.negozi.strumenti]) {
      const [prima, dopo] = [await archivio(originale, percorso), await archivio(rom, percorso)];
      expect(dopo.file.every((f, i) => uguali(f, prima.file[i]!))).toBe(true);
    }
    const [testi, script] = [await archivio(rom, ORO.archivi.testi), await archivio(rom, ORO.script)];
    expect(leggiTestoQuarta(testi.file[ORO.starter.testo]!)[1]).toContain("SPECIE 152");
    expect(u16(script.file[1]!, 8)).toBe(152);
  }, 30_000);

  it("con la versione 4 ogni negozio è pieno; se il codice non ci sta, tornano quelli semplici", async () => {
    const codice = "P3.L2.E1.G0.W0.X0.A0.N2.R0.S0.V4.SEME";
    const { riepilogo } = await genera(ORO, codice);
    expect([riepilogo.negoziAssenti, riepilogo.negozi.length]).toEqual([false, 30]);
    const testo = testoRiepilogo(riepilogo);
    for (const t of ["Azalina (solo MT)\n", "Ebanopoli (solo MT)\n", "Fiorpescopoli\n  100₽: "]) expect(testo).toContain(t);
    expect(testo + testoRiepilogo(riepilogo, "en")).not.toMatch(/undefined|null|NaN|\{|johto\d/);
    const stretto = (await genera(ORO, codice, romJohto(ORO, { margine: 0 }))).riepilogo;
    expect(stretto.negozi.length).toBeLessThan(30);
    expect(stretto.zone).toEqual(riepilogo.zone);
  }, 30_000);

  it("le istruzioni nominano luoghi, alberi e negozi di Johto", async () => {
    const { riepilogo } = await hardcore();
    const testo = testoRiepilogo(riepilogo);
    for (const t of ["FINO A: VALERIO", "FINO A: ROSSO", "Alberi da colpire con Bottintesta (Luogo ", "Zona Safari, tutte le aree: ", "gara di cattura: ",
      "Centro Commerciale di Fiordoropoli", "Fiorpescopoli\n  100₽: ", "INCONTRI SPECIALI\n", "I TUOI POKÉMON INIZIALI: Specie "]) expect(testo).toContain(t);
    expect(testo).not.toMatch(/undefined|null|NaN|\{|miele|Feebas/);
    const inglese = testoRiepilogo(riepilogo, "en");
    for (const t of ["FALKNER", "Headbutt trees (Luogo ", "Goldenrod Dept. Store"]) expect(inglese).toContain(t);
    expect(inglese + testoBoss(riepilogo) + testoBoss(riepilogo, "en")).not.toMatch(/undefined|null|NaN|\{/);
  });
});

describe("incontri speciali di Johto", () => {
  it("alberi, Zona Safari e gara cambiano con le stesse regole", async () => {
    const { originale, rom } = await genera(ORO, CODICI.normale);
    const { alberi, safari, gara } = ORO.speciali as SpecialiJohto;
    const dati = await apriArchivi(await apriRom(originale), ORO);
    const specie = leggiSpecie(dati.statistiche, dati.evoluzioni);
    const buono = (id: number, vecchio: number) => id >= 1 && id <= 493 && id !== vecchio && !LEGGENDARI.has(id);
    const [a, b] = [await archivio(originale, alberi), await archivio(rom, alberi)];
    a.file.forEach((prima, m) => {
      const dopo = b.file[m]!;
      if (prima.length === 4) return expect(dopo).toEqual(prima);
      for (let i = 0; i < 12; i++) {
        const [vecchio, nuovo] = [u16(prima, 4 + i * 4), u16(dopo, 4 + i * 4)];
        expect(buono(nuovo, vecchio) && !SOLO_ACQUA.has(nuovo)).toBe(true);
      }
      expect(dopo.subarray(52)).toEqual(prima.subarray(52)); // voci vuote e posizioni degli alberi
    });
    // Le mappe vicine hanno ancora gli stessi alberi.
    expect(uguali(b.file[1]!, b.file[4]!)).toBe(true);
    const [s, t] = [await archivio(originale, safari), await archivio(rom, safari)];
    s.file.forEach((prima, area) => {
      const dopo = t.file[area]!;
      expect(uguali(prima.subarray(0, 8), dopo.subarray(0, 8))).toBe(true);
      expect(buono(u16(dopo, 8), u16(prima, 8))).toBe(true);
      expect(uguali(prima.subarray(8 + 36 * 4, 8 + 36 * 4 + 8), dopo.subarray(8 + 36 * 4, 8 + 36 * 4 + 8))).toBe(true); // condizioni
      const surf = 8 + 36 * 4 + 8;
      expect(nuota(specie[u16(dopo, surf)]!)).toBe(true);
    });
    const leggiGara = async (x: Blob): Promise<Byte> => { const r = await apriRom(x); return leggiFile(r, idDi(r, gara)); };
    const [g, h] = [await leggiGara(originale), await leggiGara(rom)];
    for (let i = 0; i < 40; i++) {
      expect(buono(u16(h, i * 8), u16(g, i * 8))).toBe(true);
      expect(h.subarray(i * 8 + 2, i * 8 + 8)).toEqual(g.subarray(i * 8 + 2, i * 8 + 8));
    }
  }, 30_000);
  it("se gli alberi non sono uno per mappa resta tutto originale", async () => {
    const { riepilogo } = await genera(ORO, CODICI.facile, romJohto(ORO, { alberi: [new Uint8Array(4)] }));
    expect(riepilogo.specialiOriginali).toBe(true);
    expect(testoRiepilogo(riepilogo)).toContain("nella Zona Safari e nella gara di cattura restano originali");
  }, 30_000);
});

describe("starter e regali di Johto", () => {
  it("schermata, frasi, script e rivale seguono la scelta", async () => {
    const { rom } = await genera(ORO, "P1.L0.E0.G0.W0.X0.S3-1-133-390.SEME");
    const letta = await apriRom(rom);
    const overlay = apriBlz(await leggiFile(letta, idFile((await voceOverlay(letta, SCHERMATA)).voce)));
    expect([0, 4, 8].map((k) => u32(overlay, VERSI + k))).toEqual([1, 133, 390]);
    const [testi, script] = [await archivio(rom, ORO.archivi.testi), await archivio(rom, ORO.script)];
    const righe = leggiTestoQuarta(testi.file[ORO.starter.testo]!);
    expect([righe[0], righe[7], righe[8]]).toEqual(["Ecco", "Quale", "Fine"]);
    [1, 133, 390, 1, 133, 390].forEach((s, i) => expect(righe[i + 1]).toContain(`SPECIE ${s}`));
    expect(righe[1]).toContain("Vuoi questo Pokémon?");
    for (let i = 1; i <= 6; i++) expect([8, 21].map((pos) => u16(script.file[i]!, pos))).toEqual([1, 133]);
    const { squadre } = await apriArchivi(letta, ORO);
    expect([495, 496, 497].map((id) => u16(squadre.file[id]!, 4))).toEqual([1, 133, 390]);
  }, 30_000);

  it("quattro regali, e Sandra lo dà dovunque dia la sua MT", async () => {
    const { rom, riepilogo } = await hardcore();
    expect(riepilogo.regali.map((r) => r.tappa)).toEqual(["Raffaello", "Angelo", "Jasmine", "Sandra"]);
    const [script, testi] = [await archivio(rom, ORO.script), await archivio(rom, ORO.archivi.testi)];
    const partita = (squadra: number, borsaPiena = false): Partita => ({ squadra: Array(squadra).fill(0), borsaPiena, mt: [], bandiera: false, registro: [] });
    const punti = [...[1, 3, 5, 7].map((n, i) => [i, n, PRIMA_PALESTRA + n, n] as const), [3, 7, TANA, 8] as const];
    for (const [i, palestra, file, testo] of punti) {
      const { specie, livello } = riepilogo.regali[i]!;
      const inizio = file === TANA ? 3 : 11; // dopo la lotta e la frase del capopalestra
      const avvia = (stato: Partita) => esegui(script.file[file]!, inizio, stato, true);
      const bene = avvia(partita(2));
      expect([bene.squadra.at(-1), bene.mt, bene.bandiera]).toEqual([specie * 1000 + livello, [mtDi(palestra)], true]);
      const righe = leggiTestoQuarta(testi.file[TESTI_PALESTRA + testo]!);
      expect(righe).toHaveLength(5);
      expect(righe[2]).toContain("riceve in regalo");
      expect(bene.registro).toEqual(["musica 4a3", `specie ${specie}`, "riga 2", "mt", "riga 1", "chiude", "libera"]);
      expect(avvia(partita(6))).toMatchObject({ mt: [], bandiera: false, registro: ["riga 3", "chiude", "box", "riga 4", "chiude", "libera"] });
      const conBox = avvia({ ...partita(6), deposita: 1 });
      expect([conBox.squadra.length, conBox.squadra.at(-1), conBox.registro.slice(0, 3)]).toEqual([6, specie * 1000 + livello, ["riga 3", "chiude", "box"]]);
      expect(avvia(partita(2, true))).toMatchObject({ squadra: [0, 0], mt: [], registro: ["borsa piena", "chiude", "libera"] });
    }
  });
});

describe("ROM inglesi con i testi tradotti", () => {
  it.each([["", "in this Poké Ball", "make room"], ["Pietraidrica", "In questa Poké Ball", "fai posto"]])(
    "le frasi aggiunte seguono la lingua dei testi (%s)", async (pietra, scelta, regalo) => {
      const { rom } = await genera(ARGENTO, "P1.L0.E0.G0.W0.X0.R1.S3-1-133-390.SEME", romJohto(ARGENTO, { pietra }));
      const testi = await archivio(rom, ARGENTO.archivi.testi);
      expect(leggiTestoQuarta(testi.file[ARGENTO.starter.testo]!)[4]).toContain(scelta);
      // Quattro palestre, più la Tana del Drago: Sandra consegna la MT lì.
      expect(testi.file.filter((t) => t.length > 4 && leggiTestoQuarta(t).some((r) => r.includes(regalo)))).toHaveLength(5);
    });
});

describe("scambi di Johto", () => {
  // Come nel gioco: la voce 4 non la propone nessuno, Jasmine (5) accetta tutti, Lt. Surge (10) chiede e dà lo stesso Pokémon.
  const VOCI = [[69, 95], [96, 66], [98, 100], [148, 85], [44, 78], [208, 208], [21, 21], [213, 213], [50, 82], [93, 178], [25, 25], [438, 111], [205, 374]] as const;
  const scambi = VOCI.map(([chiesto, dato]) => {
    const d = new Uint8Array(84);
    scriviU32(d, 0, dato);
    scriviU32(d, 0x4c, chiesto);
    return d;
  });
  const DIALOGHI = { 0: 562, 1: 596, 2: 608, 3: 634, 8: 344, 9: 463, 10: 535, 11: 47, 12: 537 };
  const frasi = ([chiesto, dato]: readonly [number, number]) => cifraQuarta([`Cerco SPECIE ${chiesto}.`, `Offro SPECIE ${dato}.`]);
  const altriTesti = Object.fromEntries([...Object.entries(DIALOGHI).map(([voce, file]) => [file, frasi(VOCI[Number(voce)]!)]), [345, frasi(VOCI[8])]]);
  it("istruzioni e dialoghi dicono solo ciò che succede davvero", async () => {
    const { rom, riepilogo } = await genera(ORO, "P3.L2.E1.G0.W0.X0.R0.S0.CS.SEME", romJohto(ORO, { altriTesti, altriArchivi: { "a/1/1/2": scambi } }));
    const { elenco, nomiVecchi } = riepilogo.altri.scambi!;
    expect(nomiVecchi).toBe(false);
    expect(elenco.map((c) => c.prima.voce)).toEqual([0, 1, 2, 3, 5, 8, 9, 10, 11, 12]);
    expect(elenco.filter((c) => c.qualsiasi).map((c) => c.prima.voce)).toEqual([5]);
    const testi = await archivio(rom, ORO.archivi.testi);
    const nuovi = await archivio(rom, "a/1/1/2");
    // Un nome più lungo può mandare a capo la frase: gli spazi non contano.
    const dette = (file: number) => leggiTestoQuarta(testi.file[file]!).map((r) => r.replace(/\s+/g, ""));
    for (const { prima, dopo } of elenco.filter((c) => !c.qualsiasi)) {
      const file = DIALOGHI[prima.voce as keyof typeof DIALOGHI];
      expect([u32(nuovi.file[prima.voce]!, 0x4c), u32(nuovi.file[prima.voce]!, 0)]).toEqual([dopo.chiesto, dopo.dato]);
      // Con lo stesso nome due volte si dice quello da portare: sbagliarlo bloccherebbe lo scambio.
      expect(dette(file)).toEqual([`CercoSPECIE${dopo.chiesto}.`, `OffroSPECIE${prima.voce === 10 ? dopo.chiesto : dopo.dato}.`]);
    }
    expect(dette(345)).toEqual(dette(344));
    const jasmine = elenco.find((c) => c.qualsiasi)!;
    const istruzioni = testoRiepilogo(riepilogo);
    expect(istruzioni.toLowerCase()).toContain(`in cambio di un pokémon qualsiasi ora ricevi specie ${jasmine.dopo.dato} (prima specie 208).`);
    expect(istruzioni).not.toContain("Qualche dialogo potrebbe ancora");
  }, 30_000);
});
