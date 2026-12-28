// La decisione di ritirare un Pokémon, riscritta da zero: si riconosce il gioco dalle chiamate e, se qualcosa non torna, non
// si tocca niente. Le impronte sono quelle del codice provato istruzione per istruzione in un emulatore di processore.
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { u16, type Byte } from "../src/core/binario.ts";
import { traccia } from "../src/core/tracciatore.ts";
import { Montatore } from "../src/core/montatore.ts";
import { cambiRagionatiQuarta, cambiRagionatiQuinta } from "../src/dati/cambi.ts";
import { puntiCambi } from "../src/dati/cambi-quinta.ts";
import { puntiCambiQuarta } from "../src/dati/cambi-quarta.ts";
import { applica, type Ritocco } from "../src/dati/comodita.ts";
import { cambiFinti, cambiFintiQuarta, DATI, DATI_QUARTA } from "./cambi-finti.ts";

const impronta = (b: Uint8Array) => createHash("sha256").update(b).digest("hex").slice(0, 16);
const diversi = (a: Uint8Array, b: Uint8Array) => Array.from(a.keys()).filter((k) => a[k] !== b[k]);
/** I pezzi cambiati stanno tutti dentro la vecchia funzione, che resta lunga uguale. */
const soloDentro = (vecchio: Byte, ritocchi: Ritocco[], da: number, spazio: number) => {
  const cambiati = diversi(vecchio, applica(vecchio, ritocchi));
  return cambiati.length > 0 && cambiati[0]! >= da && cambiati.at(-1)! < da + spazio;
};

describe("lettura del codice senza eseguirlo", () => {
  it("segue numeri, distanze, pila e liste", () => {
    const m = new Montatore(0).daParte([4]).parola(0xb082).copia(4, 0).sullaPila(1, 4);
    m.sinistra(2, 1, 1).somma(2, 4, 2).numero(3, 0x3064).parola(0x5a00 | 3 << 6 | 2 << 3 | 3).dallaPila(1, 4).copia(0, 4).metti(2, 7);
    const dove = m.lunghezza;
    const codice = m.chiama({ arrivo: 0x100, arm: false }).parola(0xb002).riprendi([4]).finisci();
    const { chiamate, letture } = traccia(codice, 0, codice.length, ["a", "b"]);
    expect(chiamate[0]).toMatchObject({ pos: dove, arrivo: 0x100, valori: [{ base: "a", n: 0 }, { base: "b", n: 0 }, { base: "", n: 7 }, { base: `[a&b<<1+${0x3064}:2]`, n: 0 }] });
    expect(letture.filter((l) => l.byte === 2)).toEqual([{ pos: expect.any(Number), dove: { base: "a&b<<1", n: 0x3064 }, byte: 2 }]);
  });
  it("dopo un'uscita riparte dai registri del salto", () => {
    const m = new Montatore(0).daParte([4]).confronta(1, 0).saltaSe("diverso", "avanti").metti(0, 0).riprendi([4]).qui("avanti").chiama({ arrivo: 0x80, arm: false }).riprendi([4]);
    const codice = m.finisci();
    expect(traccia(codice, 0, codice.length, ["a", "b"]).chiamate[0]!.valori[0]).toEqual({ base: "a", n: 0 });
  });
});

describe("cambi ragionati, quinta generazione", () => {
  it("riconosce funzioni e dati con registri e distanze diverse", () => {
    const strane = { caso: 0x7c, squadra: 0x60, inCampo: 0x1c, lotta: 8 };
    for (const [forma, dati, attesa] of [[{}, DATI, "0ef6b83790086c3b"], [{ io: 4, mio: 5, pilaSuo: true }, DATI, "0ef6b83790086c3b"], [{ dati: strane }, strane, "11eb3a2de02888fd"]] as const) {
      const { codice, posti, conto, spazio } = cambiFinti(forma);
      const punti = puntiCambi(codice, conto)!;
      expect(punti).toMatchObject({ inizio: posti["cambi"], spazio, dati, primaStatistica: 1 });
      for (const [nome, c] of Object.entries(punti.funzioni)) expect([nome, c.arrivo]).toEqual([nome, posti[nome]]);
      const ritocchi = cambiRagionatiQuinta(codice)!;
      expect(soloDentro(codice, ritocchi, posti["cambi"]!, spazio)).toBe(true);
      expect(impronta(ritocchi[0]![1])).toBe(attesa);
    }
  });
  it("se il gioco è diverso non si tocca niente, e si sa perché", () => {
    const motivo = (codice: Uint8Array) => { let m = ""; expect(cambiRagionatiQuinta(codice, (x) => { m ||= x; })).toBeNull(); return m; };
    expect(motivo(cambiFinti({ potenziato: 5 }).codice)).toContain("statistiche");
    expect(motivo(cambiFinti({ distanzaCaso: 24 }).codice)).toContain("numeri a caso");
    // La funzione che dice i tipi ne diventa un'altra: chi la usa non torna più.
    const { codice, conto } = cambiFinti();
    const tipi = puntiCambi(codice, conto)!.funzioni.tipi.pos;
    codice.fill(0, tipi, tipi + 4);
    expect(motivo(codice)).not.toBe("");
  });
});

describe("cambi ragionati, quarta generazione", () => {
  it("riconosce funzioni, dati e dadi con distanze diverse", () => {
    const strane = { colpo: 0x3084, daChi: 0x308c, potenza: 0x3df, scelto: 0x21a0, prossimo: 0x21a8 };
    for (const [forma, dati, attesa] of [[{}, DATI_QUARTA, "0cb7f244d9b294b5"], [{ dati: strane, tipoInCampo: 28 }, strane, "4f45bf51b2e56dd7"]] as const) {
      const { codice, posti, spazio } = cambiFintiQuarta(forma);
      const punti = puntiCambiQuarta(codice, posti["cambi"]!)!;
      expect(punti).toMatchObject({ spazio, dati, valori: { ps: 162, specie: 173, abilita: 10, tipo1: 176, tipo2: 177, mossa: 54 } });
      for (const [nome, c] of Object.entries(punti.funzioni)) expect([nome, c.arrivo]).toEqual([nome, posti[nome]]);
      const ritocchi = cambiRagionatiQuarta(codice)!;
      // I due dadi di chi può già colpire forte passano da dieci a tre.
      expect(ritocchi.slice(1).map(([pos, b]) => [u16(codice, pos), [...b]])).toEqual([[0x210a, [3]], [0x210a, [3]]]);
      expect(soloDentro(codice, ritocchi.slice(0, 1), posti["cambi"]!, spazio)).toBe(true);
      expect(impronta(ritocchi[0]![1])).toBe(attesa);
    }
  });
  it("se il gioco è diverso o non c'è spazio non si tocca niente", () => {
    expect(cambiRagionatiQuarta(cambiFintiQuarta({ uovoStrano: true }).codice)).toBeNull();
    expect(cambiRagionatiQuarta(cambiFintiQuarta({ corta: true }).codice)).toBeNull();
    expect(cambiRagionatiQuarta(new Uint8Array(4096))).toBeNull();
  });
});
