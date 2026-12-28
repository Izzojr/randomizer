import { describe, expect, it } from "vitest";
import { u16, u32, uguali, type Byte } from "../src/core/binario.ts";
import { leggiCodice } from "../src/core/codice.ts";
import { apriNarc, type Narc } from "../src/core/narc.ts";
import { apriRom, idDi, leggiFile } from "../src/core/nds.ts";
import { costruisciRom } from "../src/core/patch.ts";
import { postiSquadra } from "../src/dati/allenatori.ts";
import { apriArchivi } from "../src/dati/archivi.ts";
import { leggiMosse } from "../src/dati/mosse.ts";
import { riportaIncontri, riportaSquadre, traduciIncontri, traduciSquadre } from "../src/dati/quarta.ts";
import { leggiSpecie } from "../src/dati/specie.ts";
import { codificaQuarta, comeNome, leggiTestoQuarta } from "../src/dati/testo-quarta.ts";
import { QUARTA } from "../src/giochi/generazioni.ts";
import { riconosci, type ProfiloSinnoh } from "../src/giochi/profili.ts";
import { PROFILI_QUARTA } from "../src/giochi/quarta.ts";
import { generaRom } from "../src/random/genera.ts";
import { opzioniDa } from "../src/random/opzioni.ts";
import { naturaQuarta } from "../src/random/natura.ts";
import { testoBoss, testoRiepilogo } from "../src/random/riepilogo.ts";
import { cambiaConfronti, cambiaNomi, cambiaScelta, cambiaTestoScelta, VUOI_QUESTO } from "../src/dati/starter-quarta.ts";
import { testoDelloScript } from "../src/dati/luoghi-quarta.ts";
import { aggiungiMessaggi, leggiPalestra, regalaConMt, siApreIlBox } from "../src/dati/regali-quarta.ts";
import { idFile, voceOverlay } from "../src/core/overlay.ts";
import { LEGGENDARI, nuota, SOLO_ACQUA } from "../src/dati/specie.ts";
import { analizzaFamiglie } from "../src/random/famiglie.ts";
import { fintaRom, fintoNarc } from "./finta-rom.ts";
import { cifraQuarta, codiciDi, FUNZIONI_NOMI, PRIMO_BANCO, romQuarta, specialiQuarta, squadreQuarta, TESTI_PALESTRA, zoneQuarta } from "./dati-quarta.ts";
import {
  DISEGNI_IN, esegui, FUNZIONE_DISEGNO, funzioniNomi, overlayScelta, palestra, pcFinto, PRIMA_PALESTRA, RIGA_MEDAGLIA, scriptQuarta, variabile, type Partita,
} from "./storia-quarta.ts";

const narc = (file: Byte[]) => apriNarc(fintoNarc(file));
const profilo = (codice: string) => PROFILI_QUARTA.find((p) => p.codice === codice)!;
const [PLATINO, DIAMANTE, PERLA] = [profilo("CPUI"), profilo("ADAE"), profilo("APAI")];
const CODICI = {
  facile: "P3.L1.E1.G0.W0.X0.SEME", normale: "P4.L2.E1.G0.W0.X0.R1.SEME",
  difficile: "P5.L3.E1.G0.W10.X1.SEME", hardcore: "P6.L4.E1.G0.W10.X1.A0.N0.R1.S1.SEME",
};
const genera = async (p: ProfiloSinnoh, codice: string, rom = romQuarta(p)) => {
  const originale = new Blob([rom]);
  return { originale, ...await generaRom(originale, opzioniDa(codice)!) };
};
/** Le partite Hardcore richiedono qualche secondo: ognuna si crea una volta sola. */
const pronte = new Map<string, ReturnType<typeof genera>>();
const hardcore = (p: ProfiloSinnoh) => {
  if (!pronte.has(p.codice)) pronte.set(p.codice, genera(p, CODICI.hardcore));
  return pronte.get(p.codice)!;
};
const archivio = async (blob: Blob, percorso: string): Promise<Narc> => {
  const rom = await apriRom(blob);
  return apriNarc(await leggiFile(rom, idDi(rom, percorso)));
};

describe("testi della quarta generazione", () => {
  it("si leggono, anche se compressi", () => {
    const righe = ["Pokémon", "MR. MIME", "", "Nido♀ 12", "Farfetch'd"];
    const attese = ["Pokémon", "MR. MIME", "", "Nido♀ 12", "Farfetch’d"];
    expect(leggiTestoQuarta(cifraQuarta(righe))).toEqual(attese);
    expect(leggiTestoQuarta(cifraQuarta(righe, true))).toEqual(attese);
    expect(leggiTestoQuarta(new Uint8Array(2))).toEqual([]);
    expect(leggiTestoQuarta(new Uint8Array(40).fill(0x77))).toEqual([]);
  });
  it("i nomi tutti maiuscoli diventano leggibili", () => {
    expect(["HO-OH", "MR. MIME", "PORYGON2", "FARFETCH’D", "Pikachu"].map(comeNome))
      .toEqual(["Ho-Oh", "Mr. Mime", "Porygon2", "Farfetch’d", "Pikachu"]);
  });
});

