// Il ragionamento degli avversari, eseguito con le regole del gioco: deve dire le stesse cose in tutti i giochi.
import { describe, expect, it } from "vitest";
import { scriviU32, u16, u32, type Byte } from "../src/core/binario.ts";
import { ATTACCHI, CLIMA, correggiScript } from "../src/dati/intelligenza-quarta.ts";
import { EFFETTI, LINGUE, mosseImprecise, scriviRagionamento } from "../src/dati/ragionamento.ts";
import { assemblaByte, assemblaParole, distribuisci, type Voce } from "../src/dati/script.ts";

const IMPRECISE = [59, 87, 126];
/** Che cosa vede l'avversario quando valuta una mossa. */
interface Situazione {
  classe: "supporto" | "fisica" | "speciale"; effetto: number; mossa: number; ko: boolean; danno: 0 | 1 | 2;
  efficacia: "normale" | "doppia" | "quadrupla"; psSuoi: number; psMiei: number; lento: boolean; viviSuoi: number; viviMiei: number;
  compagnoMeglio: boolean; superefficace: boolean; potenziatoLui: number; potenziatoIo: number;
  ultima: "supporto" | "fisica" | "speciale"; indifeso: boolean; entrato: boolean; compagno: boolean;
}
const BASE: Situazione = {
  classe: "fisica", effetto: 0, mossa: 1, ko: false, danno: 1, efficacia: "normale", psSuoi: 100, psMiei: 100, lento: false,
  viviSuoi: 5, viviMiei: 5, compagnoMeglio: false, superefficace: false, potenziatoLui: 0, potenziatoIo: 0, ultima: "fisica",
  indifeso: false, entrato: false, compagno: false,
};

/** Interprete dei comandi. `caso`: numeri da 0 a 255, uno per ogni tiro. */
function esegui(generazione: 4 | 5, codice: Byte, inizio: number, s: Situazione, caso: () => number): number {
  const C = LINGUE[generazione];
  let [pc, voto, letto] = [inizio, 100, 0];
  const parola = () => { const n = u32(codice, pc) | 0; pc += 4; return n; };
  const comando = () => { if (generazione === 4) return parola(); pc += 2; return u16(codice, pc - 2); };
  const passo = generazione === 4 ? 4 : 1;
  const se = (vero: boolean) => { const salto = parola(); if (vero) pc += salto * passo; };
  const ps = (chi: number) => (chi === 0 ? s.psSuoi : s.psMiei);
  for (let passi = 0; passi < 200; passi++) {
    const c = comando();
    if (c === C.fine) return voto;
    if (c === C.salta) se(true);
    else if (c === C.seCompagno) se(s.compagno);
    else if (c === C.haSuperefficace) se(s.superefficace);
    else if (c === C.effetto) letto = s.effetto;
    else if (c === C.mossa) letto = s.mossa;
    else if (c === C.categoria) letto = C[s.classe];
    else if (c === C.ultimaCategoria) letto = C[s.ultima];
    else if (c === C.inTabella) {
      let elenco = parola() * passo;
      const dopo = pc + (generazione === 4 ? 4 : 0);
      for (elenco += dopo; (u32(codice, elenco) | 0) !== -1 && (u32(codice, elenco) | 0) !== letto;) elenco += 4;
      se((u32(codice, elenco) | 0) !== -1);
    } else {
      const a = parola();
      if (c === C.punti) voto += a;
      else if (c === C.danno) letto = s.danno;
      else if (c === C.squadraViva) letto = a === 0 ? s.viviSuoi : s.viviMiei;
      else if (c === C.appenaEntrato) letto = Number(s.entrato);
      else if (c === C.potenziamenti) letto = a === 0 ? s.potenziatoLui : s.potenziatoIo;
      else if (c === C.seCaso) se(caso() < a);
      else if (c === C.seMinore) se(letto < a);
      else if (c === C.seMaggiore) se(letto > a);
      else if (c === C.seUguale) se(letto === a);
      else if (c === C.seDiverso) se(letto !== a);
      else if (c === C.seVelocita) se(a === Number(s.lento));
      else if (c === C.seMandaKo) se(s.ko);
      else if (c === C.compagnoFaDiPiu) se(s.compagnoMeglio);
      else if (c === C.seEfficacia) se(s.efficacia !== "normale" && a === C[s.efficacia]);
      else if (c === C.sePsSotto) { const n = parola(); se(ps(a) < n); }
      else if (c === C.sePsSopra) { const n = parola(); se(ps(a) > n); }
      else if (C.seIndifeso.some(([x]) => x === c)) { const n = parola(); se(s.indifeso && a === 0 && n === C.seIndifeso[0][2]); }
      else throw new Error(`Comando ${c} inatteso a ${pc}`);
    }
  }
  throw new Error("Lo script non finisce");
}

