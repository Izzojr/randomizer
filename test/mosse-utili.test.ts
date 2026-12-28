// "Mosse più utili": che cosa imparano i Pokémon di chi gioca. In Facile e Normale gli avversari non devono cambiare di una mossa.
import { describe, expect, it } from "vitest";
import { scriviU16, u16, type Byte } from "../src/core/binario.ts";
import { apriNarc } from "../src/core/narc.ts";
import { apriRom, leggiFile } from "../src/core/nds.ts";
import { CON_MOSSE, CON_STRUMENTO, postiSquadra } from "../src/dati/allenatori.ts";
import { apriArchivi } from "../src/dati/archivi.ts";
import { leggiMosse } from "../src/dati/mosse.ts";
import { leggiSpecie } from "../src/dati/specie.ts";
import { PROFILI, type Profilo } from "../src/giochi/profili.ts";
import { PROFILI_QUARTA } from "../src/giochi/quarta.ts";
import { leggiAtlante } from "../src/random/atlante.ts";
import { analizzaFamiglie } from "../src/random/famiglie.ts";
import { generaRom } from "../src/random/genera.ts";
import { COPERTURA, fileDellaForma, INIZIO, INUTILI, mosseIniziali, mossePiuUtili, RITARDO, tettoNuove } from "../src/random/mosse-utili.ts";
import { SCOMODE } from "../src/random/mosse-studiate.ts";
import { codiceDa, NOMI_EXTRA, opzioniDa, RINFORZI } from "../src/random/opzioni.ts";
import { testoBoss, testoRiepilogo } from "../src/random/riepilogo.ts";
import { livelloAmmesso, traditrice } from "../src/random/traditrici.ts";
import * as cinque from "./dati-finti.ts";
import { romQuarta } from "./dati-quarta.ts";
import { fintoNarc } from "./finta-rom.ts";

const [PREVEGGENZA, SPLASH, RUGGITO, PROTEZIONE, AUTODISTRUZIONE] = [193, 150, 45, 182, 120];
/** Tuononda, Tossina, Danzaspada e le altre che nel gioco non fanno danno. */
const DI_STATO = new Set([RUGGITO, PROTEZIONE, 14, 86, 92, 113, 115, 164, 261, 339, 347, 355, 397, ...INUTILI]);
/** Mosse inventate, ma con lo stesso formato del gioco: una su quattro non fa danno, e ogni tipo ne ha di deboli e di forti. */
const mosse = (): Byte[] => Array.from({ length: 560 }, (_, id) => {
  const m = new Uint8Array(36);
  const stato = id % 4 === 0 || DI_STATO.has(id);
  m.set([id % 17, 0, stato ? 0 : 1 + (id % 2), stato ? 0 : 35 + ((Math.floor(id / 17) * 13) % 75), id % 10 === 0 ? 80 : 100, 20], 0);
  return m;
});
/** Elenchi lunghi come quelli veri: metà mosse del proprio tipo, mosse inutili sparse, Ruggito, Protezione, e l'ultima mossa anche al livello 90. */
const elenco = (id: number): [number, number][] => {
  const voci: [number, number][] = [[33 + (id % 5), 1], [RUGGITO, 1], [id % 3 ? PREVEGGENZA : SPLASH, 4]];
  const quante = 5 + (id % 13);
  for (let i = 0; i < quante; i++) voci.push([i % 2 ? 200 + ((id * 11 + i * 23) % 290) : 204 + 17 * ((id * 3 + i) % 16) + (id % 17), 8 + Math.floor((i * (40 + (id % 45))) / quante)]);
  if (id % 4 === 0) voci.push([PROTEZIONE, 30]);
  if (id % 6 === 0) voci.push([AUTODISTRUZIONE, 6]);
  return [...new Map(voci.map((v) => [v[0], v])).values()].sort((a, b) => a[1] - b[1]);
};
const apprese = (): Byte[] => Array.from({ length: cinque.SPECIE }, (_, id) => {
  const voci = id === 0 ? [] : elenco(id);
  const d = new Uint8Array(voci.length * 4 + 4).fill(0xff);
  voci.forEach(([m, l], i) => { scriviU16(d, i * 4, m); scriviU16(d, i * 4 + 2, l); });
  return d;
});

const [PRIMA, MOSSE] = [apriNarc(fintoNarc(apprese())), apriNarc(fintoNarc(mosse()))];
const specie = leggiSpecie(apriNarc(fintoNarc(cinque.statistiche())), apriNarc(fintoNarc(cinque.evoluzioni())));
const dati = leggiMosse(PRIMA, MOSSE);
const crea = (lega: number, seme = "PROVA") => mossePiuUtili(PRIMA, specie, analizzaFamiglie(specie), dati, 649, seme, lega).elenchi;
/** Quelli che restano come nel gioco: Ditto, Unown e simili. */
const FERMI = new Set([132, 201, 202, 235, 360]);

