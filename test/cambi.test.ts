// I cambi di Pokémon degli avversari: si toccano solo i numeri giusti, e solo se le istruzioni sono quelle attese.
import { describe, expect, it } from "vitest";
import { scriviU16, type Byte } from "../src/core/binario.ts";
import { apriBlz, chiudiBlz } from "../src/core/compressione.ts";
import { apriRom, leggiFile } from "../src/core/nds.ts";
import { idFile, voceOverlay } from "../src/core/overlay.ts";
import { chiama } from "../src/core/thumb.ts";
import { cambiQuarta, cambiQuinta, contiDelleStatistiche, correggiCambiQuinta, UNA_SU } from "../src/dati/cambi.ts";
import { applica } from "../src/dati/comodita.ts";
import { PROFILI } from "../src/giochi/profili.ts";
import { generaRom } from "../src/random/genera.ts";
import { opzioniDa } from "../src/random/opzioni.ts";
import { testoRiepilogo } from "../src/random/riepilogo.ts";
import { romDiGioco } from "./dati-finti.ts";

const scrivi = (codice: Byte, pos: number, parole: readonly number[]) => parole.forEach((n, i) => scriviU16(codice, pos + i * 2, n));
const [DOVE, CHIAMATA, FUNZIONE] = [0x4000, 0x4068, 0x3000];
const CONFRONTO = CHIAMATA + 12;
const UNO_SU_TRE = CONFRONTO + 0x170;

/** Un overlay di lotta finto: il conto delle statistiche con quei registri, poi il dado da 3. */
function lotta({ i = 4, totale = 6, limite = 4, dadi = 1, prima = false, corto = true, scambiati = false } = {}): Byte {
  const codice = new Uint8Array(0x24000).map((_, k) => (k * 37 + (k >> 8) * 11) & 0x1f) as Byte;
  codice.set(chiama(CHIAMATA, FUNZIONE), CHIAMATA);
  const somma = scambiati ? 0x1800 | totale << 6 | totale : 0x1800 | totale << 3 | totale;
  const avanza = corto ? 0x1c40 | i << 3 | i : 0x3001 | i << 8;
  scrivi(codice, CHIAMATA + 4, [...(prima ? [avanza, somma] : [somma, avanza]), 0x2807 | i << 8, 0xd9f7, 0x2800 | totale << 8 | limite, 0xd302, 0x2000]);
  for (let k = 0; k < dadi; k++) scrivi(codice, UNO_SU_TRE - k * 8, [0x2203, 0x2300]);
  return codice;
}
const diversi = (a: Uint8Array, b: Uint8Array) => Array.from(a.keys()).filter((k) => a[k] !== b[k]);

