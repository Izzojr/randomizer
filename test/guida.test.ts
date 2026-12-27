import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { TESTI } from "../src/i18n/lingua.ts";
import { PASSI, postoDa, STANZE, ultimoAperto, type Passo } from "../src/ui/guida.ts";

const tuttoFatto = () => null;
const senza = (...passi: Passo[]) => (passo: Passo) => passi.includes(passo);

describe("guida", () => {
  it("non lascia andare oltre un passo incompleto", () => {
    expect(ultimoAperto(senza("gioco"))).toBe(0);
    expect(PASSI[ultimoAperto(senza("ritocchi"))]).toBe("ritocchi");
    expect(PASSI[ultimoAperto(tuttoFatto)]).toBe("finale");
    // Dopo aver ricaricato la pagina la ROM non c'è più: si riparte dalla scelta, ma il diario resta aperto.
    expect(postoDa({ stanza: "crea", passo: "finale" }, senza("gioco"))).toEqual({ stanza: "crea", passo: "gioco" });
    expect(postoDa({ stanza: "diario", passo: "lotte" }, senza("gioco"))).toEqual({ stanza: "diario", passo: "gioco" });
    expect(postoDa({ stanza: "crea", passo: "lotte" }, tuttoFatto)).toEqual({ stanza: "crea", passo: "lotte" });
  });
  it("ricorda la partita aperta, ma solo nella sua stanza", () => {
    const aperta = { stanza: "diario", passo: "gioco", partita: "IREI-P3.L1.E1.G0.W0.X0.A0.N0.R1.S1.A" };
    expect(postoDa(aperta, tuttoFatto)).toEqual(aperta);
    expect(postoDa({ ...aperta, stanza: "crea" }, tuttoFatto)).toEqual({ stanza: "crea", passo: "gioco" });
    for (const partita of ["", 3, null, {}]) expect(postoDa({ ...aperta, partita }, tuttoFatto)).toEqual({ stanza: "diario", passo: "gioco" });
  });
  it("con un posto sconosciuto riparte dall'inizio", () => {
    for (const stato of [null, undefined, 3, "x", {}, { stanza: "boh", passo: "boh" }]) {
      expect(postoDa(stato, tuttoFatto)).toEqual({ stanza: "crea", passo: "gioco" });
    }
  });
  it("ogni passo e ogni stanza ha il suo riquadro nella pagina, e ogni testo esiste", () => {
    const pagina = readFileSync(new URL("../index.html", import.meta.url), "utf8");
    const trovati = (attributo: string) => [...pagina.matchAll(new RegExp(`${attributo}="([^"]+)"`, "g"))].map((m) => m[1]!);
    expect(trovati("data-dove")).toEqual([...PASSI, ...STANZE.filter((s) => s !== "crea")]);
    expect(trovati("data-stanza")).toEqual([...STANZE]);
    for (const testi of Object.values(TESTI)) {
      for (const chiave of trovati("data-testo")) {
        const testo = chiave.split(".").reduce<unknown>((t, k) => (t as Record<string, unknown> | undefined)?.[k], testi);
        expect([chiave, typeof testo]).toEqual([chiave, "string"]);
      }
    }
  });
});
