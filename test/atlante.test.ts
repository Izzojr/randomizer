import { describe, expect, it } from "vitest";
import { apriRom } from "../src/core/nds.ts";
import { disegnaIcona, leggiIcone, valideIcone } from "../src/dati/icone.ts";
import { PROFILI, TUTTI_I_PROFILI, type ProfiloQuarta } from "../src/giochi/profili.ts";
import { leggiAtlante } from "../src/random/atlante.ts";
import { generaRom } from "../src/random/genera.ts";
import { DIFFICOLTA, PREDEFINITE, type Opzioni } from "../src/random/opzioni.ts";
import { evoluzioni, romDiGioco } from "./dati-finti.ts";
import { romJohto } from "./dati-johto.ts";
import { romQuarta } from "./dati-quarta.ts";
import { fintaRom, fintoNarc } from "./finta-rom.ts";
import { iconeFinte } from "./icone-finte.ts";

const profilo = (codice: string) => TUTTI_I_PROFILI.find((p) => p.codice === codice)!;
const opzioni = (altro: Partial<Opzioni>): Opzioni => ({ ...PREDEFINITE, seme: "ATLANTE", ...altro });
const ORIGINALE = { percorsi: 1, lotte: 0, livelli: 0, evoluzioniSenzaScambi: false, aggiunte: "nessuno" } as Partial<Opzioni>;
const platino = () => new Blob([romQuarta(profilo("CPUI") as Parameters<typeof romQuarta>[0])]);
const oro = () => new Blob([romJohto(profilo("IPKI") as ProfiloQuarta)]);

describe("atlante", () => {
  it("dice livello massimo e boss anche se le lotte sono originali", async () => {
    for (const rom of [platino(), oro()]) {
      const { atlante, riepilogo } = await generaRom(rom, opzioni(ORIGINALE));
      expect(riepilogo.limiti).toEqual([]);
      expect(atlante.tappe.filter((t) => t.livello > 0).length).toBeGreaterThan(8);
      for (const b of atlante.boss) expect(Math.max(...b.pokemon.map((p) => p.livello))).toBeLessThanOrEqual(Math.max(...atlante.boss.filter((x) => x.tappa === b.tappa).flatMap((x) => x.pokemon.map((p) => p.livello))));
      expect(leggiAtlante(JSON.parse(JSON.stringify(atlante)))).toEqual(atlante);
    }
  });
  it("con le lotte cambiate riporta gli stessi livelli delle istruzioni", async () => {
    const { atlante, riepilogo } = await generaRom(platino(), opzioni({ ...DIFFICOLTA.hardcore }));
    expect(atlante.tappe.filter((t) => t.livello > 0)).toEqual(riepilogo.limiti);
    expect(atlante.boss.map((b) => b.pokemon.map((p) => p.specie))).toEqual(riepilogo.boss.map((b) => b.pokemon.map((p) => p.specie)));
  });
  it("un luogo compare una volta sola e contiene proprio chi c'è nella ROM", async () => {
    const { atlante, riepilogo } = await generaRom(platino(), opzioni({ percorsi: 3 }));
    const nomi = atlante.luoghi.filter((l) => l.nome && !l.speciale).map((l) => l.nome);
    expect(new Set(nomi).size).toBe(nomi.length);
    // Ogni Pokémon arrivato in una zona si ritrova nel suo luogo, a terra o in acqua.
    for (const z of riepilogo.zone) {
      const nome = riepilogo.luoghi.get(z.zona);
      const luogo = riepilogo.speciali.has(z.zona) ? undefined : atlante.luoghi.find((l) => !l.speciale && (nome ? l.nome === nome : l.zona === z.zona));
      if (!luogo) continue;
      for (const c of z.cambi) expect(luogo.chi.some(([s, , , dove]) => s === c.a && (dove >= 2) === c.acqua)).toBe(true);
    }
    expect(atlante.luoghi.some((l) => l.speciale === "mieleComuni")).toBe(true);
    for (const l of atlante.luoghi) for (const [specie, minimo, massimo] of l.chi) {
      expect(specie).toBeGreaterThan(0);
      expect(minimo).toBeLessThanOrEqual(massimo);
    }
  });
  it("riporta le evoluzioni dopo le modifiche, non quelle di prima", async () => {
    const rom = new Blob([romDiGioco()]);
    const [prima, dopo] = [await generaRom(rom, opzioni({ evoluzioniSenzaScambi: false })), await generaRom(rom, opzioni({ evoluzioniSenzaScambi: true }))];
    const scambi = (x: typeof prima) => x.atlante.evoluzioni.filter(([, , metodo]) => metodo >= 5 && metodo <= 7).length;
    expect(scambi(prima)).toBeGreaterThan(0);
    expect(scambi(dopo)).toBe(0);
    for (const e of dopo.riepilogo.evoluzioni) expect(dopo.atlante.evoluzioni.some(([da, a]) => da === e.da && a === e.a)).toBe(true);
    expect(evoluzioni().length).toBeGreaterThan(dopo.atlante.nomi.length - 1);
  });
  it("non accetta dati strani da una copia", async () => {
    const { atlante } = await generaRom(new Blob([romDiGioco()]), opzioni({}));
    expect(leggiAtlante(atlante)).toBe(atlante);
    for (const strano of [
      null, 5, {}, { ...atlante, versione: 2 }, { ...atlante, luoghi: [{}] }, { ...atlante, nomi: [{}] }, { ...atlante, tipi: [["x"]] },
      { ...atlante, luoghi: [{ ...atlante.luoghi[0], chi: [[1, 2]] }] }, { ...atlante, strumenti: { 1: {} } }, { ...atlante, evoluzioni: [[1, 2, 3, "x"]] },
    ]) expect(leggiAtlante(strano)).toBeNull();
  });
});

