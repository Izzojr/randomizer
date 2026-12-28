import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { scriviU32, u16 } from "../src/core/binario.ts";
import { chiudiBlz } from "../src/core/compressione.ts";
import { apriNarc } from "../src/core/narc.ts";
import { apriRom, idDi, leggiFile } from "../src/core/nds.ts";
import { apriOverlay } from "../src/core/overlay.ts";
import { arrivoDi, chiamateTra } from "../src/core/thumb.ts";
import { puntiEsperienza, ritocchiEsperienza } from "../src/dati/esperienza.ts";
import { applica } from "../src/dati/comodita.ts";
import { leggiTesto } from "../src/dati/testo.ts";
import { PROFILI } from "../src/giochi/profili.ts";
import { TESTI } from "../src/i18n/lingua.ts";
import { SPIEGAZIONI } from "../src/random/condivisione.ts";
import { generaRom } from "../src/random/genera.ts";
import { PREDEFINITE, type Extra, type Opzioni } from "../src/random/opzioni.ts";
import { testoRiepilogo } from "../src/random/riepilogo.ts";
import { cifra, romDiGioco } from "./dati-finti.ts";
import { lottaFinta } from "./lotta-finta.ts";

const BASE = 0x0219_9000;
/** Codice eseguito in un emulatore di processore e confrontato, su migliaia di lotte, con il comportamento atteso. */
const IMPRONTE = { seguiti: ["2334c7f77a1e", "9f1b5fb99645", "5d01b6a4f8f3"], primi: ["edb0598f97b8", "537ce47c0a6a", "32eba709ab1e"] };
describe.each([["Nero 2", true], ["Nero", false]] as const)("esperienza condivisa e dopo una cattura: %s", (_, seguiti) => {
  const { codice, posti, spazio } = lottaFinta(seguiti);
  const punti = puntiEsperienza(codice)!;

  it("trova ogni punto", () => {
    expect(punti).toMatchObject({
      inizio: posti["divide"], spazio, seguiti, annuncio: posti["consegna"]! + 0x62, messaggio: posti["messaggio"], controllo: posti["giro"]! + 0x5e,
      controlla: posti["controlla"], permessa: posti["permessa"], inCampo: posti["inCampo"], guadagna: posti["guadagna"],
    });
  });

  it.each([[true, true], [true, false], [false, true]])("condividi %s, cattura %s: sta nel suo posto e cambia solo quello che serve", (condividi, cattura) => {
    const ritocchi = ritocchiEsperienza(punti, BASE, { condividi, cattura })!;
    expect(ritocchi).toHaveLength(1 + Number(condividi) + Number(cattura));
    const nuovo = applica(codice.slice(), ritocchi);
    const [dentro, fuori] = [(p: number) => p >= punti.inizio && p < punti.inizio + spazio, [] as number[]];
    nuovo.forEach((b, p) => { if (b !== codice[p] && !dentro(p)) fuori.push(p); });
    const chiamate = [...condividi ? [punti.annuncio] : [], ...cattura ? [punti.controllo] : []];
    expect(fuori.every((p) => chiamate.some((c) => p >= c && p < c + 4))).toBe(true);
    for (const c of chiamate) expect(dentro(arrivoDi(nuovo, c))).toBe(true);
    expect(ritocchi[0]![1].length).toBe(spazio);
  });

  it("chiede se è un Uovo prima di dargli esperienza: ha i PS, ma non lotta", () => {
    const nuovo = applica(codice.slice(), ritocchiEsperienza(punti, BASE, { condividi: true, cattura: true })!);
    const chieste = chiamateTra(nuovo, punti.inizio, punti.inizio + spazio).filter((c) => c.arrivo === posti["J"]);
    // MOVS R1, #0x4c e MOVS R2, #0, subito prima della chiamata.
    expect(chieste.filter((c) => u16(nuovo, c.pos - 4) === 0x214c && u16(nuovo, c.pos - 2) === 0x2200)).toHaveLength(1);
  });

  it("non tocca un codice diverso da quello previsto", () => {
    for (const nome of ["divide", "consegna", "controlla", "giro", "lancio"]) {
      const altro = codice.slice();
      const da = posti[nome]! + (nome === "controlla" ? 0x14 : 0x42);
      altro.fill(0, da, da + 0x60);
      expect(puntiEsperienza(altro), nome).toBeNull();
    }
    // Una sola chiamata che porta altrove basta per lasciar perdere.
    const storto = codice.slice();
    const [a, b] = [0x23e, 0x264].map((d) => posti["divide"]! + (seguiti ? d : d - 0x30)) as [number, number];
    storto.set(storto.slice(b, b + 4), a);
    expect(puntiEsperienza(storto)).toBeNull();
  });

  it("il codice scritto è quello già provato", () => {
    const impronte = [[true, true], [true, false], [false, true]].map(([condividi, cattura]) => createHash("sha256")
      .update(ritocchiEsperienza(punti, BASE, { condividi: condividi!, cattura: cattura! })![0]![1]).digest("hex").slice(0, 12));
    expect(impronte).toEqual(IMPRONTE[seguiti ? "seguiti" : "primi"]);
  });
});

