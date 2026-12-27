import { describe, expect, it } from "vitest";
import { TUTTI_I_PROFILI } from "../src/giochi/profili.ts";
import { TESTI } from "../src/i18n/lingua.ts";
import { generaRom } from "../src/random/genera.ts";
import { invitoDa, linkPartita, linkSfida, SITO } from "../src/random/invito.ts";
import { codiceDa, DIFFICOLTA, opzioniDa, PREDEFINITE } from "../src/random/opzioni.ts";
import { testoRiepilogo } from "../src/random/riepilogo.ts";
import { versioneDi } from "../src/ui/differenze.ts";
import { romDiGioco } from "./dati-finti.ts";

const ancora = (link: string) => new URL(link).hash;

describe("link di una partita", () => {
  const codici = [
    codiceDa({ ...PREDEFINITE, ...DIFFICOLTA.hardcore, seme: "0A1B2C3D" }),
    codiceDa({ ...PREDEFINITE, livelli: -10, regali: true, starter: "scelti", starterScelti: [1, 133, 390], seme: "FF00FF00" }),
    "P3.L2.E1.G0.W0.X0.VECCHIO",
  ];
  it.each(codici)("riporta alla stessa partita: %s", (codice) => {
    for (const { codice: prodotto } of TUTTI_I_PROFILI) {
      const link = linkPartita(SITO, prodotto, codice);
      expect(invitoDa(ancora(link))).toEqual({ gioco: prodotto.slice(0, 3), codice, opzioni: opzioniDa(codice) });
      // Tutto sta dopo "#": al sito non arriva niente.
      expect(new URL(link).search).toBe("");
    }
  });
  it("resiste alle app che lo riscrivono o ci attaccano la punteggiatura", () => {
    const giusto = ancora(linkPartita(SITO, "IREI", codici[1]!));
    for (const cambiato of [`${giusto}.`, `${giusto})`, `${giusto}!%20`, giusto.replace("=", "%3D"), giusto.replaceAll("-", "%2D")]) {
      expect(invitoDa(cambiato)?.codice).toBe(codici[1]);
    }
  });
  it("una sfida si manda anche prima di scegliere il gioco", () => {
    for (const codice of codici) {
      expect(invitoDa(ancora(linkSfida(SITO, codice)))).toEqual({ gioco: "", codice, opzioni: opzioniDa(codice) });
      expect(invitoDa(`${ancora(linkSfida(SITO, codice))}.`)?.codice).toBe(codice);
    }
    for (const testo of ["#sfida=", "#sfida=ciao", "#sfida=IRE-P9"]) expect(invitoDa(testo)).toBeNull();
  });
  it("tutto il resto non è un invito", () => {
    for (const testo of ["", "#", "#t-differenze", "#partita=", "#partita=IRE-", "#partita=IRE-ciao", "#partita=IRE-P9.L2.E1.G0.W0.X0.SEME", "#partita=%", "#partita=IRE-<b>"]) {
      expect(invitoDa(testo)).toBeNull();
    }
  });
  it("ogni gioco ha il suo nome breve", () => {
    for (const p of TUTTI_I_PROFILI) for (const testi of Object.values(TESTI)) expect(testi[versioneDi(p.codice)![1]]).toBeTruthy();
    expect(versioneDi("XXX")).toBeNull();
  });
  it("compare nelle istruzioni", async () => {
    const { riepilogo } = await generaRom(new Blob([romDiGioco()]), { ...PREDEFINITE, negozi: "originali", seme: "LINK" });
    const link = linkPartita(SITO, "IREI", riepilogo.codice);
    for (const lingua of ["it", "en"] as const) expect(testoRiepilogo(riepilogo, lingua, link).split("\n")[2]).toContain(link);
    expect(testoRiepilogo(riepilogo)).not.toContain("#partita=");
  });
});
