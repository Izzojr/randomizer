// Mosse che possono rovinare una partita in un turno: assenti all'inizio del viaggio (codici dalla versione 5).
import { describe, expect, it } from "vitest";
import { apriRom } from "../src/core/nds.ts";
import { u16 } from "../src/core/binario.ts";
import { apriArchivi } from "../src/dati/archivi.ts";
import { CON_MOSSE, passo, postiSquadra } from "../src/dati/allenatori.ts";
import { posti } from "../src/dati/incontri.ts";
import { leggiMosse, type DatiMosse } from "../src/dati/mosse.ts";
import { efficacia } from "../src/dati/tipi.ts";
import { generaRom } from "../src/random/genera.ts";
import { opzioniDa } from "../src/random/opzioni.ts";
import { tradisce, traditrice } from "../src/random/traditrici.ts";
import { romDiGioco } from "./dati-finti.ts";

const [AZIONE, SONICBOOM, IRA_DI_DRAGO, AUTODISTRUZIONE, ESPLOSIONE, DESTINO, ABISSO] = [33, 49, 82, 120, 153, 194, 90];

describe("mosse traditrici", () => {
  it("sono vietate solo finché possono decidere da sole la lotta", () => {
    expect([SONICBOOM, IRA_DI_DRAGO, AUTODISTRUZIONE, ESPLOSIONE, DESTINO, ABISSO].map((m) => traditrice(m, 9))).toEqual(Array(6).fill(true));
    expect([traditrice(IRA_DI_DRAGO, 19), traditrice(IRA_DI_DRAGO, 20), traditrice(SONICBOOM, 10)]).toEqual([true, false, false]);
    expect([traditrice(AUTODISTRUZIONE, 29), traditrice(AUTODISTRUZIONE, 30), traditrice(AZIONE, 1)]).toEqual([true, false, false]);
  });

  it("contano solo le ultime quattro mosse, a ogni livello in cui la specie compare", () => {
    const mosse = { note: (_: number, l: number) => [AZIONE, 1, 2, 3, 4, 5].slice(0, 2).concat(l >= 12 ? [AUTODISTRUZIONE] : [], l >= 15 ? [6, 7, 8, 9] : []) } as unknown as DatiMosse;
    expect([tradisce(1, 5, 11, mosse), tradisce(1, 5, 12, mosse), tradisce(1, 15, 17, mosse)]).toEqual([false, true, false]);
  });
});

/** Le mosse che il gioco dà a un selvatico o a un allenatore senza mosse assegnate, partita per partita. */
async function partita(codice: string) {
  const { rom, profilo, riepilogo } = await generaRom(new Blob([romDiGioco()]), opzioniDa(codice)!);
  const { incontri, record, squadre, mosseApprese, mosse } = await apriArchivi(await apriRom(rom), profilo);
  const dati = leggiMosse(mosseApprese, mosse);
  const selvatici = incontri.file.flatMap((d) => posti(d).flatMap((p) => {
    const specie = u16(d, p.pos) & 0x7ff;
    return specie > 0 && tradisce(specie, d[p.pos + 2]!, Math.max(d[p.pos + 2]!, d[p.pos + 3]!), dati) ? [specie] : [];
  }));
  const allenatori = squadre.file.flatMap((s, id) => postiSquadra(record.file[id]!, s).flatMap((pos) => {
    const [tipo, livello] = [record.file[id]![0]!, s[pos + 2]!];
    const sue = tipo & CON_MOSSE ? [0, 2, 4, 6].map((k) => u16(s, pos + passo(tipo) - 8 + k)) : dati.note(u16(s, pos + 4), livello).slice(-4);
    return sue.some((m) => traditrice(m, livello)) ? [id] : [];
  }));
  return { selvatici, allenatori, riepilogo };
}

describe("partite della versione 5", () => {
  it.each(["P2.L1.E1.G0.W0.X0.A0.N1.R0.S0", "P3.L1.E1.G0.W0.X0.A0.N1.R0.S0", "P5.L2.E1.G0.W10.X0.A0.N1.R0.S0", "P6.L4.E1.G0.W10.X1.A0.N1.R0.S0"])(
    "%s: nessuno le conosce all'inizio, e cambia solo chi le aveva", async (scelte) => {
      const [prima, dopo] = [await partita(`${scelte}.V4.PROVA`), await partita(`${scelte}.V5.PROVA`)];
      if (!scelte.startsWith("P2")) expect(dopo.selvatici).toEqual([]);
      expect(dopo.allenatori).toEqual([]);
      const cambi = (r: typeof prima) => r.riepilogo.zone.flatMap((z) => z.cambi.map((c) => c.a));
      const diversi = cambi(prima).filter((a, i) => a !== cambi(dopo)[i]);
      expect(cambi(dopo)).toHaveLength(cambi(prima).length);
      expect(diversi.length).toBeLessThan(cambi(prima).length * 0.2);
      if (prima.selvatici.length > 0) expect(diversi.length).toBeGreaterThan(0);
    }, 30_000);
});

describe("Magidifesa", () => {
  it("chi la possiede ha sempre almeno quattro punti deboli, anche con i tipi casuali", async () => {
    const { mescolaIdentita, STATISTICHE_QUINTA } = await import("../src/random/identita.ts");
    const statistica = (abilita: number) => {
      const d = new Uint8Array(76).fill(1);
      d.set([6, 7], 6);
      d.set([abilita, 0, 0], 24);
      d[32] = 1;
      return d;
    };
    const scarsi = { 4: 0, 5: 0 };
    for (const versione of [4, 5] as const) {
      for (let i = 0; i < 150; i++) {
        const statistiche = { file: Array.from({ length: 650 }, (_, id) => statistica(id === 292 ? 25 : 1 + id % 20)) };
        const evoluzioni = { file: Array.from({ length: 650 }, () => new Uint8Array(42)) };
        const { tipi, abilita } = mescolaIdentita(statistiche as never, evoluzioni as never, opzioniDa(`P3.L2.E1.G0.W0.X0.A0.N0.R0.S0.CAP.V${versione}.M${i}`)!, STATISTICHE_QUINTA);
        expect([...abilita].filter(([, a]) => a.includes(25))).toEqual([]);
        const deboli = Array.from({ length: 17 }, (_, t) => t).filter((t) => efficacia(t, tipi.get(292)!) > 1).length;
        if (deboli < 4) scarsi[versione]++;
      }
    }
    expect(scarsi[4]).toBeGreaterThan(0);
    expect(scarsi[5]).toBe(0);
  });
});