/** Uno script inventato con la tabella delle routine, come quello di Platino. `disturba`: una routine usata salta nello spazio da riusare. */
function scriptQuarta(disturba = false): { codice: Byte; inizi: number[] } {
  const DOPO = 40;
  const lunghezze: Record<number, number> = { 6: 99, 8: 284, 10: 47 };
  const parole: number[] = Array.from({ length: 32 }, () => 0);
  const inizi: number[] = [];
  const metti = (dati: readonly (number | null)[]) => { const qui = parole.length; parole.push(...dati.map((p) => p ?? 0)); return qui; };
  for (let quale = 0; quale < 11; quale++) {
    if (quale === 1 || quale === 9) inizi[quale] = metti(quale === 1 ? ATTACCHI : CLIMA);
    else inizi[quale] = metti(Array.from({ length: lunghezze[quale] ?? DOPO }, () => 77));
  }
  for (const quale of [29, 30, 31]) inizi[quale] = metti([77]);
  const vuota = metti([77]);
  for (let quale = 11; quale <= 28; quale++) inizi[quale] = vuota;
  for (const [quale, modello] of [[1, ATTACCHI], [9, CLIMA]] as const) {
    modello.forEach((p, k) => { if (p === null) parole[inizi[quale]! + k] = vuota - (inizi[quale]! + k + 1); });
  }
  if (disturba) parole.splice(inizi[2]!, 2, 76, inizi[8]! + 20 - (inizi[2]! + 2));
  inizi.forEach((n, i) => { parole[i] = n; });
  // Qualcosa prima dello script, perché la tabella non è all'inizio del codice.
  const prima = 100;
  const d = new Uint8Array((prima + parole.length) * 4);
  parole.forEach((p, i) => scriviU32(d, (prima + i) * 4, p >>> 0));
  return { codice: d, inizi: inizi.map((n) => n + prima) };
}

const ragionamento = scriviRagionamento(4, IMPRECISE);
const quinta = assemblaByte(scriviRagionamento(5, IMPRECISE));
const { codice, inizi } = scriptQuarta();
const quarta = correggiScript(codice, ragionamento)!;
/** Dove comincia la valutazione degli attacchi, letto dalla tabella come fa il gioco. */
const partenza = (d: Byte) => (100 + (u32(d, 101 * 4) | 0)) * 4;

/** Punti medi in quella situazione; controlla anche che le due generazioni ragionino allo stesso modo. */
function punti(cambia: Partial<Situazione>): number {
  const s = { ...BASE, ...cambia };
  let totale = 0;
  for (let k = 0; k < 256; k++) {
    // Due tiri nella stessa mossa non devono dare sempre lo stesso numero.
    const tiri = () => { let n = k; return () => { const x = n; n = (n * 5 + 77) % 256; return x; }; };
    const a = esegui(5, quinta, 0, s, tiri());
    expect(esegui(4, quarta.codice, partenza(quarta.codice), s, tiri())).toBe(a);
    totale += a;
  }
  return totale / 256;
}