describe("icone dalla ROM di chi gioca", () => {
  const POSTI: [string, string][] = [
    ["ADAI", "poketool/icongra/poke_icon.narc"], ["CPUI", "poketool/icongra/pl_poke_icon.narc"], ["IPKI", "a/0/2/0"], ["IRBI", "a/0/0/7"], ["IREI", "a/0/0/7"],
  ];
  it.each(POSTI)("le legge e le colora: %s", async (codice, percorso) => {
    const p = profilo(codice);
    const rom = await apriRom(new Blob([fintaRom({ [percorso]: fintoNarc(iconeFinte(p.generazione)) })]));
    const icone = (await leggiIcone(rom, p))!;
    expect(valideIcone(icone)).toBe(icone);
    // Bulbasaur (0) e Ivysaur (1) usano tavolozze diverse; il colore 0 è trasparente.
    for (const [specie, tavolozza] of [[1, 1], [2, 1], [4, 0], [8, 2]] as const) {
      const punti = disegnaIcona(icone, specie)!;
      for (const [x, y] of [[0, 0], [9, 3], [31, 31], [5, 20]] as const) {
        const colore = (specie + x + y) % 16;
        expect([...punti.subarray((y * 32 + x) * 4, (y * 32 + x) * 4 + 4)]).toEqual([
          Math.round((tavolozza + 1) * 10 * 255 / 31), Math.round(colore * 2 * 255 / 31), 255, colore === 0 ? 0 : 255]);
      }
    }
    expect(disegnaIcona(icone, 0)).toBeNull();
    expect(disegnaIcona(icone, 9999)).toBeNull();
  });
  it("se mancano o hanno un'altra forma ne fa a meno", async () => {
    const p = PROFILI[0]!;
    const con = async (file: Parameters<typeof fintaRom>[0]) => leggiIcone(await apriRom(new Blob([fintaRom(file)])), p);
    expect(await con({ "a/0/0/1": new Uint8Array(4) })).toBeNull();
    expect(await con({ "a/0/0/7": new Uint8Array(64) })).toBeNull();
    expect(await con({ "a/0/0/7": fintoNarc([new Uint8Array(4), new Uint8Array(4)]) })).toBeNull();
    expect(await con({ "a/0/0/7": fintoNarc(iconeFinte(5).slice(0, 100)) })).toBeNull();
    expect(valideIcone({ colori: [], punti: "x" })).toBeNull();
  });
});