describe("profili di Diamante, Perla e Platino", () => {
  it("ogni versione ha il suo codice e si riconosce", async () => {
    expect(new Set(PROFILI_QUARTA.map((p) => p.codice)).size).toBe(21);
    for (const p of [PLATINO, DIAMANTE, PERLA]) {
      expect(riconosci(await apriRom(new Blob([fintaRom({ "a.bin": new Uint8Array(4) }, { codice: p.codice })])))).toBe(p);
    }
  });
  it("ogni zona del viaggio compare una volta sola e ogni boss ha una tappa", () => {
    for (const p of [PLATINO, DIAMANTE]) {
      const zone = p.tappe.flatMap((t) => t.luoghi.flat());
      expect(new Set(zone).size).toBe(zone.length);
      expect(zone.some((z) => p.zone.inutili.includes(z) || z >= p.zone.quante)).toBe(false);
      const boss = p.tappe.flatMap((t) => [...t.boss.flat(), ...t.altri ?? []]);
      expect(new Set(boss).size).toBe(boss.length);
      expect(boss.every((b) => p.limiti.boss.includes(b))).toBe(true);
    }
    // Stesso viaggio, ma Fannie sta in un altro punto.
    const zone = (p: ProfiloSinnoh) => p.tappe.flatMap((t) => t.luoghi.flat()).sort((a, b) => a - b);
    expect(zone(PLATINO)).toEqual(zone(DIAMANTE));
  });
});

describe("traduzione dei dati", () => {
  it("andata e ritorno non cambiano un byte", async () => {
    for (const p of [PLATINO, DIAMANTE]) {
      const rom = await apriRom(new Blob([romQuarta(p)]));
      for (const [id, dati] of (await apriArchivi(rom, p)).salva()) expect(uguali(dati, await leggiFile(rom, id))).toBe(true);
    }
  });
  it("specie, evoluzioni e mosse arrivano con i numeri giusti", async () => {
    const { statistiche, evoluzioni, mosseApprese, mosse } = await apriArchivi(await apriRom(new Blob([romQuarta(PLATINO)])), PLATINO);
    const specie = leggiSpecie(statistiche, evoluzioni);
    expect(specie[387]!.tipi).toEqual([11]); // Erba: 12 nella quarta, 11 nella quinta
    expect(specie[390]!.tipi).toEqual([9]);
    expect(specie[8]!.tipi).toEqual([8]); // prima di "???" non cambia niente
    expect(specie[495]?.forza ?? 0).toBe(0); // le uova non sono Pokémon
    const evo = (id: number) => specie[id]!.evoluzioni.map((e) => [e.metodo, e.parametro, e.specie]);
    expect(evo(64)).toEqual([[5, 0, 65]]);
    expect(evo(61)).toEqual([[8, 84, 62], [6, 221, 186]]);
    expect(evo(133)).toEqual([[26, 0, 470], [8, 84, 134], [2, 0, 196]]);
    const dati = leggiMosse(mosseApprese, mosse, QUARTA);
    expect(dati.note(7, 9)).toEqual([33, 45]);
    expect(dati.note(7, 20)).toEqual([33, 45, 8, 89]);
    expect(dati.mossa(33).categoria).toBe(1); // 33 % 3 = 0: fisica
    expect(dati.mossa(98).priorita).toBe(1);
    expect(dati.mossa(433).priorita).toBe(-7);
    expect(dati.mossa(10).precisione).toBe(101); // non fallisce mai
    expect(dati.mt).toHaveLength(92);
    expect(dati.cuordileone).toBeNull();
  });
  it("una squadra ingrandita mantiene forme e bolli", () => {
    const { record, squadre } = squadreQuarta(true);
    const [r, s] = [narc(record), narc(squadre)];
    const nuove = traduciSquadre(r, s, true);
    expect(u16(nuove.file[300]!, 6)).toBe(1); // forma
    const nuoviRecord = { ...r, file: [...r.file] };
    const scheda = r.file[300]!.slice();
    scheda[3] = 3;
    nuoviRecord.file[300] = scheda;
    const squadra = new Uint8Array(24);
    squadra.set(nuove.file[300]!.subarray(0, 8));
    squadra.set(nuove.file[300]!.subarray(0, 8), 8);
    squadra.set(nuove.file[300]!.subarray(0, 8), 16);
    nuove.file[300] = squadra;
    const { file } = riportaSquadre(r, s, nuoviRecord, nuove, true);
    expect(file[300]).toHaveLength(24);
    expect([8, 16, 24].map((fine) => u16(file[300]!, fine - 2))).toEqual([100, 0, 0]);
    expect(u16(file[300]!, 4)).toBe(u16(s.file[300]!, 4));
    expect(file.every((f, i) => i === 300 || f === s.file[i])).toBe(true);
  });
  it("le zone con frequenza zero non si toccano", () => {
    const zone = narc(zoneQuarta());
    const [senzaErba, conErba] = [4, 140];
    const nuove = traduciIncontri(zone, PLATINO.zone.inutili);
    expect(nuove.file[90]!.every((b) => b === 0)).toBe(true);
    expect(u16(nuove.file[senzaErba]!, 8)).toBe(0);
    nuove.file[conErba] = nuove.file[conErba]!.slice();
    nuove.file[conErba].set([150, 0, 9, 9], 8 + 8 * 4); // nono posto nell'erba
    const { file } = riportaIncontri(zone, nuove, PLATINO.zone.inutili);
    expect(file[90]).toBe(zone.file[90]);
    // Senza sapere quali sono, le zone senza senso risultano comunque vuote.
    expect(uguali(traduciIncontri(zone).file[90]!, nuove.file[90]!)).toBe(true);
    expect(() => traduciIncontri(narc([zone.file[90]!]))).toThrow("Nessuna zona");
    expect(u32(file[conErba]!, 8 + 8 * 8)).toBe(150);
    expect(file[conErba]![4 + 8 * 8]).toBe(9);
    // Anche con una cartuccia per Game Boy Advance inserita.
    expect([164, 172, 180, 188, 196].map((p) => u32(file[conErba]!, p))).toEqual([150, 150, 150, 150, 150]);
    expect([168, 176].map((p) => u32(file[conErba]!, p))).toEqual([168, 176].map((p) => u32(zone.file[conErba]!, p)));
  });
});