describe("come ragionano gli avversari", () => {
  const migliore = { danno: 2 } as const;
  const supporto = { classe: "supporto", danno: 0 } as const;

  it("chi può mandare KO lo fa, con la mossa più sicura", () => {
    const pulito = punti({ ko: true, danno: 1 });
    for (const altra of [{ ...migliore, efficacia: "quadrupla" }, { ...supporto, effetto: EFFETTI.potenzia[1] }, { effetto: 7 }] as const) {
      expect(pulito).toBeGreaterThan(punti(altra) + 2);
    }
    expect(pulito).toBeGreaterThan(punti({ ko: true, mossa: IMPRECISE[0]! }));
    expect(pulito).toBeGreaterThan(punti({ ko: true, effetto: EFFETTI.costose[0] }));
    expect(pulito).toBeGreaterThan(punti({ ko: true, effetto: EFFETTI.lente[0] }));
    // Più lento dell'avversario: meglio il colpo che parte per primo.
    expect(punti({ ko: true, effetto: 103, lento: true })).toBeGreaterThan(pulito);
    expect(punti({ ko: true, effetto: 103 })).toBe(pulito);
  });

  it("un attacco adatto batte uno debole e una mossa di supporto qualunque", () => {
    expect(punti({ ...migliore, efficacia: "doppia" })).toBeGreaterThan(punti({ ...migliore }));
    expect(punti({ ...migliore })).toBeGreaterThan(punti({ ...supporto, effetto: 0 }));
    expect(punti({ danno: 1 })).toBeLessThan(100);
  });

  it("non si potenzia quando sta per cadere, e approfitta di chi dorme", () => {
    const potenzia = { ...supporto, effetto: EFFETTI.potenzia[1] };
    expect(punti({ ...potenzia, psMiei: 20 })).toBeLessThan(98);
    expect(punti({ ...potenzia, psSuoi: 20 })).toBeLessThan(100);
    expect(punti({ ...potenzia, potenziatoIo: 6 })).toBeLessThan(98);
    expect(punti({ ...potenzia, indifeso: true })).toBeGreaterThan(102);
  });

  it("si cura in tempo e lascia il posto a un compagno più adatto", () => {
    const cura = { ...supporto, effetto: EFFETTI.cura[0] };
    expect(punti({ ...cura, psMiei: 40 })).toBeGreaterThan(punti({ ...cura, psMiei: 90 }) + 5);
    const perno = { effetto: EFFETTI.perno[0], danno: 1 } as const;
    expect(punti({ ...perno, compagnoMeglio: true })).toBeGreaterThan(102);
    expect(punti({ ...perno, compagnoMeglio: true, superefficace: true })).toBeLessThan(100);
    expect(punti({ ...perno })).toBeLessThan(100);
  });

  it("esplode solo quando conviene e non colpisce mai il compagno", () => {
    expect(punti({ effetto: 7, psMiei: 90 })).toBe(97);
    expect(punti({ effetto: 7, psMiei: 20, viviMiei: 0 })).toBe(97);
    expect(punti({ effetto: 7, psMiei: 20 })).toBeGreaterThan(102);
    for (const effetto of [0, 7, 103, 228]) expect(punti({ effetto, compagno: true, ko: true })).toBe(100);
  });

  it("dà gli stessi voti in tutti i giochi, in tante situazioni diverse", () => {
    let n = 12345;
    const tira = (quanti: number) => { n = (n * 1103515245 + 12345) % 2147483648; return Math.floor(n / 65536) % quanti; };
    const effetti = [0, 3, ...new Set(Object.values(EFFETTI).flat())].filter((e) => e <= 276);
    const classi = ["supporto", "fisica", "speciale"] as const;
    const visti = new Set<number>();
    for (let k = 0; k < 400; k++) {
      visti.add(punti({
        classe: classi[tira(3)]!, effetto: effetti[tira(effetti.length)]!, mossa: tira(2) ? 1 : 59, ko: tira(4) === 0, danno: tira(3) as 0 | 1 | 2,
        efficacia: (["normale", "doppia", "quadrupla"] as const)[tira(3)]!, psSuoi: tira(101), psMiei: tira(101), lento: tira(2) === 1,
        viviSuoi: tira(6), viviMiei: tira(6), compagnoMeglio: tira(2) === 1, superefficace: tira(2) === 1, potenziatoLui: tira(5), potenziatoIo: tira(6),
        ultima: classi[tira(3)]!, indifeso: tira(4) === 0, entrato: tira(3) === 0,
      }));
    }
    expect(visti.size).toBeGreaterThan(25);
  });
});