describe("elenchi delle mosse", () => {
  it.each([46, 57, 82])("con la Lega al livello %i: vanno via solo le inutili e si finisce in tempo", (lega) => {
    const massimo = Math.max(...PRIMA.file.map((d) => d.length));
    for (const { specie: id, voci, nuove } of crea(lega)) {
      if (FERMI.has(id)) {
        expect(voci).toEqual(elenco(id));
        continue;
      }
      const numeri = voci.map(([m]) => m);
      expect(numeri.filter((m) => INUTILI.has(m)), `${id}`).toEqual([]);
      expect(elenco(id).map(([m]) => m).filter((m) => !INUTILI.has(m) && !numeri.includes(m)), `${id}`).toEqual([]);
      expect(new Set(numeri).size).toBe(numeri.length);
      expect(voci.length * 4 + 4).toBeLessThanOrEqual(massimo);
      expect(voci.map(([, l]) => l)).toEqual(voci.map(([, l]) => l).sort((a, b) => a - b));
      expect(voci.at(-1)![1], `${id}`).toBeLessThanOrEqual(lega);
      // L'inizio resta com'era; chi può rovinare una partita aspetta il suo momento, ma non molto di più.
      for (const [m, l] of elenco(id)) {
        if (l > INIZIO || INUTILI.has(m)) continue;
        const [ora, ammessa] = [voci.find(([x]) => x === m)![1], livelloAmmesso(m)];
        if (l >= ammessa) expect(ora, `${id}: ${m}`).toBe(l);
        else expect(ora >= ammessa && ora <= ammessa + RITARDO.altre, `${id}: ${m} al ${ora}`).toBe(true);
      }
      for (const [m, l] of voci) expect(traditrice(m, l), `${id}: ${m} al ${l}`).toBe(false);
      // Niente colpi enormi nei primi livelli.
      for (const [m, l] of voci) if (nuove.includes(m) && dati.mossa(m).categoria !== 0) expect(dati.mossa(m).potenza).toBeLessThanOrEqual(tettoNuove(l));
    }
  });
  it("nessuna mossa arriva troppo più tardi che nel gioco, e le mosse non si ammucchiano", () => {
    expect(RITARDO).toEqual({ forti: 5, altre: 10 });
    for (const lega of [46, 82]) {
      let ammucchiate = 0;
      for (const { specie: id, voci } of crea(lega)) {
        if (FERMI.has(id)) continue;
        const { tipi, attacco, attaccoSpeciale } = specie[id]!;
        for (const [m, l] of voci) {
          const suo = elenco(id).find(([x]) => x === m)?.[1];
          if (suo === undefined || l <= INIZIO) continue;
          // Chi evolve la impara quando la imparava la forma di prima.
          const padre = specie.find((s) => s.evoluzioni.some((e) => e.specie === id));
          const prima = Math.max(suo, padre ? elenco(padre.id).find(([x]) => x === m)?.[1] ?? 0 : 0);
          const x = dati.mossa(m);
          const resa = x.potenza * x.precisione / 100 * (x.categoria === 1 ? attacco : attaccoSpeciale) / Math.max(attacco, attaccoSpeciale);
          const forte = x.categoria !== 0 && !SCOMODE.has(m) && tipi.includes(x.tipo) && resa >= 60;
          expect(l - Math.max(prima, livelloAmmesso(m)), `${id}: ${m}`).toBeLessThanOrEqual(forte ? RITARDO.forti : RITARDO.altre);
        }
        const dopo = voci.map(([, l]) => l).filter((l) => l > INIZIO);
        if (dopo.some((l) => dopo.filter((x) => x === l).length > 2)) ammucchiate++;
      }
      expect(ammucchiate).toBeLessThan(7);
    }
  });
  it("entro il livello 20 quasi tutti hanno un attacco del proprio tipo e uno di un altro", () => {
    const conta = (mosseDi: (id: number) => (readonly [number, number])[]) => {
      const base = specie.filter((s) => s.id > 0 && s.id <= 649 && s.forza > 0 && !FERMI.has(s.id) && !Object.values(cinque.EVOLUZIONI).flat().some(([, , a]) => a === s.id));
      const ha = (id: number, proprio: boolean) => mosseDi(id).some(([m, l]) => l <= INIZIO && dati.mossa(m).categoria !== 0
        && (proprio ? specie[id]!.tipi.includes(dati.mossa(m).tipo) : !specie[id]!.tipi.includes(dati.mossa(m).tipo) && dati.mossa(m).tipo !== 0));
      return [true, false].map((proprio) => base.filter((s) => ha(s.id, proprio)).length / base.length);
    };
    const nuovi = new Map(crea(57).map((e) => [e.specie, e.voci]));
    const [prima, dopo] = [conta(elenco), conta((id) => nuovi.get(id)!)];
    expect(COPERTURA.livello).toBeLessThanOrEqual(INIZIO);
    expect(dopo[0]).toBeGreaterThan(Math.max(0.9, prima[0]!));
    expect(dopo[1]).toBeGreaterThan(Math.max(0.85, prima[1]!));
  });
  it("stesso seme, stesse mosse; seme diverso, mosse nuove diverse", () => {
    expect(crea(57)).toEqual(crea(57));
    const nuove = (seme: string) => crea(57, seme).map((e) => e.nuove.join());
    const altre = nuove("ALTRO");
    expect(nuove("PROVA").filter((n, i) => n && n !== altre[i]).length).toBeGreaterThan(200);
  });
  it("chi non ha mosse scritte riceve le ultime quattro, come fa il gioco", () => {
    const file = Uint8Array.from([33, 0, 1, 0, 45, 0, 1, 0, 10, 0, 5, 0, 11, 0, 5, 0, 12, 0, 9, 0, 13, 0, 30, 0, 255, 255, 255, 255]);
    expect(mosseIniziali({ file: [new Uint8Array(4), file] } as never, 1, 9)).toEqual([45, 10, 11, 12]);
    expect(mosseIniziali({ file: [new Uint8Array(4), file] } as never, 1, 1)).toEqual([33, 45]);
  });
  it("ogni forma ha il suo elenco", () => {
    const statistiche = { file: [new Uint8Array(76), new Uint8Array(76)] } as never as Parameters<typeof fileDellaForma>[2];
    scriviU16(statistiche.file[1]!, 0x1c, 700);
    statistiche.file[1]![0x20] = 3;
    expect([0, 1, 2, 3].map((f) => fileDellaForma(1, f, statistiche, 5))).toEqual([1, 700, 701, 1]);
    expect([fileDellaForma(413, 2, statistiche, 4), fileDellaForma(422, 1, statistiche, 4)]).toEqual([500, 422]);
  });
});

