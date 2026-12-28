import { describe, expect, it } from "vitest";
import { scriviU16, scriviU32, u16, u32, type Byte } from "../src/core/binario.ts";
import { apriBlz, chiudiBlz } from "../src/core/compressione.ts";
import { apriNarc } from "../src/core/narc.ts";
import { apriRom, idDi, leggiFile } from "../src/core/nds.ts";
import { PREZZI, rifornisciPrimi } from "../src/dati/negozi.ts";
import { cambiaPunti, patratVisto, STARTER_ORIGINALI, trovaTipi } from "../src/dati/starter.ts";
import { PROFILI, type NegoziNelCodice } from "../src/giochi/profili.ts";
import { generaRom, negoziNelCodice } from "../src/random/genera.ts";
import { PREDEFINITE } from "../src/random/opzioni.ts";
import { testoRiepilogo } from "../src/random/riepilogo.ts";
import { REGOLE } from "../src/random/strategia.ts";
import { fintoNarc } from "./finta-rom.ts";
import { BASE_OVERLAY as BASE, cifra, romDiGioco } from "./dati-finti.ts";

const PRIMI = PROFILI.filter((p) => p.codice.startsWith("IRB") || p.codice.startsWith("IRA"));
const nero = PRIMI.find((p) => p.codice === "IRBI")!;
const dove = nero.negozi as NegoziNelCodice;

/** Codice finto con le tabelle dei negozi nei punti veri; il resto somiglia a un programma: ripetitivo ma non troppo. */
function codice(): Byte {
  const dati = new Uint8Array(0x58000);
  let x = 1;
  for (let i = 0; i < dati.length; i += 4) {
    x = (Math.imul(x, 1103515245) + 12345) >>> 0;
    scriviU32(dati, i, i % 64 < 40 ? 0xe5900000 | ((x >>> 16) & 0x3f) : x);
  }
  let pos = 0x51000;
  for (let n = 0; n < dove.quanti; n++) {
    const merce = n === 0 ? [4, 17, 18] : n === 21 ? [314, 254, 318] : n === 11 ? [6, 8, 137, 138, 139, 140, 141] : Array.from({ length: 5 + (n % 5) }, (_, i) => 328 + n + i);
    dati[dove.quantita + n] = merce.length;
    scriviU32(dati, dove.indirizzi + n * 4, BASE + pos);
    merce.forEach((id, i) => scriviU16(dati, pos + i * 2, id));
    pos += merce.length * 2 + 2;
  }
  return dati;
}
const parole = (...p: number[]) => {
  const b = new Uint8Array(p.length * 2);
  p.forEach((x, i) => scriviU16(b, i * 2, x));
  return b;
};
/** Come nelle palestre vere: foto, medaglia, musichetta, annuncio, poi parla il capopalestra. */
const palestra = (medaglia: number) => parole(286, medaglia, 214, medaglia, 170, 52, 2, 0, 54, 60, 0x400, 3, 4, 0, 0, 62, 2);
/** Alla riga 7 c'è "… riceve …!", con le caselle per il giocatore e il Pokémon. */
const ricevuto = Array.from({ length: 8 }, (_, i) => (i === 7 ? "\uf000\u0100\u0001\u0000 riceve\n\uf000\u0101\u0001\u0001!" : `Riga ${i}`));
const TUTTO = { riforniti: true, evoluzioni: [] };
const strumenti = () => Array.from({ length: 639 }, () => new Uint8Array(36));

/** Come fa il gioco: legge e scrive nella stessa memoria, dalla fine. */
function apriSulPosto(chiuso: Byte): Byte {
  const n = chiuso.length;
  const extra = u32(chiuso, n - 4);
  const memoria = new Uint8Array(n + extra);
  memoria.set(chiuso);
  if (extra === 0) return memoria;
  const parole = u32(chiuso, n - 8);
  const fine = n - (parole & 0xffffff);
  let [da, a] = [n - (parole >>> 24), n + extra];
  while (da > fine) {
    const segni = memoria[--da]!;
    for (let bit = 0x80; bit && da > fine; bit >>= 1) {
      if (!(segni & bit)) memoria[--a] = memoria[--da]!;
      else {
        const [alto, basso] = [memoria[--da]!, memoria[--da]!];
        const distanza = ((alto & 15) << 8 | basso) + 3;
        for (let l = (alto >> 4) + 3; l > 0; l--) { a--; memoria[a] = memoria[a + distanza]!; }
      }
    }
  }
  return memoria;
}

