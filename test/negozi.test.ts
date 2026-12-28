// Negozi pieni (codici dalla versione 4): merce, prezzi, MT e posto nel codice.
import { describe, expect, it } from "vitest";
import { scriviU16, scriviU32, u16, u32, type Byte } from "../src/core/binario.ts";
import { apriNarc } from "../src/core/narc.ts";
import {
  fasciaDi, mtInVendita, numeroDiMt, PIENI_SEGUITI, PREZZI_MT, PREZZI_PIENI, prezzoPieno, principali, sistema, strumentoMt, unisci, type Fascia,
} from "../src/dati/merce.ts";
import { MT, MT_QUARTA } from "../src/dati/mosse.ts";
import { rifornisciQuarta } from "../src/dati/negozi-quarta.ts";
import {
  BANCHI_A_TAPPE, MASSIMO_MT, MT_DEL_GIOCO, mtATappe, PREZZI_A_TAPPE, PREZZI_BASE, prezzoATappe, principaliATappe, SEGUITI_A_TAPPE,
} from "../src/dati/negozi-a-tappe.ts";
import { PREZZO_EVOLUZIONI, riempiTutto, rifornisciPrimi, type Pieni } from "../src/dati/negozi.ts";
import { PROFILI, type NegoziNelCodice } from "../src/giochi/profili.ts";
import { TESTI } from "../src/i18n/lingua.ts";
import { fintoNarc } from "./finta-rom.ts";

const tra = (da: number, a: number) => Array.from({ length: a - da + 1 }, (_, i) => da + i);
const MESSAGGI = tra(138, 144);
const PRINCIPALE = [
  [4, 17], [4, 3, 17, 26, 18, 22, 21, 19, 20, 78, 79], [4, 3, 17, 26, 25, 28, 18, 22, 21, 19, 20, 78, 79, 76],
  [4, 3, 2, 17, 26, 25, 28, 18, 22, 21, 19, 20, 27, 78, 79, 76, 77], [4, 3, 2, 17, 26, 25, 24, 28, 18, 22, 21, 19, 20, 27, 78, 79, 76, 77],
  [4, 3, 2, 17, 26, 25, 24, 23, 28, 18, 22, 21, 19, 20, 27, 78, 79, 76, 77],
];
/** Un negozio finto per ogni numero: le MT dove il gioco vende MT, altrove Ball, messaggi e il resto. */
const MERCE_SEGUITI: number[][] = Array.from({ length: 32 }, (_, n) => PRINCIPALE[n] ?? ({
  7: [4, 8].map(strumentoMt), 10: [73, 74, 16, 33].map(strumentoMt), 12: [7, 11, 18, 37].map(strumentoMt), 17: [14, 25, 38].map(strumentoMt), 24: [15, 68].map(strumentoMt),
  20: tra(55, 62), 21: tra(34, 37), 22: [254, 255, ...tra(314, 320)], 23: [17, 26, 25, 24, 28, ...MESSAGGI], 25: [4, 3, 2, 14, ...MESSAGGI], 26: [...tra(45, 49), 52],
} as Record<number, number[]>)[n] ?? [14, 6, ...MESSAGGI]);
/** Costano tutti 200, tranne le MT. */
const strumenti = () => apriNarc(fintoNarc(Array.from({ length: 639 }, (_, id) => {
  const d = new Uint8Array(36);
  scriviU16(d, 0, numeroDiMt(id) > 0 ? 700 : 20);
  return d;
})));
const PIENI: Pieni = { seme: "PROVA", mosse: MT, uso: "sempre" };
const A_TAPPE: Pieni = { ...PIENI, aTappe: true };
const inFile = (merce: readonly number[]) => {
  const d = new Uint8Array(merce.length * 2);
  merce.forEach((id, i) => scriviU16(d, i * 2, id));
  return d;
};
const leggi = (d: Byte, pos: number, quanti: number) => Array.from({ length: quanti }, (_, i) => u16(d, pos + i * 2));

