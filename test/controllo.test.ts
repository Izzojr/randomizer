import { describe, expect, it } from "vitest";
import { scriviU16 } from "../src/core/binario.ts";
import { ispeziona } from "../src/core/ispezione.ts";
import { apriNarc, salvaNarc } from "../src/core/narc.ts";
import { apriRom, idDi, leggiFile } from "../src/core/nds.ts";
import { costruisciRom } from "../src/core/patch.ts";
import { studiaPalestre } from "../src/controllo/palestre.ts";
import { scriviRapporto } from "../src/controllo/rapporto.ts";
import { senzaScambi } from "../src/random/evoluzioni.ts";
import { PROFILI } from "../src/giochi/profili.ts";
import { romDiGioco } from "./dati-finti.ts";

const nero = PROFILI.find((p) => p.codice === "IRBI")!;

describe("rapporto di controllo", () => {
  it("arriva in fondo anche se nella ROM mancano dei dati", async () => {
    const titoli: string[] = [];
    const { gioco, testo } = await scriviRapporto(new Blob([romDiGioco(nero)]), (t) => { titoli.push(t); });
    expect(gioco).toBe("IRBI");
    expect(testo).toContain("OK     CRC dell'intestazione");
    expect(testo).toContain("Partita di prova: hardcore");
    expect(testo).toContain("Palestre e regali"); // qui i regali non entrano, quindi si guarda come sono le palestre
    expect(testo).not.toContain("ATTENZIONE");
    expect(testo.trim().split("\n").at(-1)).toMatch(/^Fine: \d+ errori, \d+ avvisi\.$/);
    expect(titoli.length).toBeGreaterThan(4);
  });

  it("avvisa se la ROM è già passata da un altro randomizer", async () => {
    const rom = await apriRom(new Blob([romDiGioco(nero)]));
    const id = idDi(rom, nero.archivi.evoluzioni);
    const evoluzioni = apriNarc(await leggiFile(rom, id));
    expect((await ispeziona(rom.blob)).originale).toBe(true);
    senzaScambi(evoluzioni);
    const nuova = await costruisciRom(rom, new Map([[id, salvaNarc(evoluzioni)]]));
    expect((await ispeziona(nuova)).originale).toBe(false);
  });

  it("trova la medaglia dopo la lotta con il capopalestra", async () => {
    const rom = await apriRom(new Blob([romDiGioco(nero)]));
    const id = idDi(rom, nero.archivi.script);
    const script = apriNarc(await leggiFile(rom, id));
    const palestra = new Uint8Array(600);
    // Lotta con Aloé (allenatore 21), poi la seconda medaglia.
    [133, 21, 0, 0].forEach((v, i) => scriviU16(palestra, 100 + i * 2, v));
    [214, 1].forEach((v, i) => scriviU16(palestra, 200 + i * 2, v));
    script.file[0] = palestra;
    const nuova = await apriRom(await costruisciRom(rom, new Map([[id, salvaNarc(script)]])));
    const righe = await studiaPalestre(nuova, nero);
    expect(righe).toContain("Aloé: file 0, 600 byte, lotta 64, medaglia c8");
    expect(righe).toContain("Rafan: lotta non trovata");
  });
});