describe("compressione del codice", () => {
  it("si riapre identica, qualunque sia il contenuto", () => {
    const casuali = new Uint8Array(5000);
    let x = 7;
    casuali.forEach((_, i) => { x = (Math.imul(x, 48271) >>> 0) % 0x7fffffff; casuali[i] = x; });
    for (const dati of [codice(), new Uint8Array(9000), casuali, new Uint8Array(3), new Uint8Array([1, 2, 3, 4, 5])]) {
      const chiuso = chiudiBlz(dati);
      expect(apriBlz(chiuso).subarray(0, dati.length)).toEqual(dati);
      expect(apriSulPosto(chiuso).subarray(0, dati.length)).toEqual(dati);
    }
    expect(chiudiBlz(codice()).length).toBeLessThan(codice().length * 0.75);
  });
});

describe("Nero e Bianco", () => {
  it("ogni versione ha le posizioni dei negozi e tutte le zone esistono", () => {
    expect(PRIMI).toHaveLength(14);
    for (const p of PRIMI) {
      expect("overlay" in p.negozi && p.negozi.indirizzi > p.negozi.quantita).toBe(true);
      const zone = p.tappe.flatMap((t) => t.luoghi.flat());
      expect(new Set(zone).size).toBe(zone.length); // nessuna zona due volte
      expect(Math.max(...zone)).toBeLessThan(112);
    }
  });

  it("la Lega segue i suoi obiettivi, non quelli dell'ultima palestra", () => {
    for (const p of PROFILI) {
      const lega = p.tappe.filter((t) => t.lega);
      expect(lega.length).toBeGreaterThan(1);
      expect(lega.every((t) => t.finale)).toBe(true);
      for (const r of [REGOLE[3]!, REGOLE[4]!]) {
        expect(r.obiettivi.length).toBeGreaterThanOrEqual(p.tappe.length - lega.length);
      }
    }
  });

  it("cambia la merce senza allungare gli elenchi", () => {
    const prima = codice();
    const oggetti = apriNarc(fintoNarc(strumenti()));
    const { codice: dopo, elenco } = rifornisciPrimi(prima, BASE, oggetti, dove, TUTTO);
    expect(elenco.length).toBeGreaterThan(5);
    for (const { negozio, oggetti: venduti } of elenco) {
      const n = Number(negozio.replace("nero", ""));
      expect(venduti.length).toBe(prima[dove.quantita + n]);
      expect(new Set(venduti.map((v) => v.id)).size).toBe(venduti.length);
      const pos = u32(dopo, dove.indirizzi + n * 4) - BASE;
      expect(venduti.map((_, i) => u16(dopo, pos + i * 2))).toEqual(venduti.map((v) => v.id));
    }
    // Tabelle e negozio principale restano com'erano.
    expect(dopo.subarray(dove.indirizzi)).toEqual(prima.subarray(dove.indirizzi));
    expect(dopo.subarray(0x51000, 0x51006)).toEqual(prima.subarray(0x51000, 0x51006));
    expect(u16(oggetti.file[50]!, 0) * 10).toBe(PREZZI[50]);
  });

  it("mette in vendita gli strumenti per evolvere al posto di aromi e messaggi", () => {
    const evoluzioni = [221, 226, 227, 233, 235];
    const merceDi = (dati: Byte, n: number) => {
      const pos = u32(dati, dove.indirizzi + n * 4) - BASE;
      return Array.from({ length: dati[dove.quantita + n]! }, (_, i) => u16(dati, pos + i * 2));
    };
    const soli = rifornisciPrimi(codice(), BASE, apriNarc(fintoNarc(strumenti())), dove, { riforniti: false, evoluzioni });
    expect(soli.elenco).toEqual([]);
    expect(merceDi(soli.codice, 21)).toEqual([221, 226, 227]);
    expect(merceDi(soli.codice, 11)).toEqual([6, 8, 233, 235, 139, 140, 141]);
    expect(soli.evoluzioni.map((v) => [v.negozio, v.oggetti.map((x) => x.id)])).toEqual([["nero21", [221, 226, 227]], ["nero11", [233, 235]]]);
    for (let n = 0; n < dove.quanti; n++) {
      if (n !== 21 && n !== 11) expect(merceDi(soli.codice, n)).toEqual(merceDi(codice(), n));
    }
    // Insieme ai negozi riforniti restano tutti in vendita.
    const insieme = rifornisciPrimi(codice(), BASE, apriNarc(fintoNarc(strumenti())), dove, { riforniti: true, evoluzioni });
    const venduti = [...merceDi(insieme.codice, 21), ...merceDi(insieme.codice, 11)];
    for (const id of evoluzioni) expect(venduti).toContain(id);
    expect(merceDi(insieme.codice, 11)).toContain(50); // Caramella Rara
  });

  it("aggiorna l'overlay compresso, e lascia i negozi originali se qualcosa non torna", async () => {
    const prova = async (dati: Byte) => {
      const rom = romDiGioco(nero, { [dove.strumenti]: strumenti() }, { 21: [chiudiBlz(dati), true] });
      return negoziNelCodice(await apriRom(new Blob([rom])), dove, TUTTO);
    };
    const fatto = (await prova(codice()))!;
    const nuovo = fatto.file.get(21)!;
    expect(u32(fatto.voce.dati, 28)).toBe((nuovo.length | 1 << 24) >>> 0);
    expect(u32(fatto.voce.dati, 4)).toBe(BASE);
    const aperto = apriBlz(nuovo);
    expect(aperto[dove.quantita]).toBe(3);
    const sbagliato = codice();
    scriviU32(sbagliato, dove.indirizzi + 40, 12); // un indirizzo che non porta a un elenco
    expect(await prova(sbagliato)).toBeNull();
  });

  it("crea una ROM completa con starter, negozi e squadre studiate", async () => {
    const { punti, script, testo, storia, sprite, valigetta, overlay } = nero.starter;
    const comandi = Array.from({ length: script + 1 }, () => new Uint8Array(4) as Byte);
    for (const [n, posizioni] of Object.entries(punti!)) {
      const file = new Uint8Array(0x700);
      posizioni.forEach((elenco, k) => elenco.forEach((pos) => scriviU16(file, pos, STARTER_ORIGINALI[k]!)));
      comandi[Number(n)] = file;
    }
    comandi[script] = Uint8Array.from([0, 0, 0x24, 0, 0xa7, 2, 0xe7, 0, 0, 0]);
    for (const [k, medaglia] of [1, 3, 5, 7].entries()) comandi[[38, 126, 216, 242][k]!] = palestra(medaglia);
    const righe = Array.from({ length: 20 }, (_, i) => `Riga ${i} abbastanza lunga`);
    [righe[18], righe[17], righe[16]] = ["Tipo Erba!", "Tipo Fuoco!", "Tipo Acqua!"];
    const tipi = Array.from({ length: 17 }, (_, i) => ({ 9: "Fuoco", 10: "Acqua", 11: "Erba" })[i] ?? `T${i}`);

    // Un disegno con un punto solo, "compresso" senza riferimenti: un byte di segni ogni otto.
    const disegno = new Uint8Array(4656);
    disegno[48] = 5;
    const lz: number[] = [0x11, 4656 & 255, 4656 >> 8, 0];
    disegno.forEach((b, i) => { if (i % 8 === 0) lz.push(0); lz.push(b); });
    const disegni = Array.from({ length: 7 * 20 + 20 }, (_, i) =>
      (i % 20 === 0 ? Uint8Array.from(lz) : new Uint8Array(i % 20 === 18 ? 72 : 0)) as Byte);
    const versi = new Uint8Array(400).fill(7);
    versi.set([0xef, 1, 0xf2, 1, 0xf5, 1], 100);

    const prima = new Blob([romDiGioco(nero, {
      [nero.archivi.script]: comandi, [nero.archivi.testi]: [cifra(tipi)],
      [storia]: Array.from({ length: testo + 1 }, (_, i) => (i === testo ? cifra(righe) : i === nero.regali.file ? cifra(ricevuto) : new Uint8Array(4))),
      [sprite]: disegni,
      [valigetta]: Array.from({ length: 15 }, (_, i) => new Uint8Array(i < 6 ? 72 : 4656)),
      [dove.strumenti]: strumenti(),
    }, { 21: [chiudiBlz(codice()), true], [overlay]: [chiudiBlz(versi), true] })]);
    const o = { ...PREDEFINITE, regali: true, seme: "NERO", lotte: 4, percorsi: 6, starter: "scelti", starterScelti: [1, 4, 7] } as const;
    const { rom, riepilogo } = await generaRom(prima, o);
    const dopo = await apriRom(rom);
    const nuovi = apriNarc(await leggiFile(dopo, idDi(dopo, nero.archivi.script)));
    expect(u16(nuovi.file[782]!, 639)).toBe(1);
    expect(u16(nuovi.file[script]!, 2)).toBe(4);
    const suoni = apriBlz(await leggiFile(dopo, overlay));
    expect([100, 102, 104].map((p) => u16(suoni, p))).toEqual([1, 4, 7]);
    expect(riepilogo.regali.map((r) => r.tappa)).toEqual(["Aloé", "Camelia", "Anemone", "Aristide e Iris"]);
    riepilogo.regali.forEach(({ specie, livello }, k) => {
      const nuovo = nuovi.file[[38, 126, 216, 242][k]!]!;
      expect(u16(nuovo, 10)).toBe(30); // al posto dell'annuncio, il salto alla consegna
      const consegna = parole(268, 0x8010, specie, 0, livello);
      expect(Array.from(nuovo.keys()).some((i) => consegna.every((b, j) => nuovo[i + j] === b))).toBe(true);
    });
    expect(riepilogo.negozi.length).toBeGreaterThan(5);
    const istruzioni = testoRiepilogo(riepilogo);
    expect(istruzioni).toMatch(/Levantopoli\n {2}\d+₽: /);
    expect(istruzioni).not.toMatch(/undefined|\{\w+\}/);
  });

  it("scrive gli starter solo dove c'è davvero quello previsto", () => {
    const punti = nero.starter.punti!;
    const file = Array.from({ length: 783 }, () => new Uint8Array(0x700));
    for (const [n, posizioni] of Object.entries(punti)) {
      posizioni.forEach((elenco, k) => elenco.forEach((pos) => scriviU16(file[Number(n)]!, pos, STARTER_ORIGINALI[k]!)));
    }
    const script = apriNarc(fintoNarc(file));
    cambiaPunti(script, punti, [1, 4, 7]);
    expect(punti[782]!.map((e) => e.map((pos) => u16(script.file[782]!, pos)))).toEqual([1, 4, 7].map((x) => [x, x, x, x]));
    expect(u16(script.file[304]!, 0x19c)).toBe(1);
    expect(() => cambiaPunti(script, punti, [10, 11, 12])).toThrow(); // non sono più gli originali
  });

  it("registra Patrat al Pokédex, anche nella versione giapponese", () => {
    for (const [giapponese, pokedex, visto] of [[false, 0xe7, 0xde], [true, 0xe3, 0xda]] as const) {
      const script = Uint8Array.from([1, 2, 0x24, 0, 0xa7, 2, pokedex, 0, 0, 0, 9, 9]);
      const nuovo = patratVisto(script, giapponese);
      expect(u16(nuovo, 2)).toBe(4);
      const arrivo = 2 + 6 + u32(nuovo, 4);
      expect(arrivo).toBe(script.length);
      expect([...nuovo.subarray(arrivo)]).toEqual([0x24, 0, 0xa7, 2, pokedex, 0, 0, 0, visto, 0, 0, 0, 0xf8, 1, 5, 0]);
      expect(patratVisto(script, !giapponese)).toBe(script);
    }
  });

  it("trova da sola l'elenco dei tipi", () => {
    const righe = Array.from({ length: 20 }, (_, i) => `Riga ${i}`);
    [righe[18], righe[17], righe[16]] = ["Tipo Erba!", "Tipo Fuoco!", "Tipo Acqua!"];
    const tipi = ["Normale", "Lotta", "Volante", "Veleno", "Terra", "Roccia", "Coleottero", "Spettro", "Acciaio",
      "Fuoco", "Acqua", "Erba", "Elettro", "Psico", "Ghiaccio", "Drago", "Buio"];
    const testi = apriNarc(fintoNarc([cifra(righe), cifra([...tipi].reverse()), cifra(tipi)]));
    expect(trovaTipi(testi, cifra(righe), 18)).toEqual(tipi);
    expect(trovaTipi(apriNarc(fintoNarc([cifra(righe)])), cifra(righe), 18)).toBeNull();
  });
});