/** I testi del gioco: 37 righe per le opzioni, e i nomi degli strumenti. */
const OPZIONI = Array.from({ length: 37 }, (_, i) => (i === 31 ? "Salva prima\ufffedegli infrarossi" : i === 32 ? "Hai già\ufffeun salvataggio" : i === 34 ? "SÌ" : i === 35 ? "NO" : `Riga ${i}`));
const STRUMENTI = Array.from({ length: 640 }, (_, i) => (i === 216 ? "Condividi esp." : i === 84 ? "Pietraidrica" : `Strumento ${i}`));
const conTesti = (strumenti: number, dove: number) => Array.from({ length: 120 }, (_, i) => cifra(i === strumenti ? STRUMENTI : i === dove ? OPZIONI : ["Altro"]));
const codiceIntero = (seguiti: boolean) => {
  const intero = new Uint8Array(0x20400);
  const { codice } = lottaFinta(seguiti);
  intero.set(codice, 0x100);
  return intero;
};
describe.each(["IREI", "IRDI", "IRBI", "IRAI"])("creazione della ROM con le due novità: %s", (gioco) => {
  const profilo = PROFILI.find((p) => p.codice === gioco)!;
  const seguiti = "IRE IRD".includes(gioco.slice(0, 3));
  const dove = seguiti ? 32 : 29;
  const crea = (dentro = codiceIntero(seguiti), testi = conTesti(profilo.testi.strumenti, dove)) => {
    const rom = romDiGioco(profilo, { [profilo.archivi.testi]: testi }, { 7: [chiudiBlz(dentro), true] }, { 7: BASE });
    scriviU32(rom, 0x1000 + 7 * 32 + 8, dentro.length); // quanto occupa una volta aperto: è così che si trova quello della lotta
    return new Blob([rom]);
  };
  const scelte = (extra: Extra[]): Opzioni => ({ ...PREDEFINITE, evoluzioniSenzaScambi: false, extra, seme: "ESPERIENZA" });
  const riletta = async (rom: Blob) => {
    const nuova = await apriRom(rom);
    const testi = apriNarc(await leggiFile(nuova, idDi(nuova, profilo.archivi.testi)));
    return { codice: (await apriOverlay(nuova, 7)).dati, testi, righe: leggiTesto(testi.file[dove]!) };
  };

  it("entrano insieme, e nelle opzioni del gioco compare la voce giusta", async () => {
    const { rom, riepilogo } = await generaRom(crea(), scelte(["condividi", "cattura"]));
    expect(riepilogo.comodita).toMatchObject({ fatte: ["condividi", "cattura"], mancate: [] });
    const { codice, righe } = await riletta(rom);
    const prima = codiceIntero(seguiti);
    const atteso = applica(prima.slice(), ritocchiEsperienza(puntiEsperienza(prima)!, BASE, { condividi: true, cattura: true })!);
    expect(Buffer.from(codice).equals(Buffer.from(atteso))).toBe(true);
    expect([righe[7], righe[23], righe[24]]).toEqual(["Condividi esp.", "SÌ", "NO"]);
    expect(righe[31]).toBe("Anche chi non lotta riceve metà\ufffedell'esperienza di chi lotta.");
    expect(righe.filter((r, i) => r !== OPZIONI[i])).toHaveLength(4);
    for (const lingua of ["it", "en"] as const) {
      for (const e of ["condividi", "cattura"] as const) expect(testoRiepilogo(riepilogo, lingua)).toContain(TESTI[lingua].novita.voci[e].testo);
    }
  });

  it("da sole: la cattura non tocca i testi, la condivisione non aggancia la cattura", async () => {
    const [sola, senza] = await Promise.all([generaRom(crea(), scelte(["cattura"])), generaRom(crea(), scelte([]))]);
    expect(sola.riepilogo.comodita.fatte).toEqual(["cattura"]);
    expect((await riletta(sola.rom)).righe).toEqual(OPZIONI);
    expect(Buffer.from((await riletta(senza.rom)).codice).equals(Buffer.from(codiceIntero(seguiti)))).toBe(true);
  });

  it("se i testi o il codice sono diversi dal previsto, mancano e viene detto", async () => {
    const altriTesti = conTesti(profilo.testi.strumenti, dove).map((f, i) => (i === dove ? cifra(OPZIONI.slice(1)) : f));
    const uno = await generaRom(crea(undefined, altriTesti), scelte(["condividi", "cattura"]));
    expect(uno.riepilogo.comodita).toMatchObject({ fatte: ["cattura"], mancate: ["condividi"] });
    const due = await generaRom(crea(new Uint8Array(0x20400)), scelte(["condividi", "cattura"]));
    expect(due.riepilogo.comodita).toMatchObject({ fatte: [], mancate: ["condividi", "cattura"] });
    expect((await riletta(due.rom)).righe).toEqual(OPZIONI);
  });
});
it("la voce ha una spiegazione che sta nello spazio in ogni lingua", () => {
  for (const [lingua, righe] of Object.entries(SPIEGAZIONI)) for (const r of righe) expect(r.length, `${lingua}: ${r}`).toBeLessThanOrEqual(36);
  expect(new Set(PROFILI.map((p) => p.lingua))).toEqual(new Set(Object.keys(SPIEGAZIONI)));
});