it("la natura dipende da classe e sesso dell'allenatore", () => {
  expect(naturaQuarta(50, 14, 408, 246, 0)).toBe(136 % 25);
  const seme = 50 + 14 + 408 + 246;
  const caso = ((Math.imul(seme, 1103515245) + 24691) >>> 0) >>> 16;
  expect(naturaQuarta(50, 14, 408, 246, 1)).toBe((caso * 256 + 120) % 25);
});

describe("ROM create", () => {
  it.each(Object.entries(CODICI))("%s: dati validi, stessa partita con lo stesso codice", async (nome, codice) => {
    for (const p of nome === "hardcore" ? [PLATINO, DIAMANTE] : [PLATINO]) {
      const { originale, rom, riepilogo } = await (nome === "hardcore" ? hardcore(p) : genera(p, codice));
      const { incontri, record, squadre, evoluzioni } = await apriArchivi(await apriRom(rom), p);
      record.file.forEach((scheda, id) => {
        for (const pos of postiSquadra(scheda, squadre.file[id]!)) {
          const [livello, specie] = [squadre.file[id]![pos + 2]!, u16(squadre.file[id]!, pos + 4)];
          expect(livello >= 1 && livello <= 100 && specie >= 1 && specie <= 493).toBe(true);
          if (scheda[0]! & 2) expect(u16(squadre.file[id]!, pos + 8)).toBeLessThanOrEqual(467);
        }
      });
      expect(evoluzioni.file.some((e) => [0, 6, 12, 18, 24, 30, 36].some((pos) => [5, 6, 7].includes(u16(e, pos))))).toBe(false);
      // Restano com'erano: tipo di lotta, classe, zone mai usate, Unown.
      const prima = await archivio(originale, p.archivi.allenatori);
      const dopo = await archivio(rom, p.archivi.allenatori);
      expect(dopo.file.every((r, i) => u32(r, 16) === u32(prima.file[i]!, 16) && r[1] === prima.file[i]![1])).toBe(true);
      const [zonePrima, zoneDopo] = [await archivio(originale, p.archivi.selvatici), await archivio(rom, p.archivi.selvatici)];
      expect(uguali(zoneDopo.file[90]!, zonePrima.file[90]!)).toBe(true);
      expect(zoneDopo.file.every((z, i) => u32(z, 160) === u32(zonePrima.file[i]!, 160) && u32(z, 0) === u32(zonePrima.file[i]!, 0))).toBe(true);
      expect(uguali(zoneDopo.file[140]!, zonePrima.file[140]!)).toBe(false);
      expect(incontri.file).toHaveLength(183);
      expect([riepilogo.starterAssenti, riepilogo.nomiVecchi]).toEqual([false, false]);
      expect(riepilogo.regali).toHaveLength(codice.includes(".R1.") ? 4 : 0);
      expect(riepilogo.starter === null).toBe(nome !== "hardcore");
      if (nome === "facile") {
        const ancora = await generaRom(originale, opzioniDa(codice)!);
        expect(uguali(new Uint8Array(await ancora.rom.arrayBuffer()), new Uint8Array(await rom.arrayBuffer()))).toBe(true);
      }
    }
  }, 60_000);

  it("alberi di miele, giardino, palude e Feebas cambiano con le stesse regole", async () => {
    const voci = (file: Byte, quanti: number) => Array.from({ length: quanti }, (_, i) => u32(file, i * 4));
    for (const [p, miele, altri] of [[PLATINO, [2, 3, 4], [5, 6, 7]], [PERLA, [5, 6, 7], [2, 3, 4]]] as const) {
      const { originale, rom, riepilogo } = await genera(p, CODICI.normale);
      const [prima, dopo] = [await archivio(originale, p.speciali.percorso), await archivio(rom, p.speciali.percorso)];
      const dati = await apriArchivi(await apriRom(originale), p);
      const specie = leggiSpecie(dati.statistiche, dati.evoluzioni);
      const famiglie = analizzaFamiglie(specie);
      for (const n of [1, 11, ...altri]) expect(uguali(prima.file[n]!, dopo.file[n]!)).toBe(true);
      const gruppi: [number, number, number][] = [...miele.map((n) => [n, 6, 5] as [number, number, number]), [8, 16, 100], [9, 32, 100], [10, 32, 100]];
      for (const [n, quanti, livello] of gruppi) {
        const [vecchi, nuovi] = [voci(prima.file[n]!, quanti), voci(dopo.file[n]!, quanti)];
        expect(dopo.file[n]!.length).toBe(prima.file[n]!.length);
        // Chi era uguale resta uguale, chi era diverso resta diverso: così le probabilità non cambiano.
        expect(new Set(nuovi).size).toBe(new Set(vecchi).size);
        nuovi.forEach((id, i) => {
          expect(id).not.toBe(vecchi[i]);
          expect(id <= 493 && !LEGGENDARI.has(id) && !SOLO_ACQUA.has(id) && famiglie.livelloMinimo[id]! <= livello).toBe(true);
        });
      }
      const [feebas] = voci(dopo.file[0]!, 1);
      expect(feebas !== 129 && nuota(specie[feebas!]!)).toBe(true);
      expect(riepilogo.specialiOriginali).toBe(false);
      const testo = testoRiepilogo(riepilogo);
      expect(["Alberi di miele, Pokémon rarissimo: ", "Monte Corona, caselle nascoste per la pesca: "].every((t) => testo.includes(t))).toBe(true);
    }
  }, 30_000);

  it("se gli incontri speciali non sono come previsto restano originali e le istruzioni lo dicono", async () => {
    for (const cambia of [(f: Byte[]) => f.slice(0, 5), (f: Byte[]) => f.map((x, i) => (i === 8 ? new Uint8Array(64).fill(0xee) : x))]) {
      const speciali = cambia(specialiQuarta());
      const { originale, rom, riepilogo } = await genera(PLATINO, CODICI.facile, romQuarta(PLATINO, undefined, { speciali }));
      const [prima, dopo] = [await archivio(originale, PLATINO.speciali.percorso), await archivio(rom, PLATINO.speciali.percorso)];
      expect(dopo.file.every((f, i) => uguali(f, prima.file[i]!))).toBe(true);
      expect(riepilogo.specialiOriginali).toBe(true);
      expect(testoRiepilogo(riepilogo).includes("In questa ROM i Pokémon sugli alberi di miele")).toBe(true);
    }
  }, 30_000);

  it("il rivale tiene il suo starter e cresce con lui", async () => {
    const { rom } = await genera(PLATINO, CODICI.normale);
    const { squadre, record } = await apriArchivi(await apriRom(rom), PLATINO);
    for (const [ids, linee] of [[[850, 851, 852], [387, 390, 393]], [[247, 248, 249], [387, 390, 393]]] as const) {
      ids.forEach((id, i) => {
        const specie = postiSquadra(record.file[id]!, squadre.file[id]!).map((pos) => u16(squadre.file[id]!, pos + 4));
        expect(specie.some((s) => s >= linee[i]! && s < linee[i]! + 3)).toBe(true);
      });
    }
  });

  it("negozi: strumenti per evolvere al loro posto, il resto del codice identico", async () => {
    for (const p of [PLATINO, DIAMANTE]) {
      const { originale, rom, riepilogo } = await hardcore(p);
      expect(riepilogo.negoziAssenti).toBe(false);
      const [a, b] = await Promise.all([originale, rom].map(async (x) => (await leggiCodice(await apriRom(x))).dati));
      const diversi = [...a!.keys()].filter((i) => a![i] !== b![i]);
      expect(diversi.length).toBeGreaterThan(0);
      const nomi = (i: number) => i >= FUNZIONI_NOMI && i < FUNZIONI_NOMI + 80;
      expect(Math.min(...diversi)).toBeGreaterThanOrEqual(PRIMO_BANCO);
      expect(diversi.some(nomi)).toBe(true);
      const vendita = riepilogo.venditaEvoluzioni.flatMap((v) => v.oggetti.map((x) => x.id));
      expect(new Set(vendita)).toEqual(new Set([221, 84, 233, 226, 227]));
      // Il prezzo finisce nel file giusto anche dopo i numeri senza dati.
      const oggetti = await archivio(rom, p.negozi.strumenti);
      expect(u16(oggetti.file[221 - 135 + p.negozi.primoVuoto]!, 0)).toBe(2100);
      expect(u16(oggetti.file[84]!, 0)).toBe(2100);
    }
  });

  it("se il codice non è quello previsto il gioco si crea lo stesso, con i negozi originali", async () => {
    const guasta = romQuarta(PLATINO, (codice) => codice.fill(0x5a));
    const { originale, rom, riepilogo } = await genera(PLATINO, `${CODICI.facile.replace(".SEME", "")}.N2.SEME`, guasta);
    expect(riepilogo.negoziAssenti).toBe(true);
    expect(riepilogo.venditaEvoluzioni).toEqual([]);
    expect(riepilogo.luoghi.size).toBe(0);
    expect(uguali((await leggiCodice(await apriRom(originale))).dati, (await leggiCodice(await apriRom(rom))).dati)).toBe(true);
    expect(testoRiepilogo(riepilogo)).toContain("vanno trovati nel gioco");
  });

  it("le istruzioni hanno nomi veri e dicono cosa non cambia", async () => {
    const { riepilogo } = await hardcore(PLATINO);
    const testo = testoRiepilogo(riepilogo);
    expect(testo).toContain("Specie 64 diventa Specie 65: fallo arrivare al livello 37.");
    expect(testo).toContain("Grande magazzino di Rupepoli");
    expect(testo).toContain("Giubilopoli\n  100₽: ");
    expect(testo).toContain("alberi di miele");
    expect(testo).toContain("I TUOI POKÉMON INIZIALI: Specie ");
    expect(testo).not.toContain("restano i tre originali");
    expect(testo).toContain("insieme alla MT che ti danno");
    expect(testo).toContain("Corrado");
    expect(testo).toContain("FINO A: PEDRO");
    expect(testo).toContain("Luogo 10:"); // zona 140
    expect(testo).not.toContain("Meandri");
    expect(testo).not.toMatch(/undefined|null|NaN|\{/);
    expect(testoRiepilogo(riepilogo, "en")).toContain("Veilstone");
    expect(testoBoss(riepilogo)).toContain("Tizio 246");
    expect(testoBoss(riepilogo, "en")).not.toMatch(/undefined|null|NaN|\{/);
  });
});

it("una zona in più del previsto: il viaggio si ricava dai livelli", async () => {
  const rom = await apriRom(new Blob([romQuarta(PLATINO)]));
  const id = idDi(rom, PLATINO.archivi.selvatici);
  const zone = await archivio(rom.blob, PLATINO.archivi.selvatici);
  const nuova = await costruisciRom(rom, new Map([[id, fintoNarc([...zone.file.map((z, i) => (i >= 81 && i <= 105 ? zone.file[0]! : z)), zone.file[0]!])]]));
  const { riepilogo } = await generaRom(nuova, opzioniDa(CODICI.normale)!);
  expect(riepilogo.zone.some((z) => z.cambi.length > 0)).toBe(true);
  expect(riepilogo.viaggio[0]!.zone.length).toBeGreaterThan(0);
});

describe("starter della quarta generazione", () => {
  const parola = (d: Uint8Array, pos: number) => u16(d, pos);
  const arrivo = (d: Uint8Array, pos: number) => pos + 4 + (((parola(d, pos) & 0x7ff) << 21 >> 9) | (parola(d, pos + 2) & 0x7ff) << 1);

  it("la schermata disegna i nuovi, con qualsiasi numero", () => {
    for (const nuovi of [[1, 255, 256], [257, 493, 390]] as const) {
      const nuovo = cambiaScelta(overlayScelta(), nuovi)!;
      expect([0, 4, 8].map((k) => u32(nuovo, 0xa0 + k))).toEqual([...nuovi]);
      // Registro 6, libero perché riscritto subito dopo: punta al secondo disegno.
      expect([0, 2, 4].map((k) => parola(nuovo, DISEGNI_IN + k))).toEqual([0x2682, 0x00b6, 0x1976]);
      nuovi.forEach((s, i) => {
        const pos = DISEGNI_IN + 6 + i * 12;
        expect(parola(nuovo, pos)).toBe([0x1f30, 0x1c30, 0x1d30][i]);
        expect((parola(nuovo, pos + 4) & 0xff) + (parola(nuovo, pos + 6) & 0xff)).toBe(s);
        expect(arrivo(nuovo, pos + 8)).toBe(FUNZIONE_DISEGNO);
      });
      expect(parola(nuovo, DISEGNI_IN + 42)).toBe(0x2681);
    }
  });
  it("con un codice diverso non si tocca niente", () => {
    expect(cambiaScelta(overlayScelta(0x1c30), [1, 2, 3])).toBeNull(); // nessun registro libero
    expect(cambiaScelta(new Uint8Array(0x100), [1, 2, 3])).toBeNull();
    const doppio = new Uint8Array(0x200);
    doppio.set(overlayScelta());
    doppio.set(overlayScelta(), 0x100);
    expect(cambiaScelta(doppio, [1, 2, 3])).toBeNull();
    expect(cambiaNomi(new Uint8Array(200), 0, [1, 2, 3])).toBeNull();
    const pochi = narc(scriptQuarta([]).slice(0, 3));
    expect(cambiaConfronti(pochi, [1, 2, 3])).toBe(false);
    expect(uguali(pochi.file[1]!, scriptQuarta([])[1]!)).toBe(true);
  });
  it("rivale e altro protagonista hanno gli altri due", () => {
    const pezzi = cambiaNomi(funzioniNomi(), 1000, [11, 22, 33])!;
    expect(pezzi.map((p) => p.inizio)).toEqual([1008, 1048]);
    // Se chi gioca ha X l'altro ha Y, se ha Y ha Z, altrimenti X.
    const xyz = pezzi.map(({ dati }) => [28, 30, 22].map((pos) => u16(dati, pos)));
    expect(xyz).toEqual([[11, 22, 33], [11, 33, 22]]);
    expect(pezzi.every(({ dati }) => u32(dati, 24) === 0x4030)).toBe(true);
    // Platino scrive le stesse somme in un altro modo: il risultato non cambia.
    expect(cambiaNomi(funzioniNomi(true), 1000, [11, 22, 33])).toEqual(pezzi);
  });
  it("gli script riconoscono i nuovi, gli altri numeri restano", () => {
    const script = narc(scriptQuarta([]));
    const prima = [...script.file];
    expect(cambiaConfronti(script, [11, 22, 33])).toBe(true);
    const numeri = (d: Uint8Array, inizio: number, quanti: number) => Array.from({ length: quanti }, (_, i) => u16(d, inizio + 4 + i * 13));
    expect(numeri(script.file[1]!, 4, 2)).toEqual([11, 22]);
    expect(numeri(script.file[2]!, 4, 2)).toEqual([22, 11]);
    expect(numeri(script.file[6]!, 6, 3)).toEqual([11, 22, 33]); // il professore
    expect(script.file[7]).toBe(prima[7]);
  });
  it("la schermata nomina sempre i nuovi, comunque sia scritta la frase del gioco", () => {
    const nomi = Array.from({ length: 494 }, (_, i) => ({ 387: "TURTWIG", 390: "CHIMCHAR", 393: "PIPLUP", 1: "BULBASAUR", 25: "PIKACHU", 133: "EEVEE" })[i] ?? `SPECIE ${i}`);
    const categorie = Array.from({ length: 494 }, (_, i) => ({ 387: "Fogliolina", 390: "Scimpanzé", 393: "Pinguino", 1: "Seme", 25: "Topo", 133: "Evoluzione" })[i] ?? `Tipo ${i}`);
    const scelta = (righe: string[], p = PLATINO) => {
      const file: Byte[] = Array.from({ length: 720 }, () => new Uint8Array(4));
      file[p.testi.specie] = cifraQuarta(nomi);
      file[p.starter.categorie] = cifraQuarta(categorie);
      file[p.starter.testo] = cifraQuarta(["Ecco", ...righe, "Quale vuoi?"].map((r) => codificaQuarta(r, [], 0x1de).slice(0, -1)));
      const nuovo = cambiaTestoScelta(narc(file), p, [1, 25, 133]);
      return nuovo && leggiTestoQuarta(nuovo);
    };
    // Maiuscole diverse, ordine diverso, e una riga in cui il nome o la categoria non si riconoscono.
    expect(scelta(["Il Pokémon Fogliolina Turtwig!", "CHIMCHAR, il Pokémon scimpanzé!", "PIPLUP, un pinguino"])).toEqual(
      ["Ecco", "Il Pokémon Seme BULBASAUR!", "PIKACHU, il Pokémon Topo!", "EEVEE, un Evoluzione", "Quale vuoi?"]);
    expect(scelta(["TURTWIG, il Pokémon Foglia!", "Fuoco!", "PIPLUP, Pokémon Pinguino"])).toEqual(
      ["Ecco", "BULBASAUR!Vuoi questo Pokémon?", "PIKACHU!Vuoi questo Pokémon?", "EEVEE, Pokémon Evoluzione", "Quale vuoi?"]);
    // La nostra frase si può scrivere in tutte le lingue; un file troppo corto non si tocca.
    for (const p of PROFILI_QUARTA) {
      const righe = scelta(["?", "?", "?"], p)!;
      expect(righe.slice(1, 4)).toEqual(["BULBASAUR", "PIKACHU", "EEVEE"].map((n) => expect.stringContaining(n)));
      expect(righe[1]!.normalize("NFKC").replaceAll(/\s/g, "").length).toBe(VUOI_QUESTO[p.lingua]!.normalize("NFKC").replace("{0}", "BULBASAUR").replaceAll(/\s/g, "").length);
    }
    expect(scelta(["TURTWIG"].slice(1))).toBeNull();
  });
  it("nella ROM: codice, script, testi e rivale vanno d'accordo", async () => {
    for (const p of [PLATINO, DIAMANTE]) {
      const { originale, rom, riepilogo } = await hardcore(p);
      const nuovi = riepilogo.starter!;
      const letta = await apriRom(rom);
      const { voce } = await voceOverlay(letta, p.starter.overlay);
      const overlay = await leggiFile(letta, idFile(voce));
      expect([0, 4, 8].map((k) => u32(overlay, 0xa0 + k))).toEqual([...nuovi]);
      const righe = leggiTestoQuarta((await archivio(rom, p.archivi.testi)).file[p.starter.testo]!);
      nuovi.forEach((s, i) => {
        expect(righe[i + 1]).toContain(`Tipo ${s}`);
        expect(righe[i + 1]).toMatch(new RegExp(`SPECIE ${s}!$`));
      });
      // Il rivale ha lo starter che batte quello di chi gioca, nella squadra scelta dagli script.
      const { squadre, record } = await apriArchivi(letta, p);
      const { file: evoluzioni } = (await apriArchivi(await apriRom(originale), p)).evoluzioni;
      const linea = (s: number): number[] => [s, ...[0, 6, 12].flatMap((k) => (u16(evoluzioni[s]!, k) ? linea(u16(evoluzioni[s]!, k + 4)) : []))];
      [247, 248, 249].forEach((id, i) => {
        const specie = postiSquadra(record.file[id]!, squadre.file[id]!).map((pos) => u16(squadre.file[id]!, pos + 4));
        expect(specie.some((s) => linea(nuovi[i]!).includes(s))).toBe(true);
      });
    }
  });
  it("scelti a mano: valgono solo le specie di questi giochi", async () => {
    const { riepilogo } = await genera(PLATINO, "P1.L0.E0.G0.W0.X0.S3-25-133-493.SEME");
    expect(riepilogo.starter).toEqual([25, 133, 493]);
    await expect(genera(PLATINO, "P1.L0.E0.G0.W0.X0.S3-25-133-494.SEME")).rejects.toMatchObject({ codice: "starter_inesistente" });
  });
  it("se la schermata è diversa restano gli originali, rivale compreso", async () => {
    const { rom, riepilogo } = await genera(PLATINO, "P1.L0.E0.G0.W0.X0.S1.SEME", romQuarta(PLATINO, undefined, { scelta: new Uint8Array(0x100) }));
    expect([riepilogo.starter, riepilogo.starterAssenti]).toEqual([null, true]);
    expect(testoRiepilogo(riepilogo)).toContain("restano i tre originali");
    const { squadre } = await apriArchivi(await apriRom(rom), PLATINO);
    expect(u16(squadre.file[850]!, 4)).toBe(387);
  });
  it("senza spazio per i testi niente regali, ma il resto si crea", async () => {
    const { originale, rom, riepilogo } = await genera(PLATINO, "P1.L0.E0.G0.W0.X0.R1.S3-1-25-133.SEME", romQuarta(PLATINO, undefined, { coda: 0x8000 }));
    expect([riepilogo.starter, riepilogo.nomiVecchi, riepilogo.regali]).toEqual([[1, 25, 133], false, []]);
    const testi = await Promise.all([originale, rom].map((x) => archivio(x, PLATINO.archivi.testi)));
    expect(testi[0]!.file.every((f, i) => i === PLATINO.starter.testo || uguali(f, testi[1]!.file[i]!))).toBe(true);
    const script = await Promise.all([originale, rom].map((x) => archivio(x, PLATINO.script)));
    expect(uguali(script[0]!.file[PRIMA_PALESTRA + 1]!, script[1]!.file[PRIMA_PALESTRA + 1]!)).toBe(true);
    expect(testoRiepilogo(riepilogo)).toContain("non è stato possibile aggiungerli");
    expect(testoRiepilogo(riepilogo)).not.toContain("ancora nominare");
  });
  it("se i nomi nei dialoghi non si trovano, gli starter cambiano e le istruzioni lo dicono", async () => {
    const senzaNomi = romQuarta(PLATINO, (codice) => codice.fill(0, FUNZIONI_NOMI, FUNZIONI_NOMI + 80));
    const { riepilogo } = await genera(PLATINO, "P1.L0.E0.G0.W0.X0.S3-1-25-133.SEME", senzaNomi);
    expect([riepilogo.starter, riepilogo.nomiVecchi]).toEqual([[1, 25, 133], true]);
    expect(testoRiepilogo(riepilogo)).toContain("ancora nominare");
  });
});

describe("regali della quarta generazione", () => {
  const partita = (squadra: number, borsaPiena = false): Partita => (
    { squadra: Array(squadra).fill(0), borsaPiena, mt: [], bandiera: false, registro: [] });
  const REGALO = { specie: 147, livello: 30 };
  const RIGHE = { ricevuto: 40, nelBox: null, pieno: 41 };

  it.each([[false], [true]])("con posto, senza posto, con la borsa piena (consegna doppia: %s)", (doppia) => {
    const script = palestra(315, 1, doppia);
    const trovata = leggiPalestra(script, 315)!;
    expect(trovata.rigaMedaglia).toBe(RIGA_MEDAGLIA);
    expect(trovata.consegne).toHaveLength(doppia ? 2 : 1);
    const nuovo = regalaConMt(script, trovata, REGALO, RIGHE);
    // Ogni consegna si può raggiungere per conto suo: la prima dopo la lotta, la seconda riparlando.
    for (const { pos } of trovata.consegne) {
      const avvia = (stato: Partita) => esegui(nuovo, pos, stato);
      const bene = avvia(partita(3));
      expect(bene.squadra).toEqual([0, 0, 0, 147030]);
      expect([bene.mt, bene.bandiera]).toEqual([[401], true]);
      expect(bene.registro).toEqual(["musica 486", "specie 147", "riga 40", "mt", "riga 2", "chiude", "libera"]);
      // Squadra piena: niente Pokémon e niente MT, così riparlando si riprova.
      const piena = avvia(partita(6));
      expect([piena.squadra.length, piena.mt, piena.bandiera]).toEqual([6, [], false]);
      expect(piena.registro).toEqual(["riga 41", "chiude", "libera"]);
      // Borsa piena: lo dice il gioco e il Pokémon non arriva due volte.
      const borsa = avvia(partita(3, true));
      expect([borsa.squadra.length, borsa.mt, borsa.bandiera]).toEqual([3, [], false]);
      expect(borsa.registro).toEqual(["borsa piena", "chiude", "libera"]);
      expect(avvia(partita(5)).squadra).toHaveLength(6);
    }
  });
  it("con la squadra piena il capopalestra apre il Box e il regalo arriva subito", () => {
    const script = palestra(315, 1, true);
    const trovata = leggiPalestra(script, 315)!;
    const nuovo = regalaConMt(script, trovata, REGALO, { ricevuto: 40, nelBox: 41, pieno: 42 });
    const dono = ["musica 486", "specie 147", "riga 40", "mt", "riga 2", "chiude", "libera"];
    for (const { pos } of trovata.consegne) {
      const avvia = (deposita: number, borsaPiena = false) => esegui(nuovo, pos, { ...partita(6, borsaPiena), deposita });
      const uno = avvia(1);
      expect([uno.squadra.length, uno.squadra.at(-1), uno.mt, uno.bandiera]).toEqual([6, 147030, [401], true]);
      expect(uno.registro).toEqual(["riga 41", "chiude", "box", ...dono]);
      expect(avvia(4).squadra).toEqual([0, 0, 147030]);
      // Chi esce senza depositare non perde niente: riparlando si riprova.
      const nessuno = avvia(0);
      expect([nessuno.squadra.length, nessuno.mt, nessuno.bandiera]).toEqual([6, [], false]);
      expect(nessuno.registro).toEqual(["riga 41", "chiude", "box", "riga 42", "chiude", "libera"]);
      expect(avvia(1, true).registro).toEqual(["riga 41", "chiude", "box", "borsa piena", "chiude", "libera"]);
      // Con un posto libero il Box non si apre.
      expect(esegui(nuovo, pos, partita(5)).registro).toEqual(dono);
    }
  });
  it("il Box si apre solo se il PC del gioco usa i comandi previsti", () => {
    const vuoto = Uint8Array.of(2, 0);
    expect(siApreIlBox([vuoto, pcFinto()], "sinnoh")).toBe(true);
    expect(siApreIlBox([pcFinto(true)], "johto")).toBe(true);
    expect([siApreIlBox([pcFinto()], "johto"), siApreIlBox([pcFinto(true)], "sinnoh"), siApreIlBox([vuoto], "sinnoh")]).toEqual([false, false, false]);
    const altro = pcFinto();
    altro[altro.length - 4 - 4] = 9; // un'altra dissolvenza
    expect(siApreIlBox([altro], "sinnoh")).toBe(false);
  });
  it("si riconosce solo la palestra giusta e completa", () => {
    const script = palestra(315, 1);
    expect(leggiPalestra(script, 316)).toBeNull();
    const rotto = script.slice();
    rotto[rotto.length - 6] = 0x99; // la chiusura con la borsa piena non è quella prevista
    expect(leggiPalestra(rotto, 315)).toBeNull();
    expect(leggiPalestra(new Uint8Array(0), 315)).toBeNull();
  });
  it("i messaggi si scrivono in ogni lingua e non cambiano le altre righe", () => {
    const testo = cifraQuarta(["Prima riga", [...variabile(0x103, 0), ...codiciDi(" vince")], "Ultima"]);
    for (const lingua of new Set(PROFILI_QUARTA.map((p) => p.lingua))) {
      const fatto = aggiungiMessaggi(testo, 1, lingua, false)!;
      expect(fatto.righe).toEqual({ ricevuto: 3, nelBox: null, pieno: 4 });
      const conBox = aggiungiMessaggi(testo, 1, lingua, true)!;
      expect(conBox.righe).toEqual({ ricevuto: 3, nelBox: 4, pieno: 5 });
      expect(leggiTestoQuarta(conBox.testo).slice(3).every((r) => r.length > 8)).toBe(true);
      const righe = leggiTestoQuarta(fatto.testo);
      expect(righe.slice(0, 3)).toEqual(leggiTestoQuarta(testo));
      expect(righe[4]!.length).toBeGreaterThan(20);
      if (lingua === "italiano") expect(righe[4]).toContain("Fai posto e torna a parlarmi.");
      if (lingua === "coreano") expect(righe[4]).toContain("포켓몬을 선물하고 싶은데");
    }
    expect(aggiungiMessaggi(testo, 0, "italiano", true)).toBeNull(); // nella riga manca il nome di chi gioca
    expect(aggiungiMessaggi(new Uint8Array(3), 0, "italiano", true)).toBeNull();
  });
  it("nella ROM: quattro palestre, ognuna con i suoi testi", async () => {
    for (const p of [PLATINO, DIAMANTE]) {
      const { rom, riepilogo } = await hardcore(p);
      expect(riepilogo.regali.map((r) => r.tappa)).toEqual(["Gardenia", p === PLATINO ? "Marzia" : "Omar", "Ferruccio", "Corrado"]);
      const [script, testi] = [await archivio(rom, p.script), await archivio(rom, p.archivi.testi)];
      const { squadre, record } = await apriArchivi(await apriRom(rom), p);
      [1, 3, 5, 7].forEach((n, i) => {
        const { specie, livello } = riepilogo.regali[i]!;
        const righe = leggiTestoQuarta(testi.file[TESTI_PALESTRA + n]!);
        expect(righe).toHaveLength(6);
        expect(righe[4]).toMatch(/nel Box|to a Box/);
        const file = script.file[PRIMA_PALESTRA + n]!;
        const capo = p.tappe.filter((t) => !t.lega && !t.finale)[n]!.boss[0]![0]!;
        const boss = Math.max(...postiSquadra(record.file[capo]!, squadre.file[capo]!).map((pos) => squadre.file[capo]![pos + 2]!));
        expect([specie <= 493, livello]).toEqual([true, boss - 2]);
        // Dopo la lotta e la medaglia (28 byte) comincia la consegna.
        const stato = esegui(file, file.findIndex((_, k) => u16(file, k) === 0x15c) + 4, partita(2));
        expect(stato.squadra.at(-1)).toBe(specie * 1000 + livello);
        expect(stato.registro.slice(0, 4)).toEqual(["musica 486", `specie ${specie}`, "riga 3", "mt"]);
      });
      expect(leggiTestoQuarta(testi.file[TESTI_PALESTRA]!)).toHaveLength(3);
      expect(testoBoss(riepilogo)).toContain("I POKÉMON IN REGALO");
      expect(testoRiepilogo(riepilogo)).toContain("il capopalestra ti apre il Box");
    }
  });
  it("il file di testo si trova dalla tabella delle mappe, se è uno solo", () => {
    const mappe = [[7, 50], [8, 51], [7, 50], [8, 52]].map(([script, testo]) => ({ zona: null, script: script!, testo: testo!, luogo: 0 }));
    expect([7, 8, 9].map((n) => testoDelloScript(mappe, n))).toEqual([50, null, null]);
  });
});
