import { describe, expect, it } from "vitest";
import { scriviU16 } from "../src/core/binario.ts";
import { ispeziona } from "../src/core/ispezione.ts";
import { apriNarc, salvaNarc } from "../src/core/narc.ts";
import { apriRom, idDi, leggiFile } from "../src/core/nds.ts";
import { costruisciRom } from "../src/core/patch.ts";
import { controllaNovita } from "../src/controllo/novita.ts";
import { studiaPalestre } from "../src/controllo/palestre.ts";
import { scriviRapporto } from "../src/controllo/rapporto.ts";
import { senzaScambi } from "../src/random/evoluzioni.ts";
import { PROFILI } from "../src/giochi/profili.ts";
import { chiudiBlz } from "../src/core/compressione.ts";
import { romDiGioco } from "./dati-finti.ts";
import { BASE_CAMPO, BASE_EVENTI, DISSOLVENZE_PRIMI, DOMANDA, scriptPc, tastoY } from "./tasto-y.ts";

const nero = PROFILI.find((p) => p.codice === "IRBI")!;

describe("rapporto di controllo", () => {
  it("arriva in fondo anche se nella ROM mancano dei dati", async () => {
    const { gioco, testo, errori, avvisi } = await scriviRapporto(new Blob([romDiGioco(nero)]));
    expect(gioco).toBe("IRBI");
    expect(testo).toContain("OK     CRC dell'intestazione");
    expect(testo).toContain("Partita di prova: hardcore");
    expect(testo).toContain("Palestre e regali"); // qui i regali non entrano, quindi si guarda come sono le palestre
    expect(testo).not.toContain("ATTENZIONE");
    expect(testo.trim().split("\n").at(-1)).toBe(`Fine: ${errori} errori, ${avvisi} avvisi, in ${testo.match(/in (\d+) secondi/)![1]} secondi.`);
    // Nella pagina le parti vanno insieme, ma nel rapporto restano sempre in quest'ordine e dicono quanto sono durate.
    const titoli = testo.split("\n").filter((riga) => /\[\d+\.\d s\]$/.test(riga)).map((riga) => riga.replace(/ \[.*/, ""));
    expect(titoli).toEqual(["Archivi", "Dati di gioco", "Partita di prova: normale", "Partita di prova: hardcore", "Palestre e regali", "Novità"]);
    expect(testo.match(/^ERRORE/gm)?.length ?? 0).toBe(errori);
    expect(testo.match(/^AVVISO/gm)?.length ?? 0).toBe(avvisi);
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

  it("prova il Box col tasto Y e, se non entra, mostra solo quel pezzo", async () => {
    const prova = async (guasta: boolean) => {
      const { eventi, campo } = tastoY();
      if (guasta) eventi[DOMANDA + 33] = 0;
      const script = [new Uint8Array(8), new Uint8Array(8), new Uint8Array(8), scriptPc(undefined, DISSOLVENZE_PRIMI)];
      const rom = romDiGioco(nero, { [nero.archivi.script]: script }, { 10: [chiudiBlz(eventi), true], 21: [chiudiBlz(campo), true] },
        { 10: BASE_EVENTI, 21: BASE_CAMPO });
      const righe: string[] = [];
      await controllaNovita(new Blob([rom]), (nome, ok) => { righe.push(`${ok ? "OK" : "NO"} ${nome}`); }, (t) => { righe.push(t.trim()); }, "originali");
      return righe;
    };
    const bene = await prova(false);
    expect(bene).toContain("OK Box sempre con te");
    expect(bene.join("\n")).not.toContain("Tasto Y");
    const male = await prova(true);
    expect(male).toContain("NO Box sempre con te");
    expect(male.find((r) => r.startsWith("Tasto Y"))).toContain('punti diversi; domanda in 1000; basi 2155160 e 2187f00; script del PC 3; numeri {"primo":10090');
    expect(male.filter((r) => r.startsWith("chi chiede")).length).toBe(2);
    const pc = male.find((r) => r.startsWith("File 3"));
    expect(pc).toContain('1 script, voci 0 1 2 3, numeri {"primo":10090,"ultimo":10099}, righe 10090-10099');
    expect(male.join("").length).toBeLessThan(2900);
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