describe("lo script nuovo nei giochi di quarta generazione", () => {
  it("entra nello spazio delle routine quasi mai usate, senza toccare le altre", () => {
    expect(quarta.ragiona).toBe(true);
    expect(quarta.codice).toHaveLength(codice.length);
    const fine = (quale: number) => Math.min(...inizi.filter((n) => n > inizi[quale]!));
    const libero = (i: number) => [1, 6, 8, 9, 10].some((quale) => i >= inizi[quale]! && i < fine(quale)) || (i >= 100 && i < 132);
    for (let i = 0; i < codice.length / 4; i++) if (!libero(i)) expect(u32(quarta.codice, i * 4)).toBe(u32(codice, i * 4));
    // Chi non usa quelle routine continua a trovare le sue; le tre riusate diventano vuote.
    for (const quale of [0, 2, 3, 4, 5, 7, 9, 29, 30, 31]) expect(u32(quarta.codice, (100 + quale) * 4)).toBe(u32(codice, (100 + quale) * 4));
    for (const quale of [6, 8, 10]) expect(u32(quarta.codice, (100 + quale) * 4)).toBe(u32(codice, 111 * 4));
  });

  it("se quello spazio serve a qualcuno resta la correzione di prima", () => {
    const prima = correggiScript(codice)!;
    expect(prima.ragiona).toBe(false);
    const { codice: disturbato } = scriptQuarta(true);
    expect(correggiScript(disturbato, ragionamento)).toEqual(correggiScript(disturbato));
    const lunghissimo = scriviRagionamento(4, Array.from({ length: 200 }, (_, i) => i));
    expect(correggiScript(codice, lunghissimo)).toEqual(prima);
  });
});

describe("assemblare gli script", () => {
  it("rifiuta etichette doppie o mancanti", () => {
    for (const assembla of [assemblaByte, assemblaParole]) {
      expect(() => assembla(["a:", [77], "a:"])).toThrow("doppia");
      expect(() => assembla([[76, "b"], [77]])).toThrow("mancante");
    }
  });
  it("divide lo script solo dove non prosegue da solo", () => {
    const voci: Voce[] = [[4, 1], [77], "a:", [4, 2], [76, "b"], "b:", { elenco: [1, 2, 3] }];
    expect(distribuisci(voci, new Set([76, 77]), [{ inizio: 0, posto: 3 }, { inizio: 50, posto: 8 }]))
      .toEqual([{ inizio: 0, voci: [[4, 1], [77]] }, { inizio: 50, voci: ["a:", [4, 2], [76, "b"], "b:", { elenco: [1, 2, 3] }] }]);
    expect(distribuisci(voci, new Set([76, 77]), [{ inizio: 0, posto: 3 }, { inizio: 50, posto: 7 }])).toBeNull();
  });
  it("riconosce le mosse che sbagliano spesso", () => {
    const dati = { mossa: (m: number) => ({ tipo: 0, categoria: m === 4 ? 0 : 1, potenza: 80, precisione: [100, 85, 80, 0, 70][m]!, priorita: 0, colpi: 1 }) };
    expect(mosseImprecise(dati, 5)).toEqual([2]);
  });
});
