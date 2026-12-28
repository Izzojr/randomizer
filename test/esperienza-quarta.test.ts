import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { scriviU32, u16, u32 } from "../src/core/binario.ts";
import { apriNarc, type Narc } from "../src/core/narc.ts";
import { apriRom, idDi, leggiFile } from "../src/core/nds.ts";
import { apriOverlay } from "../src/core/overlay.ts";
import { arrivoDi, chiamateTra } from "../src/core/thumb.ts";
import { applica } from "../src/dati/comodita.ts";
import { puntiEsperienzaQuarta, ritocchiEsperienzaQuarta } from "../src/dati/esperienza-quarta.ts";
import { leggiTestoQuarta } from "../src/dati/testo-quarta.ts";
import { TUTTI_I_PROFILI, type ProfiloQuarta, type ProfiloSinnoh } from "../src/giochi/profili.ts";
import { TESTI } from "../src/i18n/lingua.ts";
import { SPIEGAZIONI, voceNelleOpzioniQuarta } from "../src/random/condivisione.ts";
import { generaRom } from "../src/random/genera.ts";
import { PREDEFINITE, type Extra, type Opzioni } from "../src/random/opzioni.ts";
import { testoRiepilogo } from "../src/random/riepilogo.ts";
import { cifraQuarta, elenco, romQuarta } from "./dati-quarta.ts";
import { romJohto } from "./dati-johto.ts";
import { fintoNarc } from "./finta-rom.ts";
import { lottaFintaQuarta } from "./lotta-finta-quarta.ts";

const BASE = 0x0223_b140;
const COMBINAZIONI = [[true, true], [true, false], [false, true]] as const;
/** Codice eseguito in un emulatore di processore: a condivisione spenta fa le stesse cose di quello originale. */
const IMPRONTE = { "Diamante e Perla": "0fbd3bb988b6da09", "Platino, HeartGold e SoulSilver": "74afd19701565c63" };

describe.each([["Diamante e Perla", false], ["Platino, HeartGold e SoulSilver", true]] as const)("esperienza nella quarta generazione: %s", (nome, forma) => {
  const { codice, posti } = lottaFintaQuarta(BASE, forma);
  const punti = puntiEsperienzaQuarta(codice, BASE)!;
  const uno = forma ? 1 : 0;
  const pezzi = [[punti.divide.inizio, 380], [punti.punti.inizio, 448]] as const;
  const dentro = (p: number) => pezzi.some(([da, quanto]) => p >= da && p < da + quanto);

  it("trova ogni punto e i numeri di quel gioco", () => {
    expect(punti).toMatchObject({
      divide: { inizio: posti["divide"], spazio: 380 }, punti: { inizio: posti["E"], spazio: 448 }, avvia: posti["avvia"],
      haLottato: posti["haLottato"], annuncio: posti["annuncio"], chiusura: posti["chiusura"], cattura: posti["cattura"],
      indirizzoCattura: posti["indirizzoCattura"], ps: 0xa2 + uno, condividi: 0x32 + uno, primoPotenza: 0x74 + uno, conForma: forma, opzioni: 0x1b4,
    });
  });

  it.each(COMBINAZIONI)("condividi %s, cattura %s: sta nel suo posto e cambia solo quello che serve", (condividi, cattura) => {
    const nuovo = applica(codice.slice(), ritocchiEsperienzaQuarta(punti, BASE, { condividi, cattura })!);
    const chiamate = [...condividi ? [punti.haLottato, punti.annuncio] : [], ...cattura ? [punti.chiusura] : []];
    const parole = cattura ? [punti.indirizzoCattura] : [];
    const fuori = [...nuovo.keys()].filter((p) => nuovo[p] !== codice[p] && !dentro(p));
    expect(fuori.every((p) => [...chiamate, ...parole].some((c) => p >= c && p < c + 4))).toBe(true);
    for (const c of chiamate) expect(dentro(arrivoDi(nuovo, c))).toBe(true);
    for (const p of parole) expect([u32(nuovo, p) % 2, dentro(u32(nuovo, p) - BASE - 1)]).toEqual([1, true]);
  });

  it("chiede se è un Uovo prima di dargli esperienza: ha i PS, ma non lotta", () => {
    const nuovo = applica(codice.slice(), ritocchiEsperienzaQuarta(punti, BASE, { condividi: true, cattura: true })!);
    const chieste = chiamateTra(nuovo, punti.divide.inizio, punti.avvia).filter((c) => c.arrivo === posti["G"]);
    // MOVS R1, #0x4c e MOVS R2, #0, subito prima della chiamata.
    expect(chieste.filter((c) => u16(nuovo, c.pos - 4) === 0x214c && u16(nuovo, c.pos - 2) === 0x2200)).toHaveLength(1);
  });

  it("non tocca un codice diverso da quello previsto, e dice quale pezzo manca", () => {
    const cambi: Record<string, [string, number]> = {
      "divisione (0)": ["divide", 0x40], "chi avvia": ["avvia", 2], "chiamate dell'esperienza": ["consegna", 0x30], "punti base": ["E", 0x20], "cattura (0)": ["cattura", 0x40], opzioni: ["v", 2],
    };
    for (const [motivo, [dove, distanza]] of Object.entries(cambi)) {
      const altro = codice.slice();
      altro.fill(0, posti[dove]! + distanza, posti[dove]! + distanza + 0x20);
      const motivi: string[] = [];
      expect(puntiEsperienzaQuarta(altro, BASE, (m) => motivi.push(m)), motivo).toBeNull();
      expect(motivi).toEqual([motivo]);
    }
    // Caricato a un altro indirizzo, i puntatori non tornano.
    expect(puntiEsperienzaQuarta(codice, BASE + 0x100)).toBeNull();
  });

  it("il codice scritto è quello già provato", () => {
    const somma = createHash("sha256");
    for (const [condividi, cattura] of COMBINAZIONI) for (const [pos, dati] of ritocchiEsperienzaQuarta(punti, BASE, { condividi, cattura })!) somma.update(`${pos}`).update(dati);
    expect(somma.digest("hex").slice(0, 16)).toBe(IMPRONTE[nome]);
  });
});