/** Che cosa manda in campo ogni allenatore, mosse comprese: scritte, o quelle che il gioco darebbe da solo. */
async function squadreDi(rom: Blob, profilo: Profilo, originale: Blob) {
  const { record, squadre } = await apriArchivi(await apriRom(rom), profilo);
  const { mosseApprese, statistiche } = await apriArchivi(await apriRom(originale), profilo);
  return record.file.map((scheda, id) => postiSquadra(scheda, squadre.file[id]!).map((p) => {
    const d = squadre.file[id]!;
    const [chi, forma, dopo] = [u16(d, p + 4), u16(d, p + 6), scheda[0]! & CON_STRUMENTO ? 10 : 8];
    const sue = scheda[0]! & CON_MOSSE ? [0, 2, 4, 6].map((k) => u16(d, p + dopo + k))
      : mosseIniziali(mosseApprese, fileDellaForma(chi, forma, statistiche, profilo.generazione), d[p + 2]!);
    return [chi, forma, d[p + 2], d[p], scheda[0]! & CON_STRUMENTO ? u16(d, p + 8) : 0, ...sue.filter((m) => m > 0)].join();
  }));
}
const platino = PROFILI_QUARTA.find((p) => p.codice.startsWith("CPU"))!;

describe("partite con le mosse più utili", () => {
  const nero2 = () => cinque.romDiGioco(PROFILI[0]!, {
    [PROFILI[0]!.archivi.mosseApprese]: apprese(), [PROFILI[0]!.archivi.mosse]: mosse(),
  });
  it.each([
    ["Nero 2, Normale", PROFILI[0]! as Profilo, nero2, "P3.L2.E1.G0.W0.X0.A0.N1"],
    ["Nero 2, Facile", PROFILI[0]! as Profilo, nero2, "P3.L1.E1.G0.W0.X0.A0.N1"],
    ["Platino, Normale", platino as Profilo, () => romQuarta(platino), "P3.L2.E1.G0.W0.X0.A0.N1"],
  ] as const)("%s: stessi selvatici e stessi avversari, cambia solo che cosa imparano i Pokémon", async (_, profilo, rom, scelte) => {
    const file = new Blob([rom()]);
    const [senza, con] = [await generaRom(file, opzioniDa(`${scelte}.V6.PROVA`)!), await generaRom(file, opzioniDa(`${scelte}.CL.V6.PROVA`)!)];
    expect(await squadreDi(con.rom, profilo, file)).toEqual(await squadreDi(senza.rom, profilo, file));
    const [a, b] = [await apriRom(senza.rom), await apriRom(con.rom)];
    const permessi = (["mosseApprese", "allenatori", "squadre"] as const).map((n) => a.percorsi.get(profilo.archivi[n])!);
    for (const id of a.percorsi.values()) if (!permessi.includes(id)) expect(await leggiFile(b, id)).toEqual(await leggiFile(a, id));
    // Quello che si legge nelle istruzioni e nella ricerca è quello che c'è nella ROM.
    const { ultima, elenchi } = con.riepilogo.mosseUtili!;
    const lette = leggiMosse((await apriArchivi(b, profilo)).mosseApprese, (await apriArchivi(b, profilo)).mosse);
    expect(ultima).toBeGreaterThanOrEqual(20);
    for (const { specie: id, voci } of elenchi) expect(lette.note(id, 100)).toEqual([...new Set(voci.map(([m]) => m))]);
    expect(con.atlante.apprese!.elenchi[1]).toHaveLength(elenchi[0]!.voci.length);
    expect(leggiAtlante(JSON.parse(JSON.stringify(con.atlante)))).toEqual(con.atlante);
    expect(testoRiepilogo(con.riepilogo)).toContain(`entro il livello ${ultima}`);
    // Stessi boss. Chi usava le mosse del suo livello ora le ha scritte nella ROM, quindi le istruzioni le elencano.
    const [righe, prima] = [con, senza].map((x) => testoBoss(x.riepilogo).split("\n").slice(3)) as [string[], string[]];
    expect(righe).toHaveLength(prima.length);
    expect(righe.filter((r, i) => r !== prima[i] && !r.startsWith(`${prima[i]}: `))).toEqual([]);
    expect([senza.riepilogo.mosseUtili, senza.atlante.apprese]).toEqual([null, undefined]);
  }, 40_000);
  it.each([
    ["Nero 2", PROFILI[0]! as Profilo, nero2], ["Platino", platino as Profilo, () => romQuarta(platino)],
  ] as const)("%s, Hardcore: gli allenatori normali tengono livelli e numero di Pokémon", async (_, profilo, rom) => {
    const file = new Blob([rom()]);
    const [senza, con] = await Promise.all(["", ".CL"].map((x) => generaRom(file, opzioniDa(`P6.L4.E1.G0.W10.X1.A0.N1${x}.V6.PROVA`)!)));
    const forma = (r: typeof senza) => r!.riepilogo.lotte.squadre.map((s) => [s.allenatore, s.pokemon.map((p) => p.livello)]);
    expect(forma(con)).toEqual(forma(senza));
    expect(con!.riepilogo.mosseUtili).not.toBeNull();
    const boss = new Set(profilo.limiti.boss);
    const uguali = (r: typeof senza) => r!.riepilogo.lotte.squadre.filter((s) => !boss.has(s.allenatore) && !s.strategia);
    const altre = new Map(uguali(senza).map((s) => [s.allenatore, s.pokemon]));
    for (const s of uguali(con)) if (altre.has(s.allenatore)) expect(s.pokemon).toEqual(altre.get(s.allenatore));
  }, 40_000);
  it("si accende con una lettera sola, e non è una comodità", () => {
    expect(opzioniDa("P3.L2.E1.G0.W0.X0.A0.N0.R0.S0.CL.V6.PROVA")?.extra).toEqual(["mosse"]);
    expect(codiceDa(opzioniDa("P3.L2.E1.G0.W0.X0.A0.N0.CMTL.V6.PROVA")!)).toContain(".CMTL.V6.");
    expect(NOMI_EXTRA.at(-1)).toBe("mosse");
    expect(RINFORZI).toEqual(["mosse"]);
  });
  it("un atlante con mosse senza senso viene rifiutato", async () => {
    const { atlante } = await generaRom(new Blob([nero2()]), opzioniDa("P1.L1.E0.G0.W0.X0.A0.N1.CL.V6.PROVA")!);
    expect(leggiAtlante(atlante)).toBe(atlante);
    for (const apprese of [{ elenchi: { 1: [[1, 2]] }, nomi: {} }, { elenchi: { 1: [["x", 1, 0]] }, nomi: {} }, { elenchi: {}, nomi: { 1: 5 } }, 3]) {
      expect(leggiAtlante({ ...atlante, apprese })).toBeNull();
    }
  });
});
