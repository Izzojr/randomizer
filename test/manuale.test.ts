// La Guida: parla di ogni scelta, con le parole che si leggono davvero sulla pagina e numeri giusti.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { TESTI } from "../src/i18n/lingua.ts";
import { scala } from "../src/random/livelli.ts";
import { NOMI_EXTRA } from "../src/random/opzioni.ts";
import { GRUPPI_GUIDA, VOCI } from "../src/ui/manuale.ts";

const pagina = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const tutti = (x: unknown): string[] => (typeof x === "string" ? [x] : Object.values(x as object).flatMap(tutti));

describe("guida", () => {
  it("spiega ogni scelta della pagina e porta al campo giusto", () => {
    const campi = [...pagina.matchAll(/<(?:select|input)[^>]* id="([a-z]+)"/g)].map((m) => m[1]!).filter((id) => id !== "rom");
    const spiegati = Object.values(VOCI).flatMap((v) => (v.campo ? [v.campo] : []));
    expect(spiegati.sort()).toEqual([...campi, ...NOMI_EXTRA.map((e) => `novita-${e}`)].sort());
    for (const passo of ["difficolta", "percorsi", "lotte"]) expect(Object.values(VOCI).some((v) => v.passo === passo && !v.campo)).toBe(true);
    expect(new Set(Object.values(VOCI).map((v) => v.gruppo))).toEqual(new Set(GRUPPI_GUIDA));
    for (const [, gruppo] of pagina.matchAll(/data-guida="(\w+)"/g)) expect(GRUPPI_GUIDA).toContain(gruppo);
  });
  it.each(["it", "en"] as const)("%s: voci, esempi e nomi citati esistono", (lingua) => {
    const { manuale, ...resto } = TESTI[lingua];
    const italiano = TESTI.it;
    expect(Object.keys(manuale.voci).sort()).toEqual(Object.keys(VOCI).sort());
    expect(Object.keys(manuale.esempi).sort()).toEqual(Object.entries(VOCI).filter(([, v]) => v.esempio).map(([nome]) => nome).sort());
    for (const parte of ["voci", "esempi"] as const) {
      expect(tutti(manuale[parte]).map((x) => x.split("\n").length)).toEqual(tutti(italiano.manuale[parte]).map((x) => x.split("\n").length));
    }
    expect(tutti(resto.differenze).map((x) => x.split("\n").length)).toEqual(tutti(italiano.differenze).map((x) => x.split("\n").length));
    const altrove = tutti(resto).concat(tutti(manuale.esempi)).join("\n").toLowerCase();
    for (const testo of tutti(manuale.voci)) {
      for (const [, citato] of testo.matchAll(/“([^”]+)”/g)) expect(altrove, citato).toContain(citato!.toLowerCase());
      // Al massimo un'emoji per frase.
      for (const frase of testo.split(/(?<=[.!?])\s+(?=\p{Lu})/u)) expect((frase.match(/\p{Extended_Pictographic}/gu) ?? []).length, frase).toBeLessThan(2);
    }
  });
  it("gli esempi hanno le stesse righe nelle due lingue e i conti tornano", () => {
    const { it: italiano, en } = TESTI;
    for (const [nome, { righe }] of Object.entries(italiano.manuale.esempi)) {
      expect(en.manuale.esempi[nome as keyof typeof en.manuale.esempi].righe.map((r) => r.length), nome).toEqual(righe.map((r) => r.length));
    }
    for (const { manuale } of [italiano, en]) {
      for (const [prima, dopo] of manuale.esempi.livelli.righe) expect(Number(/\d+/.exec(dopo!)![0])).toBe(scala(Number(/\d+/.exec(prima!)![0]), 20));
    }
  });
});