/** Le schermate Opzioni inventate, con le righe che contano al loro posto. */
type Riga = string | readonly number[];
const schermata = (quante: number, righe: Record<number, Riga>): Riga[] => Array.from({ length: quante }, (_, i) => righe[i] ?? `Riga ${i}`);
/** Nel gioco vero la spiegazione dell'audio è l'unica, con quella della cornice, che sta su una riga sola. */
const SPIEGA = "Scegli il suono.";
const SCHERMATE = {
  diamante: schermata(42, { 6: "AUDIO", 13: "SÌ", 14: "NO", 17: "STEREO", 18: "MONO" }),
  platino: schermata(53, { 6: "AUDIO", 13: "SÌ", 14: "NO", 17: "STÉRÉO", 18: "MONO", 46: SPIEGA }),
  heartgold: schermata(60, { 4: "AUDIO", 12: "ON", 13: "OFF", 16: "ESTÉREO", 17: "MONO" }),
};
const STRUMENTI = elenco(536, "Strumento").map((s, i) => (i === 216 ? "Condiv. esp." : s));
const archivio = (opzioni: Riga[]): Narc => apriNarc(fintoNarc([["Altro"], opzioni, STRUMENTI].map((righe) => cifraQuarta(righe))));

describe("la voce nelle opzioni della quarta generazione", () => {
  it.each([["diamante", 6, [17, 18], ["SÌ", "NO"]], ["platino", 6, [17, 18], ["SÌ", "NO"]], ["heartgold", 4, [16, 17], ["ON", "OFF"]]] as const)("%s", (gioco, voce, scelte, attese) => {
    const testi = archivio(SCHERMATE[gioco]);
    expect(voceNelleOpzioniQuarta(testi, 2, "italiano")).toBe(true);
    const righe = leggiTestoQuarta(testi.file[1]!);
    expect(righe[voce]).toBe("Condiv. esp.");
    expect(scelte.map((i) => righe[i])).toEqual(attese);
    expect(righe.filter((r, i) => r !== leggiTestoQuarta(cifraQuarta(SCHERMATE[gioco]))[i])).toHaveLength(gioco === "platino" ? 4 : 3);
  });
  it("in Platino cambia anche la spiegazione, in ogni lingua", () => {
    for (const lingua of new Set(TUTTI_I_PROFILI.map((p) => p.lingua))) {
      const testi = archivio(SCHERMATE.platino);
      expect(voceNelleOpzioniQuarta(testi, 2, lingua), lingua).toBe(true);
      expect(leggiTestoQuarta(testi.file[1]!)[46]!.length, lingua).toBeGreaterThan(10);
      expect(Object.keys(SPIEGAZIONI)).toContain(lingua);
    }
  });
  it("se le righe sono diverse dal previsto non tocca niente", () => {
    for (const opzioni of [SCHERMATE.platino.slice(1), SCHERMATE.platino.with(17, "FORTE"), SCHERMATE.platino.with(46, ""), SCHERMATE.diamante.with(13, "")]) {
      const testi = archivio(opzioni);
      const prima = testi.file[1]!.slice();
      expect(voceNelleOpzioniQuarta(testi, 2, "italiano")).toBe(false);
      expect(testi.file[1]).toEqual(prima);
    }
  });
});

