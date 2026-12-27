import { describe, expect, it } from "vitest";
import { TUTTI_I_PROFILI } from "../src/giochi/profili.ts";
import { TESTI } from "../src/i18n/lingua.ts";
import { generaRom } from "../src/random/genera.ts";
import { GRUPPI, gruppoDi, type Gruppo } from "../src/ui/differenze.ts";
import { DIFFICOLTA, PREDEFINITE } from "../src/random/opzioni.ts";
import { testoBoss, testoRiepilogo } from "../src/random/riepilogo.ts";
import { NOMI_STRUTTURE } from "../src/random/strutture.ts";
import { romDiGioco } from "./dati-finti.ts";

/** Ogni testo con il suo percorso, per esempio "riepilogo.titolo". */
const foglie = (x: object, prima = ""): [string, string][] =>
  Object.entries(x).flatMap(([k, v]) => (typeof v === "string" ? [[prima + k, v] as [string, string]] : foglie(v, `${prima}${k}.`)));
const [italiano, inglese] = [new Map(foglie(TESTI.it)), new Map(foglie(TESTI.en))];

describe("lingue", () => {
  it("hanno gli stessi testi e gli stessi spazi da riempire", () => {
    expect([...inglese.keys()]).toEqual([...italiano.keys()]);
    const spazi = (t: string) => (t.match(/\{\w+\}/g) ?? []).sort();
    for (const [chiave, testo] of italiano) {
      expect([chiave, spazi(inglese.get(chiave)!)]).toEqual([chiave, spazi(testo)]);
      expect(inglese.get(chiave)!.trim()).not.toBe("");
    }
  });
  it("conoscono giochi, tappe e strategie", () => {
    for (const testi of Object.values(TESTI)) {
      for (const p of TUTTI_I_PROFILI) {
        expect(testi.versioni).toHaveProperty(p.codice.slice(0, 3));
        expect(testi.lingue).toHaveProperty(p.lingua);
        for (const t of p.tappe) expect(Object.keys(testi.tappe)).toContain(t.nome);
      }
      expect(Object.keys(testi.riepilogo.nomiStrategie).sort()).toEqual([...NOMI_STRUTTURE].sort());
    }
  });
  it("le differenze tra i giochi parlano di tutti, una volta sola, e nominano i capipalestra giusti", () => {
    for (const testi of Object.values(TESTI)) {
      const { schede } = testi.differenze;
      for (const { voci } of Object.values(schede)) {
        expect(Object.keys(voci).flatMap((g) => g.split(" ")).sort()).toEqual(Object.keys(GRUPPI).sort());
      }
      for (const p of TUTTI_I_PROFILI) {
        const gruppo: Gruppo = gruppoDi(p);
        const palestre = p.tappe.filter((t) => !t.lega && !t.finale && t.comeTappa === undefined);
        for (const i of [1, 3, 5, 7]) {
          for (const nome of testi.tappe[palestre[i]!.nome as keyof typeof testi.tappe].split(/ e | and /)) {
            expect([p.codice, schede.regalo.voci[gruppo].includes(nome), nome]).toEqual([p.codice, true, nome]);
          }
        }
      }
    }
  });
  it("il file delle istruzioni è tutto nella lingua scelta", async () => {
    const { riepilogo } = await generaRom(new Blob([romDiGioco()]), { ...PREDEFINITE, ...DIFFICOLTA.hardcore, negozi: "originali", seme: "LINGUA" });
    const squadra = riepilogo.lotte.squadre.find((s) => riepilogo.boss.some((b) => b.allenatore === s.allenatore));
    if (squadra) squadra.strategia = "pioggia";
    const [it, en] = [testoRiepilogo(riepilogo) + testoBoss(riepilogo), testoRiepilogo(riepilogo, "en") + testoBoss(riepilogo, "en")];
    for (const testo of [it, en]) expect(testo).not.toMatch(/undefined|\{\w+\}/);
    expect(en).toContain("What changed in your ROM");
    expect(en).toContain("Trainers: Hardcore.");
    expect(en).not.toMatch(/livello|allenator|Squadr|diventa|Percors/i);
    if (squadra) {
      expect(it).toContain("Strategia: pioggia");
      expect(en).toContain("Strategy: rain");
    }
    // Stesse righe, solo tradotte.
    expect(en.split("\n").length).toBe(it.split("\n").length);
  });
});