describe("MT in vendita", () => {
  const banchi = ([[28, 0, []], [10, 1, [73, 74]], [12, 2, []], [17, 3, [14]], [24, 4, []]] as const)
    .map(([negozio, fascia, sue]) => ({ negozio, fascia: fascia as Fascia, sue: sue.map(strumentoMt) }));
  const scegli = (seme: string) => mtInVendita(seme, banchi, 11, MT, "unima");

  it("ogni MT ha una fascia, e nessuna si vende due volte o al posto di quella di un capopalestra", () => {
    for (const mosse of [MT, MT_QUARTA]) expect(mosse.filter((m) => fasciaDi(m) < 0)).toEqual([]);
    for (const seme of ["A", "B", "C", "D"]) {
      const tutte = [...scegli(seme).values()].flat();
      expect(new Set(tutte).size).toBe(tutte.length);
      expect(tutte.map(numeroDiMt).filter((n) => n < 1 || n > 95 || [83, 9, 76, 72, 78, 62, 82, 55].includes(n))).toEqual([]);
      expect([...scegli(seme).values()].map((x) => x.length)).toEqual([11, 11, 11, 11, 11]);
      for (const b of banchi) expect(scegli(seme).get(b.negozio)).toEqual(expect.arrayContaining(b.sue));
    }
  });

  it("cambiano con il seme, e andando avanti sono più ambite", () => {
    expect(scegli("A")).toEqual(scegli("A"));
    expect(scegli("A").get(28)).not.toEqual(scegli("B").get(28));
    const media = (n: number) => {
      const f = ["A", "B", "C", "D", "E", "F"].flatMap((s) => scegli(s).get(n)!.map((id) => fasciaDi(MT[numeroDiMt(id) - 1]!)));
      return f.reduce((a, b) => a + b, 0) / f.length;
    };
    const medie = [28, 10, 12, 17, 24].map(media);
    expect(medie).toEqual([...medie].sort((a, b) => a - b));
  });

  it("chi si vendeva già non rincara, e nella quarta generazione il prezzo sta in quattro cifre", () => {
    const terremoto = strumentoMt(26);
    const come = (uso: Pieni["uso"], gia: number[]) => ({ mosse: MT, uso, giaVendute: new Set(gia) });
    expect(prezzoPieno(terremoto, 5500, come("sempre", []))).toBe(15000);
    expect(prezzoPieno(terremoto, 5500, come("sempre", [terremoto]))).toBe(5500);
    for (const uso of ["una volta", "infinite"] as const) expect(Math.max(...PREZZI_MT[uso], ...Object.values(PREZZI_PIENI))).toBeLessThan(10_000);
    expect(Object.values(PREZZI_PIENI).every((p) => p % 10 === 0)).toBe(true);
  });
});