describe.each(["CPUI", "ADAE", "IPKI", "IPGE"])("creazione della ROM con le due novità: %s", (gioco) => {
  const profilo = TUTTI_I_PROFILI.find((p) => p.codice === gioco) as ProfiloQuarta;
  const forma = gioco !== "ADAE";
  const [schermate, voceAudio] = profilo.regione === "johto" ? [SCHERMATE.heartgold, 4] : [forma ? SCHERMATE.platino : SCHERMATE.diamante, 6];
  const LOTTA = 30;
  const codice = new Uint8Array(0x20400);
  codice.set(lottaFintaQuarta(BASE + 0x100, forma).codice, 0x100);
  const crea = (dentro = codice, opzioni = schermate) => {
    const testi = { 600: cifraQuarta(opzioni), [profilo.testi.strumenti]: cifraQuarta(STRUMENTI) };
    // In HeartGold e SoulSilver il codice della lotta è compresso.
    const rom = profilo.regione === "johto" ? romJohto(profilo, { aperti: { [LOTTA]: dentro }, altriTesti: testi })
      : romQuarta(profilo as ProfiloSinnoh, undefined, { aggiunte: { overlay: { [LOTTA]: dentro }, testi } });
    const voce = u32(rom, 0x50) + LOTTA * 32;
    scriviU32(rom, voce + 4, BASE);
    scriviU32(rom, voce + 8, dentro.length);
    return new Blob([rom]);
  };
  const scelte = (extra: Extra[]): Opzioni => ({ ...PREDEFINITE, evoluzioniSenzaScambi: false, extra, seme: "ESPERIENZA" });
  const riletta = async (rom: Blob) => {
    const nuova = await apriRom(rom);
    const testi = apriNarc(await leggiFile(nuova, idDi(nuova, profilo.archivi.testi)));
    return { codice: (await apriOverlay(nuova, LOTTA)).dati, righe: leggiTestoQuarta(testi.file[600]!) };
  };

  it("entrano insieme, e le istruzioni spiegano come si spegne", async () => {
    const { rom, riepilogo } = await generaRom(crea(), scelte(["condividi", "cattura"]));
    expect(riepilogo.comodita).toMatchObject({ fatte: ["condividi", "cattura"], mancate: [] });
    const nuova = await riletta(rom);
    const atteso = applica(codice.slice(), ritocchiEsperienzaQuarta(puntiEsperienzaQuarta(codice, BASE)!, BASE, { condividi: true, cattura: true })!);
    expect(Buffer.from(nuova.codice).equals(Buffer.from(atteso))).toBe(true);
    expect(nuova.righe[voceAudio]).toBe("Condiv. esp.");
    for (const lingua of ["it", "en"] as const) {
      const testo = testoRiepilogo(riepilogo, lingua);
      expect(testo).toContain(TESTI[lingua].novita.condividiQuarta);
      expect(testo).toContain(TESTI[lingua].novita.voci.cattura.testo);
    }
  });
  it("con i soldi delle lotte più alti: entrano tutti e tre nello stesso codice, e se la tabella manca viene detto", async () => {
    // Trenta classi in fila, scritte come nel gioco: un byte l'una a Sinnoh, coppie classe-premio a Johto.
    const premi = [0, 0, 4, 4, 4, 4, 4, 8, 4, 8, 4, 8, 8, 8, 6, 12, 12, 12, 4, 8, 16, 16, 2, 16, 15, 15, 8, 20, 2, 8];
    const [johto, dove] = [profilo.regione === "johto", 0x20000];
    const conPremi = codice.slice().fill(0xff, dove, dove + 0x100);
    premi.forEach((v, i) => { if (johto) scriviU32(conPremi, dove + i * 4, i + v * 0x10000); else conPremi[dove + i] = v; });
    const { rom, riepilogo } = await generaRom(crea(conPremi), { ...scelte(["cattura"]), premi: "doppi" });
    expect(riepilogo).toMatchObject({ premi: true, comodita: { fatte: ["cattura"] } });
    const nuova = (await riletta(rom)).codice;
    expect(premi.map((_, i) => (johto ? u32(nuova, dove + i * 4) >> 16 : nuova[dove + i]))).toEqual(premi.map((v) => v * 2));
    expect(testoRiepilogo(riepilogo, "it")).toContain("Soldi dalle lotte: Doppi");
    const senza = (await generaRom(crea(), { ...scelte([]), premi: "doppi" })).riepilogo;
    expect(senza.premi).toBe(false);
    expect(testoRiepilogo(senza, "it")).toContain(TESTI.it.riepilogo.premiAssenti);
  });
  it("da sola la cattura non tocca i testi; senza la schermata la condivisione manca e viene detto", async () => {
    const sola = await generaRom(crea(), scelte(["cattura"]));
    expect(sola.riepilogo.comodita).toMatchObject({ fatte: ["cattura"], mancate: [] });
    expect((await riletta(sola.rom)).righe[voceAudio]).toBe("AUDIO");
    const senza = await generaRom(crea(codice, ["Altro"]), scelte(["condividi", "cattura"]));
    expect(senza.riepilogo.comodita).toMatchObject({ fatte: ["cattura"], mancate: ["condividi"] });
    const vuota = await generaRom(crea(new Uint8Array(0x20400)), scelte(["condividi", "cattura"]));
    expect(vuota.riepilogo.comodita).toMatchObject({ fatte: [], mancate: ["condividi", "cattura"] });
    expect((await riletta(vuota.rom)).righe[voceAudio]).toBe("AUDIO");
  });
});