describe("cambi di Pokémon, quinta generazione", () => {
  it("il limite sbagliato diventa quello giusto, con qualunque registro", () => {
    for (const forma of [{}, { i: 5, totale: 7 }, { prima: true }, { corto: false }, { scambiati: true, i: 0, totale: 1 }]) {
      const vecchio = lotta(forma);
      const ritocchi = cambiQuinta(vecchio)!;
      const nuovo = applica(vecchio, ritocchi);
      expect(diversi(vecchio, nuovo)).toEqual([CONFRONTO, UNO_SU_TRE]);
      // Sette statistiche neutre valgono 42: senza potenziamenti si può cambiare, da +4 in su no.
      expect([nuovo[CONFRONTO], nuovo[UNO_SU_TRE]]).toEqual([46, UNA_SU]);
      expect(cambiQuinta(nuovo)).toBeNull();
    }
  });
  it("se il dado non è chiaro si corregge solo il limite; se il conto non c'è o è doppio non si tocca niente", () => {
    for (const dadi of [0, 2]) expect(diversi(lotta({ dadi }), applica(lotta({ dadi }), cambiQuinta(lotta({ dadi }))!))).toEqual([CONFRONTO]);
    expect(cambiQuinta(lotta({ limite: 5 }))).toBeNull();
    expect(cambiQuinta(lotta({ i: 6, totale: 6 }))).toBeNull();
    const doppio = lotta();
    doppio.set(doppio.slice(CHIAMATA, CHIAMATA + 20), DOVE - 0x200);
    expect(cambiQuinta(doppio)).toBeNull();
    expect(contiDelleStatistiche(doppio).length).toBeGreaterThanOrEqual(2);
  });
  it("nella ROM: entra solo nelle partite nuove di Difficile e Hardcore, e le istruzioni lo dicono", async () => {
    const vecchio = lotta();
    const profilo = PROFILI.find((p) => p.codice === "IRBI")!;
    const rom = (dati: Byte) => new Blob([romDiGioco(profilo, {}, { 6: [new Uint8Array(64), false], 7: [chiudiBlz(dati), true] })]);
    // La tabella finta non dice quanto è grande il codice aperto.
    const conMisura = async (dati: Byte) => {
      const intera = new Uint8Array(await rom(dati).arrayBuffer());
      new DataView(intera.buffer).setUint32(0x1000 + 7 * 32 + 8, dati.length, true);
      return new Blob([intera]);
    };
    const cambiati = async (codice: string, dati = vecchio) => {
      const { rom: nuova, riepilogo } = await generaRom(await conMisura(dati), opzioniDa(codice)!);
      const letta = await apriRom(nuova);
      const { voce } = await voceOverlay(letta, 7);
      return { dove: diversi(dati, apriBlz(await leggiFile(letta, idFile(voce)))), testo: testoRiepilogo(riepilogo), cambi: riepilogo.cambi };
    };
    const nuova = await cambiati("P3.L3.E1.G0.W0.X0.A0.N0.R0.S0.V3.SEME");
    expect([nuova.dove, nuova.cambi]).toEqual([[CONFRONTO, UNO_SU_TRE], true]);
    expect(nuova.testo.includes("CAMBI DI POKÉMON: se il tuo ultimo colpo")).toBe(true);
    for (const codice of ["P3.L3.E1.G0.W0.X0.A0.N0.R0.S0.SEME", "P3.L2.E1.G0.W0.X0.A0.N0.R0.S0.V3.SEME"]) {
      const altra = await cambiati(codice);
      expect([altra.dove, altra.cambi, altra.testo.includes("CAMBI DI")]).toEqual([[], null, false]);
    }
    const diversa = await cambiati("P3.L3.E1.G0.W0.X0.A0.N0.R0.S0.V3.SEME", lotta({ limite: 5 }));
    expect([diversa.dove, diversa.cambi, diversa.testo.includes("non è stato possibile migliorarli")]).toEqual([[], false, true]);
    expect(await correggiCambiQuinta(await apriRom(new Blob([romDiGioco(profilo)])), { modifiche: new Map(), altri: [] })).toBeNull();
  });
});

describe("cambi di Pokémon, quarta generazione", () => {
  const INIZIO = 0x800;
  const parole = (dado: number, efficacia: number) => [0x2000 | dado, 0x9000, 0x9801, 0x9902, 0x1c32, 0x2300 | efficacia];
  const crea = ({ altra = FUNZIONE, resiste = 4 } = {}) => {
    const codice = new Uint8Array(0x4000).fill(0xc0) as Byte;
    const una = (pos: number, dado: number, efficacia: number, funzione: number) => {
      scrivi(codice, pos, parole(dado, efficacia));
      codice.set(chiama(pos + 12, funzione), pos + 12);
      scrivi(codice, pos + 16, [0x2800, 0xd003, 0xb006, 0x2001, 0xbdf8]);
    };
    // La stessa funzione serve anche a chi dorme, con altri dadi: lì non si tocca niente.
    una(0x200, 1, 8, FUNZIONE);
    una(0x200 + 26, 1, 4, FUNZIONE);
    una(INIZIO, 2, 8, FUNZIONE);
    una(INIZIO + 26, 3, resiste, altra);
    return codice;
  };
  it("chi resiste entra una volta su due", () => {
    const vecchio = crea();
    expect(diversi(vecchio, applica(vecchio, cambiQuarta(vecchio)!))).toEqual([INIZIO + 26]);
    expect(applica(vecchio, cambiQuarta(vecchio)!)[INIZIO + 26]).toBe(UNA_SU);
  });
  it("con una forma diversa non si tocca niente", () => {
    expect(cambiQuarta(crea({ altra: FUNZIONE + 64 }))).toBeNull();
    expect(cambiQuarta(crea({ resiste: 5 }))).toBeNull();
    expect(cambiQuarta(new Uint8Array(2048))).toBeNull();
  });
});