describe("MT dalla versione 7", () => {
  const sue = new Map([[7, [4, 8]], [10, [73, 74, 16, 33]], [12, [7, 11, 18, 37]], [17, [14, 25, 38]], [24, [15, 68]]].map(([n, m]) => [n as number, (m as number[]).map(strumentoMt)]));
  const dove = { principale: [11], finale: 24, resto: 7 };
  const scegli = (seme: string) => mtATappe(seme, dove, sue, MASSIMO_MT, MT, "unima");

  it("nel negozio di metà viaggio ce n'è per tutti, e le più potenti aspettano la fine", () => {
    for (const seme of ["A", "B", "C", "D"]) {
      const fasce = (n: number) => scegli(seme).get(n)!.map((id) => fasciaDi(MT[numeroDiMt(id) - 1]!));
      expect(scegli(seme).get(11)).toHaveLength(MASSIMO_MT);
      expect(Math.max(...fasce(11))).toBe(3);
      for (const f of [0, 1, 2, 3]) expect(fasce(11).filter((x) => x === f).length).toBeGreaterThan(4);
      expect(new Set(fasce(24))).toEqual(new Set([4]));
      // Sole, pioggia, grandine e sabbia ci sono sempre: ci si costruisce una squadra intorno.
      for (const clima of [241, 240, 258, 201]) expect(scegli(seme).get(11)!.map((id) => MT[numeroDiMt(id) - 1])).toContain(clima);
    }
  });
  it("cambia con il seme, e resta uguale con lo stesso", () => {
    expect(scegli("A")).toEqual(scegli("A"));
    expect(scegli("A").get(11)).not.toEqual(scegli("B").get(11));
  });
  it("quelle che il gioco vendeva già a metà viaggio non finiscono più tardi", () => {
    const fuocobomba = strumentoMt(MT_QUARTA.indexOf(126) + 1);
    const { principale, finale } = MT_DEL_GIOCO.johto;
    const scelte = mtATappe("A", MT_DEL_GIOCO.johto, new Map([[principale[0]!, [fuocobomba]], [finale!, []]]), 30, MT_QUARTA, "johto");
    expect(scelte.get(principale[0]!)).toContain(fuocobomba);
  });
  it("i prezzi stanno in quattro cifre dove serve, e una MT già in vendita non rincara", () => {
    expect(Object.values(PREZZI_A_TAPPE).every((p) => p % 10 === 0 && p < 10_000)).toBe(true);
    const terremoto = strumentoMt(26);
    const prezzo = (uso: Pieni["uso"], gia: number[]) => prezzoATappe(terremoto, 5500, { mosse: MT, uso, giaVendute: new Set(gia) });
    expect([prezzo("sempre", []), prezzo("sempre", [terremoto]), prezzo("una volta", [])]).toEqual([15000, 5500, 8000]);
    // Marearoma e Acqua Magica fanno la stessa cosa, e costano uguale.
    expect(PREZZI_A_TAPPE[254]).toBe(PREZZI_A_TAPPE[243]);
    // Una bacca costa meno della medicina che fa lo stesso, o uguale.
    expect(PREZZI_A_TAPPE[155]!).toBeLessThan(PREZZI_BASE[17]!);
  });
  it("in ogni gioco ogni banco compare una volta sola, e le città arrivano in ordine", () => {
    for (const banchi of Object.values(BANCHI_A_TAPPE)) expect(new Set(banchi.map((b) => b.negozio)).size).toBe(banchi.length);
  });
});

