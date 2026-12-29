// Punti allenamento agli avversari: il pezzo di gioco si riconosce solo se è tutto come previsto, e la modifica resta al suo posto.
import { describe, expect, it } from "vitest";
import { scriviU32, u16, u32 } from "../src/core/binario.ts";
import { leggiCodice } from "../src/core/codice.ts";
import { apriRom } from "../src/core/nds.ts";
import { arrivoDi, chiamateTra } from "../src/core/thumb.ts";
import { FORMATO_LIBERO, puntiAllenamento, puntiDi, ritocchiAllenamento } from "../src/dati/allenamento.ts";
import { TUTTI_I_PROFILI } from "../src/giochi/profili.ts";
import type { ProfiloSinnoh } from "../src/giochi/profili.ts";
import { generaRom } from "../src/random/genera.ts";
import { opzioniDa } from "../src/random/opzioni.ts";
import { testoRiepilogo } from "../src/random/riepilogo.ts";
import { romDiGioco } from "./dati-finti.ts";
import { romQuarta } from "./dati-quarta.ts";
import { squadreFinte, type Forma } from "./squadre-finte.ts";

describe("avversari allenati", () => {
  const forme: Forma[] = ["diamante", "platino", "johto", "unima"];

  it.each(forme)("riconosce il pezzo che prepara le squadre e ci mette la funzione nuova (%s)", (forma) => {
    const generazione = forma === "unima" ? 5 : 4;
    const { codice, posti, fini } = squadreFinte(forma);
    const p = puntiAllenamento(codice, generazione)!;
    expect(p.leggi.arrivo).toBe(posti.G);
    expect(p.scrivi.arrivo).toBe(posti.P);
    expect(p.ricalcola?.arrivo).toBe(generazione === 4 ? posti.R : undefined);
    expect(p.gancio.arrivo).toBe(forma === "unima" ? posti.S : posti.A);

    const ritocchi = ritocchiAllenamento(p)!;
    const nuovo = codice.slice();
    for (const [pos, dati] of ritocchi) nuovo.set(dati, pos);
    // Cambiano solo la chiamata del quarto giro e l'interno del terzo.
    for (let i = 0; i < codice.length; i++) {
      if (nuovo[i] === codice[i]) continue;
      expect(i >= p.spazio[0] && i < p.spazio[1] || i >= p.gancio.pos && i < p.gancio.pos + 4).toBe(true);
    }
    expect(p.spazio[1]).toBe(fini.get("CP"));
    expect(p.gancio.pos).toBe(fini.get("CPM")! - (forma === "unima" ? 12 : 4));
    expect(arrivoDi(nuovo, p.gancio.pos)).toBe(p.spazio[0]);
    // La funzione nuova chiama solo quelle riconosciute, e per ultima quella che ha sostituito.
    const chiamate = chiamateTra(nuovo, p.spazio[0], p.spazio[0] + ritocchi[0]![1].length).map((c) => c.arrivo);
    expect(chiamate).toEqual([posti.G, posti.G, posti.P, ...(generazione === 4 ? [posti.R] : []), p.gancio.arrivo]);
    expect(u16(nuovo, p.spazio[0])).toBe(0xb570);
  });

  it.each(forme)("nei giochi in commercio il pezzo è un po' diverso: dalla versione 8 lo trova, la 7 resta com'era (%s)", (forma) => {
    const generazione = forma === "unima" ? 5 : 4;
    const { codice, posti } = squadreFinte(forma, { vera: true });
    const motivi: string[] = [];
    const p = puntiAllenamento(codice, generazione, { perche: (m) => motivi.push(m) })!;
    expect([p.leggi.arrivo, p.scrivi.arrivo, p.ricalcola?.arrivo]).toEqual([posti.G, posti.P, generazione === 4 ? posti.R : undefined]);
    // In quinta generazione il pezzo di grafica si scarta dicendo perché.
    expect(motivi).toHaveLength(generazione === 5 ? 1 : 0);
    expect(ritocchiAllenamento(p)).not.toBeNull();
    expect(puntiAllenamento(codice, generazione, { versione: 7 })).toBeNull();
    expect(puntiAllenamento(squadreFinte(forma).codice, generazione, { versione: 7 })).not.toBeNull();
  });

  it("in Nero, Bianco e seguiti il gioco tiene dei numeri in mezzo al terzo giro: restano dove sono, e si usa il tratto dopo", () => {
    const { codice, fini } = squadreFinte("unima", { vera: true, numeri: 6 });
    const p = puntiAllenamento(codice, 5)!;
    const nuovo = codice.slice();
    for (const [pos, dati] of ritocchiAllenamento(p)!) nuovo.set(dati, pos);
    const numeriDi = (c: Uint8Array) => Array.from({ length: c.length / 4 }, (_, i) => [i * 4, u32(c, i * 4)] as const).filter(([, n]) => n >= 0x1234_5678 && n < 0x1234_567e);
    expect(numeriDi(codice)).toHaveLength(6);
    expect(numeriDi(nuovo)).toEqual(numeriDi(codice));
    expect(p.spazio).toEqual([numeriDi(codice).at(-1)![0] + 4, fini.get("CP")]);
    // I codici della versione 8, già condivisi, lì rinunciavano: devono dare ancora la stessa partita.
    expect(puntiAllenamento(codice, 5, { versione: 8 })).toBeNull();
    expect(puntiAllenamento(squadreFinte("unima", { vera: true }).codice, 5, { versione: 8 })).not.toBeNull();
  });

  it("due pezzi buoni sono troppi: non si sa quale sia quello giusto", () => {
    const { codice } = squadreFinte("unima");
    const doppio = new Uint8Array(codice.length * 2);
    doppio.set(codice);
    doppio.set(codice, codice.length);
    expect(puntiAllenamento(doppio, 5)).toBeNull();
  });

  it("i giri possono stare in un altro ordine", () => {
    expect(puntiAllenamento(squadreFinte("platino", { ordine: ["C", "CP", "CPM", "CM"] }).codice, 4)).not.toBeNull();
    expect(puntiAllenamento(squadreFinte("unima", { ordine: ["CP", "C", "CM", "CPM"] }).codice, 5)).not.toBeNull();
  });

  it("se qualcosa è diverso non tocca niente e dice che cosa", () => {
    const motivo = (codice: Uint8Array, generazione: 4 | 5) => {
      let perche = "";
      expect(puntiAllenamento(codice, generazione, { perche: (m) => { perche = m; } })).toBeNull();
      return perche;
    };
    expect(motivo(squadreFinte("johto", { estranea: true }).codice, 4)).toContain("non si trovano");
    expect(motivo(squadreFinte("diamante", { livello: 158 }).codice, 4)).toContain("ricalcolo");
    expect(motivo(squadreFinte("platino", { salto: true }).codice, 4)).toContain("nello spazio del terzo giro si salta da");
    expect(motivo(squadreFinte("johto").codice, 5)).toContain("non si trovano");
    expect(motivo(new Uint8Array(0), 5)).toContain("non si trovano");
  });

  it("i punti crescono con il livello e con la bravura dell'allenatore, e restano sotto il massimo del gioco", () => {
    expect([puntiDi(14, 31, 9), puntiDi(80, 31, 9)]).toEqual([13, 77]);
    // Dalla versione 10 crescono il doppio più in fretta, ma non superano mai quelli di chi gioca.
    expect([puntiDi(14, 31), puntiDi(30, 31), puntiDi(44, 31), puntiDi(80, 31), puntiDi(100, 31)]).toEqual([27, 58, 85, 85, 85]);
    expect(puntiDi(50, 17)).toBeLessThan(puntiDi(50, 23));
    // Sei statistiche insieme: il gioco ne conta al massimo 510.
    expect(puntiDi(87, 31, 9) * 6).toBeLessThanOrEqual(510);
    for (let livello = 1; livello <= 100; livello++) expect(puntiDi(livello, 31) * 6).toBeLessThanOrEqual(510);
    expect(FORMATO_LIBERO).toBe(2);
  });

  describe("in una partita intera", () => {
    const HARDCORE = "P6.L4.E1.G0.W10.X1.A0.N0.R0.S0.V7.CODICE";
    const [DOVE, PLATINO] = [0xa0000, TUTTI_I_PROFILI.find((p) => p.codice === "CPUI") as ProfiloSinnoh];
    const sinnoh = (con: boolean) => romQuarta(PLATINO, (codice) => { if (con) codice.set(squadreFinte("platino").codice, DOVE); });
    const unima = () => {
      const [corpo, { codice }] = [romDiGioco(), squadreFinte("unima")];
      const rom = new Uint8Array(corpo.length + codice.length);
      rom.set(corpo);
      rom.set(codice, corpo.length);
      scriviU32(rom, 0x20, corpo.length);
      scriviU32(rom, 0x2c, codice.length);
      return rom;
    };
    const gioca = async (rom: Uint8Array<ArrayBuffer>, codice: string) => {
      const { rom: nuova, riepilogo } = await generaRom(new Blob([rom]), opzioniDa(codice)!);
      return { riepilogo, prima: (await leggiCodice(await apriRom(new Blob([rom])))).dati, dopo: (await leggiCodice(await apriRom(nuova))).dati };
    };

    it.each([["Platino", () => sinnoh(true), DOVE, "platino"], ["Nero 2", unima, 0, "unima"]] as const)("Hardcore: gli avversari sono allenati (%s)", async (_, rom, dove, forma) => {
      const { riepilogo, prima, dopo } = await gioca(rom(), forma === "unima" ? HARDCORE.replace("N0", "N1") : HARDCORE); // il Nero 2 finto non ha i negozi
      expect(riepilogo.allenati).toBe(true);
      expect(testoRiepilogo(riepilogo)).toContain("AVVERSARI ALLENATI: anche i Pokémon");
      const attesi = squadreFinte(forma).codice;
      for (const [pos, dati] of ritocchiAllenamento(puntiAllenamento(attesi, forma === "unima" ? 5 : 4)!, 7)!) attesi.set(dati, pos);
      expect(dopo.subarray(dove, dove + attesi.length)).toEqual(attesi);
      expect(dopo.length).toBe(prima.length);
    });

    it("con la forma dei giochi in commercio entra dalla versione 8 e non cambia la 7", async () => {
      const rom = () => romQuarta(PLATINO, (codice) => { codice.set(squadreFinte("platino", { vera: true }).codice, DOVE); });
      expect((await gioca(rom(), HARDCORE.replace("V7", "V8"))).riepilogo.allenati).toBe(true);
      expect((await gioca(rom(), HARDCORE)).riepilogo.allenati).toBe(false);
    });

    it("se il pezzo non c'è, la partita si crea lo stesso e le istruzioni lo dicono", async () => {
      const { riepilogo } = await gioca(sinnoh(false), HARDCORE);
      expect(riepilogo.allenati).toBe(false);
      expect(testoRiepilogo(riepilogo)).toContain("non è stato possibile dare punti allenamento");
    });

    it("le altre difficoltà e i codici di prima non lo toccano", async () => {
      for (const codice of [HARDCORE.replace("V7", "V6"), HARDCORE.replace("L4", "L3"), HARDCORE.replace("L4", "L2")]) {
        const { riepilogo, prima, dopo } = await gioca(sinnoh(true), codice);
        expect(riepilogo.allenati).toBeNull();
        expect(dopo.subarray(DOVE, DOVE + 0x6000)).toEqual(prima.subarray(DOVE, DOVE + 0x6000));
      }
    });
  });
});
