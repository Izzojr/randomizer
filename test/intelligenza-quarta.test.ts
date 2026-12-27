import { describe, expect, it } from "vitest";
import { scriviU32, u32, type Byte } from "../src/core/binario.ts";
import { apriBlz } from "../src/core/compressione.ts";
import { apriRom, leggiFile } from "../src/core/nds.ts";
import { idFile, overlayCompresso, voceOverlay } from "../src/core/overlay.ts";
import { apriArchivi } from "../src/dati/archivi.ts";
import { ATTACCHI, CLIMA, correggiScript } from "../src/dati/intelligenza-quarta.ts";
import { PROFILI_QUARTA } from "../src/giochi/quarta.ts";
import { generaRom } from "../src/random/genera.ts";
import { opzioniDa } from "../src/random/opzioni.ts";
import { testoRiepilogo } from "../src/random/riepilogo.ts";
import { PENSIERI, romQuarta } from "./dati-quarta.ts";

/** Codice inventato con dentro le due parti dello script; i salti verso l'esterno portano a due punti riconoscibili. */
const [INIZIO_ATTACCHI, INIZIO_CLIMA, DEBOLE, COMPAGNO, PAROLE] = [500, 900, 1200, 1210, 0x2c00];
function pensieri(): Byte {
  const parole = Int32Array.from({ length: PAROLE }, (_, i) => (i * 7919) % 1000);
  parole.set([4, -1, 77], DEBOLE);
  parole.set([77], COMPAGNO);
  const metti = (modello: readonly (number | null)[], inizio: number, uscite: number[]) =>
    modello.forEach((p, k) => { parole[inizio + k] = p ?? uscite.shift()! - (inizio + k + 1); });
  metti(ATTACCHI, INIZIO_ATTACCHI, [COMPAGNO, DEBOLE]);
  metti(CLIMA, INIZIO_CLIMA, [COMPAGNO]);
  const d = new Uint8Array(PAROLE * 4);
  parole.forEach((p, i) => scriviU32(d, i * 4, p >>> 0));
  return d;
}

interface Turno { effetto?: number; danno?: 0 | 1 | 2; efficacia?: number; ko?: boolean; entrato?: boolean; turno?: number; clima?: number; compagno?: boolean }
/** Interprete dei comandi usati qui, con il comportamento del gioco. `caso`: da 0 a 255. */
function punti(codice: Byte, inizio: number, t: Turno, caso: number): number {
  const leggi = (i: number) => u32(codice, i * 4) | 0;
  let [pc, voto, letto] = [inizio, 100, 0];
  const se = (vero: boolean) => { const salto = leggi(pc++); if (vero) pc += salto; };
  for (let passi = 0; passi < 60; passi++) {
    const c = leggi(pc++);
    if (c === 77) return voto;
    if (c === 76) se(true);
    else if (c === 81) se(t.compagno ?? false);
    else if (c === 29) letto = t.turno ?? 0;
    else if (c === 40) letto = t.effetto ?? 0;
    else if (c === 46) letto = t.clima ?? 0;
    else {
      const a = leggi(pc++);
      if (c === 4) voto += a;
      else if (c === 32) letto = t.danno ?? 0;
      else if (c === 67) letto = Number(t.entrato ?? false);
      else if (c === 0) se(caso < a);
      else if (c === 19) se(letto === a);
      else if (c === 20) se(letto !== a);
      else if (c === 43) se((t.efficacia ?? 40) === a);
      else if (c === 47) se((t.effetto ?? 0) === a);
      else if (c === 53) se(t.ko ?? false);
      else if (c === 26) {
        const elenco = pc + 1 + a;
        let k = elenco;
        while (leggi(k) !== -1 && leggi(k) !== letto) k++;
        se(leggi(k) === -1);
      } else throw new Error(`Comando ${c} inatteso`);
    }
  }
  throw new Error("Lo script non finisce");
}