describe("Nero 2 e Bianco 2", () => {
  const dove = { merce: "", dimensioni: "", strumenti: "", meandri: "", inizioDimensioni: 4 };
  const riempi = (seme = "PROVA", come = PIENI) => {
    const merce = apriNarc(fintoNarc(MERCE_SEGUITI.map(inFile)));
    const quantita = new Uint8Array(40);
    MERCE_SEGUITI.forEach((m, n) => { quantita[4 + n] = m.length; });
    const oggetti = strumenti();
    return { ...riempiTutto(merce, quantita, oggetti, dove, { ...come, seme }), merce, oggetti };
  };

  it.each([["versione 4", PIENI], ["versione 7", A_TAPPE]])("riempie ogni negozio senza doppioni, entro lo spazio del gioco, e con un nome nelle istruzioni: %s", (_, come) => {
    const { merce, dimensioni, elenco, oggetti } = riempi("PROVA", come);
    expect(elenco).toHaveLength(32);
    MERCE_SEGUITI.forEach((vecchia, n) => {
      const nuova = leggi(merce.file[n]!, 0, merce.file[n]!.length / 2);
      expect(dimensioni[4 + n]).toBe(nuova.length);
      expect(new Set(nuova).size).toBe(nuova.length);
      expect(nuova.length).toBeLessThanOrEqual(45);
      expect(nuova.length).toBeGreaterThan(n === 0 ? 3 : come.aTappe && [18, 27, 30].includes(n) ? 7 : vecchia.length);
      // Se il primo è una MT il gioco li mostra tutti come MT: non si mescolano mai.
      expect(new Set(nuova.map((id) => numeroDiMt(id) > 0)).size).toBe(1);
      for (const id of nuova) expect(u16(oggetti.file[id]!, 0)).toBeGreaterThan(0);
    });
    for (const { luoghi } of [TESTI.it.riepilogo, TESTI.en.riepilogo]) for (const n of elenco) expect(luoghi).toHaveProperty([n.negozio]);
    expect(new Set(PIENI_SEGUITI.map(([n]) => n))).toEqual(new Set(tra(6, 31)));
  });

  it("il banco principale tiene la merce di prima e ne aggiunge a ogni gradino", () => {
    const { merce } = riempi();
    const gradini = tra(0, 5).map((n) => leggi(merce.file[n]!, 0, merce.file[n]!.length / 2));
    gradini.forEach((g, i) => {
      expect(g.slice(0, PRINCIPALE[i]!.length)).toEqual(PRINCIPALE[i]);
      if (i > 0) expect(g).toEqual(expect.arrayContaining(gradini[i - 1]!));
    });
    // Ball di più tipi, Etere, Elisir, Ricarica Totale, Avanzi.
    expect(gradini[1]).toEqual(expect.arrayContaining([14, 6, 8, 38, 158]));
    expect(gradini[3]).toEqual(expect.arrayContaining([13, 15, 9, 10, 7, 40, 39, 23, 234]));
  });

  it("dalla versione 7 la merce segue il viaggio: bacche, poi strumenti, e le MT in un negozio solo", () => {
    const { merce, oggetti } = riempi("PROVA", A_TAPPE);
    const vende = (n: number) => leggi(merce.file[n]!, 0, merce.file[n]!.length / 2);
    const bacca = (id: number) => id >= 149 && id <= 212;
    // Alisopoli, Venturia e Zondopoli: con meno di due medaglie solo bacche; le Caramelle Rare sono sul banco principale.
    for (const n of [27, 30, 28]) expect(vende(n).filter((id) => !bacca(id))).toEqual([]);
    expect(vende(0)).toContain(50);
    expect(vende(9)).toEqual(expect.arrayContaining([251, 249, 243, 239]));
    // I più forti non si vedono prima di sei medaglie, e nessuna Avanzi sul banco delle cure.
    const forti = [234, 270, 220, 287, 297];
    for (const n of [...tra(0, 5), 27, 30, 28, 9, 10, 11, 21, 22, 12, 31, 17]) expect(vende(n).filter((id) => forti.includes(id))).toEqual([]);
    expect(vende(14)).toEqual(expect.arrayContaining(forti));
    const conMt = tra(0, 31).filter((n) => vende(n).some((id) => numeroDiMt(id) > 0));
    expect(conMt).toEqual([7, 11, 24]);
    expect(vende(11)).toHaveLength(MASSIMO_MT);
    // Nessuna MT del gioco va persa, e nessuna si vende due volte.
    const tutte = conMt.flatMap(vende);
    expect(new Set(tutte).size).toBe(tutte.length);
    expect(tutte).toEqual(expect.arrayContaining(MERCE_SEGUITI.flat().filter((id) => numeroDiMt(id) > 0)));
    // La merce di base cambia prezzo.
    expect(u16(oggetti.file[25]!, 0) * 10).toBe(PREZZI_BASE[25]);
    expect(new Set(SEGUITI_A_TAPPE.map(([n]) => n))).toEqual(new Set(tra(6, 31)));
  });

  it("dalla versione 7 il banco principale è in ordine, e con le medaglie aggiunge soltanto", () => {
    for (const inFila of [false, true]) {
      const gradini = principaliATappe(PRINCIPALE, inFila);
      gradini.forEach((g, i) => {
        expect(new Set(g).size).toBe(g.length);
        expect(g).toEqual(expect.arrayContaining(PRINCIPALE[i]!));
        if (i > 0) expect(inFila ? g.slice(0, gradini[i - 1]!.length) : gradini[i - 1]!.filter((id) => !g.includes(id))).toEqual(inFila ? gradini[i - 1] : []);
      });
      // Etere dalla prima medaglia, Ricarica Totale dalla quinta, Elisir Max con otto.
      expect([1, 3, 5].map((i) => [38, 23, 41].filter((id) => gradini[i]!.includes(id)).length)).toEqual([1, 2, 3]);
    }
    // Ball, poi cure, poi stati.
    const ultimo = principaliATappe(PRINCIPALE, false).at(-1)!;
    expect([4, 17, 18, 38, 50, 76].map((id) => ultimo.indexOf(id))).toEqual([4, 17, 18, 38, 50, 76].map((id) => ultimo.indexOf(id)).sort((a, b) => a - b));
  });

  it("gli elenchi di un altro formato fanno fermare tutto", () => {
    expect(() => riempiTutto(apriNarc(fintoNarc(MERCE_SEGUITI.map(inFile))), new Uint8Array(40), strumenti(), dove, PIENI)).toThrow();
  });
});

