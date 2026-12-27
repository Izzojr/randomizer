import { describe, expect, it } from "vitest";
import { crcSalvataggio, leggiSalvataggio } from "../src/dati/salvataggio.ts";
import { TUTTI_I_PROFILI } from "../src/giochi/profili.ts";
import { TESTI } from "../src/i18n/lingua.ts";
import { codiceDa, DIFFICOLTA, PREDEFINITE } from "../src/random/opzioni.ts";
import { daSalvataggio, leggiDiario, nuovaPartita, racconto, scriviDiario, tappeDi, type Partita } from "../src/ui/partite.ts";
import { salvataggioFinto, scriviCopia } from "./finto-salvataggio.ts";

const GIOCHI = [...new Set(TUTTI_I_PROFILI.map((p) => p.codice.slice(0, 3)))];
const codice = codiceDa({ ...PREDEFINITE, ...DIFFICOLTA.hardcore, seme: "SALVA" });
const partita = (gioco: string, altro: Partial<Partita> = {}): Partita => ({ ...nuovaPartita(`${gioco}I`, codice, 1000), ...altro });

describe("salvataggi", () => {
  it("usa il controllo CRC-16 CCITT", () => {
    expect(crcSalvataggio(new TextEncoder().encode("123456789"))).toBe(0x29b1);
  });
  it.each(GIOCHI)("legge medaglie, tempo e fine della storia: %s", (gioco) => {
    expect(leggiSalvataggio(salvataggioFinto(gioco, {}))).toMatchObject({ medaglie: [], ore: 0, minuti: 0, finita: false });
    const letto = leggiSalvataggio(salvataggioFinto(gioco, { medaglie: 0b111, ore: 312, minuti: 34 }))!;
    expect(letto).toMatchObject({ ore: 312, minuti: 34, finita: false });
    expect(letto.giochi).toContain(gioco);
    expect(letto.medaglie).toHaveLength(3);
    const tutte = leggiSalvataggio(salvataggioFinto(gioco, { medaglie: 0xff, kanto: 0xff, finita: true }))!;
    expect(tutte.finita).toBe(true);
    expect(tutte.medaglie).toHaveLength(gioco.startsWith("IP") ? 16 : 8);
    // I nomi sono gli stessi delle tappe, altrimenti il diario non le troverebbe.
    for (const nome of tutte.medaglie) expect(tappeDi(`${gioco}I`)).toContain(nome);
  });
  it("tra due copie sceglie l'ultima integra", () => {
    for (const gioco of ["ADA", "CPU", "IPG"]) {
      const dati = salvataggioFinto(gioco, { medaglie: 1, ore: 5 });
      expect(leggiSalvataggio(dati)!.ore).toBe(5);
      scriviCopia(dati, gioco, 1, 3, { medaglie: 3, ore: 9 });
      expect(leggiSalvataggio(dati)!.ore).toBe(9);
      // Se la più recente è rovinata, per esempio perché l'emulatore si è chiuso, vale quella di prima.
      dati[0x40000 + 0x70]! ^= 0xff;
      expect(leggiSalvataggio(dati)!.ore).toBe(5);
    }
    const dati = salvataggioFinto("IRE", { ore: 5 });
    scriviCopia(dati, "IRE", 1, 1, { ore: 4 });
    dati[0x19424]! ^= 0xff;
    expect(leggiSalvataggio(dati)!.ore).toBe(4);
  });
  it("accetta le righe aggiunte da DeSmuME e rifiuta gli altri file", () => {
    const dati = salvataggioFinto("IRE", { ore: 7 });
    const conCoda = new Uint8Array(dati.length + 0x7a);
    conCoda.set(dati);
    expect(leggiSalvataggio(conCoda)!.ore).toBe(7);
    for (const lungo of [0, 1, 512, 0x24000, 0x80000]) {
      for (const pieno of [0, 0xff, 0x5a]) expect(leggiSalvataggio(new Uint8Array(lungo).fill(pieno))).toBeNull();
    }
  });
});

describe("salvataggio nel diario", () => {
  const letto = (gioco: string, cosa: Parameters<typeof salvataggioFinto>[1]) => leggiSalvataggio(salvataggioFinto(gioco, cosa))!;
  it("segna l'ultimo boss nell'ordine della storia di quel gioco", () => {
    // Fannie viene terza in Platino e quinta in Diamante: la sua medaglia ha lo stesso posto nel file.
    const fino = (gioco: string, medaglie: number) => daSalvataggio(partita(gioco), letto(gioco, { medaglie }))!.tappa;
    expect([fino("CPU", 0b10011), fino("ADA", 0b10111), fino("CPU", 0b10111)]).toEqual(["Fannie", "Fannie", "Marzia"]);
    expect(daSalvataggio(partita("IRE"), letto("IRE", { medaglie: 3, ore: 6, minuti: 5 }))).toEqual({
      esito: "inCorso", tappa: "Velia", salvataggio: { medaglie: 2, ore: 6, minuti: 5 },
    });
  });
  it("va solo avanti e rispetta ciò che ha scritto chi gioca", () => {
    const tre = letto("IRE", { medaglie: 7 });
    expect(daSalvataggio(partita("IRE", { esito: "inCorso", tappa: "Ghecis" }), tre)!.tappa).toBe("Ghecis");
    expect(daSalvataggio(partita("IRE", { esito: "persa" }), tre)!.esito).toBe("persa");
    const fine = letto("IRE", { medaglie: 0xff, finita: true });
    expect(["daIniziare", "inCorso", "persa", "lasciata", "finita"].map((esito) => daSalvataggio(partita("IRE", { esito: esito as "persa" }), fine)!.esito))
      .toEqual(["finita", "finita", "persa", "lasciata", "finita"]);
  });
  it("rifiuta il salvataggio di un altro gioco", () => {
    expect(daSalvataggio(partita("IRB"), letto("IRE", {}))).toBeNull();
    expect(daSalvataggio(partita("IRA"), letto("IRB", {}))).toBeNull();
    // Diamante e Perla hanno lo stesso salvataggio: non si possono distinguere.
    expect(daSalvataggio(partita("APA"), letto("ADA", {}))).not.toBeNull();
  });
  it("resta nel diario e nel racconto, senza numeri impossibili", () => {
    const p = { ...partita("IRE"), ...daSalvataggio(partita("IRE"), letto("IRE", { medaglie: 1, ore: 3, minuti: 4 }))! };
    expect(leggiDiario(scriviDiario([p]))).toEqual([p]);
    expect(racconto(p, TESTI.it)).toContain("Dal salvataggio: 1 medaglia, 3 h 4 min");
    for (const strano of [5, "x", { medaglie: 99, ore: 1, minuti: 1 }, { medaglie: 1, ore: -1, minuti: 1 }, { medaglie: 1, ore: 1.5, minuti: 1 }]) {
      expect(leggiDiario(JSON.stringify({ partite: [{ ...p, salvataggio: strano }] }))![0]!.salvataggio).toBeNull();
    }
    // I diari salvati prima di questa funzione non hanno il campo.
    const { salvataggio: _, ...vecchia } = p;
    expect(leggiDiario(JSON.stringify({ partite: [vecchia] }))![0]!.salvataggio).toBeNull();
  });
});