describe("avversari della quarta generazione", () => {
  const vecchio = pensieri();
  const nuovo = correggiScript(vecchio)!.codice;
  const media = (codice: Byte, inizio: number, t: Turno) =>
    Array.from({ length: 256 }, (_, k) => punti(codice, inizio, t, k)).reduce((a, b) => a + b) / 256;
  const attacco = (t: Turno, codice = nuovo) => media(codice, INIZIO_ATTACCHI, t);
  const apertura = (t: Turno, codice = nuovo) => media(codice, INIZIO_CLIMA, t);

  it("cambia solo le due parti previste, senza allungare niente", () => {
    expect(nuovo).toHaveLength(vecchio.length);
    const dentro = (i: number) => (i >= INIZIO_ATTACCHI && i < INIZIO_ATTACCHI + ATTACCHI.length) || (i >= INIZIO_CLIMA && i < INIZIO_CLIMA + CLIMA.length);
    for (let i = 0; i < PAROLE; i++) if (!dentro(i)) expect(u32(nuovo, i * 4)).toBe(u32(vecchio, i * 4));
    expect(correggiScript(nuovo)).toBeNull();
    expect(correggiScript(new Uint8Array(4096))).toBeNull();
  });

  it("l'attacco più forte contro una debolezza batte le mosse di supporto", () => {
    const premio = 100 + 2 * 205 / 256;
    expect(attacco({ danno: 2, efficacia: 80 }, vecchio)).toBe(100);
    expect(attacco({ danno: 2, efficacia: 80 })).toBeCloseTo(premio);
    expect(attacco({ danno: 2, efficacia: 160 })).toBeCloseTo(premio);
    expect(attacco({ danno: 2, efficacia: 40 })).toBe(100);
    expect(attacco({ danno: 1, efficacia: 160 })).toBe(99);
    // Tossina contro un tipo debole al Veleno non è un attacco.
    expect(attacco({ danno: 0, efficacia: 80 })).toBe(100);
    expect(attacco({ danno: 2, efficacia: 160, compagno: true })).toBe(100);
  });

  it("chi manda KO e chi rischia si comportano come prima", () => {
    for (const effetto of [0, 7, 103, 148]) expect(attacco({ effetto, ko: true })).toBe(attacco({ effetto, ko: true }, vecchio));
    for (const effetto of [7, 170, 248]) expect(attacco({ effetto, danno: 0 })).toBe(attacco({ effetto, danno: 0 }, vecchio));
    expect(attacco({ effetto: 103, ko: true })).toBe(106);
  });

  it("chi entra prepara il campo, anche a lotta iniziata", () => {
    const [PIOGGIA, DISTORTOZONA, RIFLESSO, CONGIURA] = [136, 259, 65, 53];
    expect(apertura({ effetto: PIOGGIA, entrato: true, turno: 0 }, vecchio)).toBe(105);
    expect(apertura({ effetto: PIOGGIA, entrato: true, turno: 6 }, vecchio)).toBe(100);
    for (const turno of [0, 6]) {
      for (const effetto of [115, PIOGGIA, 137, 164, DISTORTOZONA]) expect(apertura({ effetto, entrato: true, turno })).toBe(105);
      for (const effetto of [RIFLESSO, 35, 112, 249, 266]) expect(apertura({ effetto, entrato: true, turno })).toBe(103);
      expect(apertura({ effetto: CONGIURA, entrato: true, turno })).toBeCloseTo(100 + 2 * 166 / 256);
      expect(apertura({ effetto: 0, entrato: true, turno })).toBe(100);
    }
    expect(apertura({ effetto: PIOGGIA })).toBe(100);
    expect(apertura({ effetto: PIOGGIA, entrato: true, compagno: true })).toBe(100);
  });

  it("nella ROM: lo script si trova da solo e le squadre con una strategia lo usano", async () => {
    const profilo = PROFILI_QUARTA.find((p) => p.codice === "CPUI")!;
    const originale = new Blob([romQuarta(profilo, undefined, { pensieri: vecchio })]);
    const { rom, riepilogo } = await generaRom(originale, opzioniDa("P3.L3.E1.G0.W10.X0.SEME")!);
    expect([riepilogo.aperture, riepilogo.attaccoMigliore]).toEqual([true, true]);
    const letta = await apriRom(rom);
    const { voce } = await voceOverlay(letta, PENSIERI);
    expect(overlayCompresso(voce)).toBe(true);
    expect(apriBlz(await leggiFile(letta, idFile(voce)))).toEqual(nuovo);
    const { record } = await apriArchivi(letta, profilo);
    for (const s of riepilogo.lotte.squadre) {
      const scheda = record.file[s.allenatore]!;
      if (s.strategia) expect(scheda[13]! & 2).toBe(2);
      expect(scheda[12]! & 8).toBe(0);
    }
    // `includes`, non `toContain`: in caso di errore il testo intero riempirebbe lo schermo.
    const testo = testoRiepilogo(riepilogo);
    expect(testo.includes("AVVERSARI PIÙ FURBI")).toBe(true);
    expect(testo.includes("la Distortozona, gli schermi")).toBe(riepilogo.lotte.squadre.some((q) => q.strategia));
    // La Normale non tocca il codice.
    const normale = await generaRom(originale, opzioniDa("P3.L2.E1.G0.W0.X0.SEME")!);
    expect(normale.riepilogo.aperture).toBe(false);
  }, 60_000);
});