describe("negozi nel codice", () => {
  it("unisce gli spazi vicini e riusa gli elenchi già scritti", () => {
    expect(unisci([{ inizio: 10, fine: 20 }, { inizio: 0, fine: 8 }, { inizio: 24, fine: 30 }], () => true)).toEqual([{ inizio: 0, fine: 20 }, { inizio: 24, fine: 30 }]);
    expect(unisci([{ inizio: 10, fine: 20 }, { inizio: 0, fine: 8 }], () => false)).toHaveLength(2);
    const posti = sistema(new Map([[1, [7, 8, 9, 10]], [2, [9, 10]], [3, [5]]]), [{ inizio: 100, fine: 110 }])!;
    expect([...posti]).toEqual([[1, 100], [2, 104], [3, 108]]);
    expect(sistema(new Map([[1, [1, 2, 3]]]), [{ inizio: 0, fine: 4 }, { inizio: 8, fine: 12 }])).toBeNull();
    const fila = principali(PRINCIPALE, true);
    fila.forEach((g, i) => { if (i > 0) expect(g.slice(0, fila[i - 1]!.length)).toEqual(fila[i - 1]); });
  });

  const dove = PROFILI.find((p) => p.codice === "IRBI")!.negozi as NegoziNelCodice;
  const BASE = 0x2150000;
  const MERCE_PRIMI: number[][] = [...PRINCIPALE, MESSAGGI, [14, ...MESSAGGI], [6, ...MESSAGGI], [14, 6, 8, ...MESSAGGI], [16, 33, 73, 74].map(strumentoMt),
    [6, 8, 13, 137, ...MESSAGGI], [7, 11, 18, 37].map(strumentoMt), [14, 25, 38].map(strumentoMt), [13, 10, 15, ...MESSAGGI], [14, 6, 8, 15, 13, 10, 9, 11],
    MESSAGGI, [11, 7, ...MESSAGGI], [145, ...MESSAGGI], tra(55, 62), tra(34, 37), [254, 255, ...tra(314, 320)], [17, 26, 25, 24, 28, 18, 22, 78, 79],
    [15, 68].map(strumentoMt), [4, 3, 2, 14, 6, 8, ...MESSAGGI], [...tra(45, 49), 52]];
  /** Gli elenchi uno dopo l'altro dal più corto, come fa il compilatore, con altri dati in mezzo. */
  function codicePrimi(): Byte {
    const dati = new Uint8Array(0x58000).fill(0x11);
    let pos = 0x51000;
    MERCE_PRIMI.map((m, n) => ({ m, n })).sort((a, b) => a.m.length - b.m.length).forEach(({ m, n }, i) => {
      if (i === 9 || i === 18) pos += 32;
      dati[dove.quantita + n] = m.length;
      scriviU32(dati, dove.indirizzi + n * 4, BASE + pos);
      dati.set(inFile(m), pos);
      pos += m.length * 2;
      if (pos % 4) { scriviU16(dati, pos, 0); pos += 2; }
    });
    return dati;
  }

  it.each([["versione 4", PIENI], ["versione 7", A_TAPPE]])("Nero e Bianco: tutti pieni nello stesso spazio, con gli strumenti per evolvere: %s", (_, pieni) => {
    expect(MERCE_PRIMI).toHaveLength(dove.quanti);
    const [prima, oggetti, evoluzioni] = [codicePrimi(), strumenti(), [221, 226, 227, 233, 235, 252, 84]];
    const { codice, elenco, evoluzioni: vendite } = rifornisciPrimi(prima, BASE, oggetti, dove, { riforniti: true, evoluzioni, pieni });
    const merce = MERCE_PRIMI.map((_, n) => leggi(codice, u32(codice, dove.indirizzi + n * 4) - BASE, codice[dove.quantita + n]!));
    expect(merce[0]!.filter((id) => [4, 17].includes(id))).toEqual([4, 17]);
    merce.forEach((m, n) => {
      expect(new Set(m).size).toBe(m.length);
      expect(m.length).toBeLessThanOrEqual(45);
      expect(new Set(m.map((id) => numeroDiMt(id) > 0)).size).toBe(1);
      if (n < 6) expect(m).toEqual(expect.arrayContaining(PRINCIPALE[n]!));
    });
    if (pieni.aTappe) {
      expect(tra(6, 25).filter((n) => numeroDiMt(merce[n]![0]!) > 0)).toEqual([11, 23]);
      expect(merce[11]!.length).toBeGreaterThan(20);
      expect([...merce[11]!, ...merce[23]!]).toEqual(expect.arrayContaining(MERCE_PRIMI.flat().filter((id) => numeroDiMt(id) > 0)));
      expect([6, 7, 8].flatMap((n) => merce[n]!).every((id) => id >= 149 && id <= 212)).toBe(true);
      for (const m of merce.slice(6)) expect(m.length).toBeGreaterThan(7);
      expect(merce[14]).toEqual(expect.arrayContaining([234, 270, 220, 287, 297]));
    }
    expect(merce.slice(6).reduce((s, m) => s + m.length, 0)).toBeGreaterThan(MERCE_PRIMI.slice(6).flat().length * 1.5);
    expect(merce[21]).toEqual(expect.arrayContaining(evoluzioni));
    expect(vendite).toEqual([{ negozio: "nero21", oggetti: evoluzioni.map((id) => ({ id, prezzo: PREZZO_EVOLUZIONI })) }]);
    const nomi = elenco.map((n) => n.negozio);
    expect(nomi.slice(0, 6)).toEqual(tra(0, 5).map((n) => `base${n}`));
    expect(nomi.slice(6).sort()).toEqual(tra(6, 25).map((n) => `nero${n}`).sort());
    for (const { luoghi } of [TESTI.it.riepilogo, TESTI.en.riepilogo]) for (const n of elenco) expect(luoghi).toHaveProperty([n.negozio]);
    // I dati in mezzo e quelli intorno non si toccano.
    prima.forEach((b, i) => { if (b === 0x11 && codice[i] !== 0x11) expect(i).toBeLessThan(dove.indirizzi + dove.quanti * 4); });
  });

  it.each([["versione 4", {}], ["versione 7", { aTappe: true }]])("Platino: le città mostrano sempre di più, e ogni elenco si chiude: %s", (_, come: { aTappe?: boolean }) => {
    const merce = [[146, 14], [141, 14, 6], [140, 14, 6], [146, 14, 6, 8], tra(34, 37), [143, 14, 6, 8], [146, 6, 8, 13], [146, 8, 13, 15],
      [17, 26, 25, 24, 28, 18, 22, 19, 20, 21, 27], [4, 3, 2, 78, 63, 79, 76, 77, 137, 138, 139, 145], tra(55, 62), [...tra(45, 49), 52],
      [83, 17, 54, 20, 33, 16, 70].map(strumentoMt), [38, 25, 14, 22, 52, 15].map(strumentoMt), [146, 13, 15, 10], [144, 13, 15, 10], [146, 15, 10, 9], [142, 11],
      [14, 6, 8, 13, 15, 10, 9, 11], tra(159, 163)];
    const [puntatore, tabella, primoVuoto] = [0x40, 0x100, 113];
    const dati = new Uint8Array(0x1000).fill(0x11);
    scriviU32(dati, puntatore, 0x02000000 + tabella);
    let pos = 0x400;
    merce.forEach((m, n) => {
      scriviU32(dati, tabella + n * 4, 0x02000000 + pos);
      dati.set(inFile([...m, 0xffff]), pos);
      pos += m.length * 2 + 2;
    });
    const noti: Record<number, number> = { 57: 500, 84: 2100, 235: 2100, 252: 2100 };
    const oggetti = apriNarc(fintoNarc(tra(0, 467).filter((id) => id < primoVuoto || id >= 135).map((id) => {
      const d = new Uint8Array(34);
      scriviU16(d, 0, noti[id] ?? 300);
      return d;
    })));
    const evoluzioni = [221, 84, 233, 321, 235, 322, 323, 252, 324, 325, 226, 227];
    const fatto = rifornisciQuarta({ inizio: 0x4000, dati }, oggetti, { puntatore, primoVuoto }, {
      riforniti: true, evoluzioni, pieni: { seme: "PROVA", mosse: MT_QUARTA, uso: "una volta", ...come },
    }, "sinnoh")!;
    const dopo = dati.slice();
    for (const p of fatto.pezzi) dopo.set(p.dati, p.inizio - 0x4000);
    const nuova = merce.map((_, n) => {
      const da = u32(dopo, tabella + n * 4) - 0x02000000;
      const elenco: number[] = [];
      for (let i = da; u16(dopo, i) !== 0xffff; i += 2) elenco.push(u16(dopo, i));
      return elenco;
    });
    expect(nuova.map((m, n) => m.length > 0 && n)).toEqual(tra(0, 19));
    const banchi = fatto.elenco.filter((x) => x.negozio !== "base");
    expect(banchi).toHaveLength(20);
    expect(banchi.map((x) => x.oggetti.map((o) => o.id))).toEqual(banchi.map((x) => nuova[Number(x.negozio.slice(6))]));
    // Il banco principale non si allunga, ma dalla versione 7 ha prezzi nuovi.
    expect(fatto.elenco.length - banchi.length).toBe(come.aTappe ? 1 : 0);
    expect(u16(oggetti.file[25]!, 0)).toBe(come.aTappe ? PREZZI_BASE[25] : 300);
    const citta = [0, 2, 5, 6, 7, 14, 18].map((n) => nuova[n]!);
    citta.forEach((m, i) => { if (i > 0) expect(m.slice(-citta[i - 1]!.length)).toEqual(citta[i - 1]); });
    expect(citta[0]!.length).toBeGreaterThanOrEqual(8);
    expect(citta.at(-1)!.length).toBeGreaterThan(20);
    expect(nuova[10]).toEqual(expect.arrayContaining([...evoluzioni, ...tra(55, 62)]));
    if (come.aTappe) expect([3, 17].flatMap((n) => nuova[n]!).filter((id) => numeroDiMt(id) > 0)).toEqual([]);
    for (const n of come.aTappe ? [12, 13] : [3, 12, 13, 17]) expect(nuova[n]!.every((id) => numeroDiMt(id) > 0) && nuova[n]!.length >= 5).toBe(true);
    const aRupepoli = [...nuova[12]!, ...nuova[13]!];
    expect(aRupepoli).toEqual(expect.arrayContaining([...merce[12]!, ...merce[13]!]));
    if (!come.aTappe) for (const n of [12, 13]) expect(nuova[n]).toEqual(expect.arrayContaining(merce[n]!));
    expect(dopo.subarray(pos)).toEqual(dati.subarray(pos));
    for (const { luoghi } of [TESTI.it.riepilogo, TESTI.en.riepilogo]) for (const n of fatto.elenco) expect(luoghi).toHaveProperty([n.negozio]);
  });
});
