import { describe, expect, it } from "vitest";
import { scriviU16, u16, type Byte } from "../src/core/binario.ts";
import { apriNarc } from "../src/core/narc.ts";
import { passo, postiSquadra } from "../src/dati/allenatori.ts";
import { posti } from "../src/dati/incontri.ts";
import { leggiMosse } from "../src/dati/mosse.ts";
import { arricchisciMeandri, PREZZI, PREZZO_EVOLUZIONI, rifornisci, vendiEvoluzioni } from "../src/dati/negozi.ts";
import { BABY, leggiSpecie, LEGGENDARI } from "../src/dati/specie.ts";
import { debolezze, efficacia, TIPI } from "../src/dati/tipi.ts";
import { analizzaFamiglie } from "../src/random/famiglie.ts";
import { generaRom } from "../src/random/genera.ts";
import { curva, curvaSelvatici, livelloAllenatore } from "../src/random/livelli.ts";
import { grandezza, mosseHardcore, REGOLE, regolePer, type Regole } from "../src/random/strategia.ts";
import { generaLotte } from "../src/random/lotte.ts";
import { fragilita } from "../src/random/studiate.ts";
import { codiceDa, DIFFICOLTA, opzioniDa, PREDEFINITE, type Opzioni, VARIAZIONI_LIVELLI } from "../src/random/opzioni.ts";
import { generaPercorsi } from "../src/random/percorsi.ts";
import { testoRiepilogo } from "../src/random/riepilogo.ts";
import { allenatori, evoluzioni, incontri, romDiGioco, statistiche } from "./dati-finti.ts";
import { fintoNarc } from "./finta-rom.ts";

const narc = (file: Byte[]) => apriNarc(fintoNarc(file));
const specie = leggiSpecie(narc(statistiche()), narc(evoluzioni()));
const opzioni = (altre: Partial<Opzioni> = {}): Opzioni => ({ ...PREDEFINITE, ...DIFFICOLTA.hardcore, seme: "HC", ...altre });
const tipo = (nome: (typeof TIPI)[number]) => TIPI.indexOf(nome);

// Mosse: 1 Normale 40, 2 Lotta 60, 3 Spettro 60, 4 Fuoco 250, 14 potenziamento, 45 Ruggito.
const elenco = Array.from({ length: 46 }, () => new Uint8Array(5));
[[1, 0, 1, 40], [2, 1, 1, 60], [3, 7, 1, 60], [4, 9, 2, 250]].forEach(([m, t, c, p]) =>
  elenco[m!]!.set([t!, 0, c!, p!, 100]));
const apprese = new Uint8Array(28);
[[45, 1], [1, 1], [2, 1], [3, 1], [4, 1], [14, 1], [0xffff, 0xffff]].forEach(([m, l], i) => {
  scriviU16(apprese, i * 4, m!);
  scriviU16(apprese, i * 4 + 2, l!);
});
const mosse = leggiMosse(narc(Array.from({ length: 709 }, () => apprese)), narc(elenco));

describe("tipi", () => {
  it("efficacia della quinta generazione", () => {
    expect(efficacia(tipo("elettro"), [tipo("acqua"), tipo("volante")])).toBe(4);
    expect(efficacia(tipo("normale"), [tipo("spettro")])).toBe(0);
    expect(efficacia(tipo("buio"), [tipo("acciaio")])).toBe(0.5); // cambia dalla sesta
    expect(efficacia(tipo("drago"), [tipo("drago")])).toBe(2);
    expect(debolezze(tipo("normale"))).toEqual([tipo("lotta")]);
  });
});

describe("Hardcore", () => {
  const genera = (seme: string) => {
    const a = allenatori();
    const record = narc(a.map((x) => x.record));
    const squadre = narc(a.map((x) => x.squadra));
    const limiti = { primeLotte: [5], insieme: [8], boss: [6, 20], fissi: [] };
    generaLotte(record, squadre, specie, opzioni({ seme }), { mosse, limiti });
    return { record, squadre, prima: a };
  };

  it("ogni avversario ha mosse vere e uno strumento, senza baby né leggendari", () => {
    for (const seme of ["A", "B", "C"]) {
      const { record, squadre, prima } = genera(seme);
      record.file.forEach((scheda, i) => {
        if (i === 0 || i === 5) return;
        const s = squadre.file[i]!;
        const pos = postiSquadra(scheda, s);
        expect(scheda[0]! & 3).toBe(3);
        expect(s.length).toBe(pos.length * passo(3));
        const alto = Math.max(...postiSquadra(prima[i]!.record, prima[i]!.squadra).map((p) => prima[i]!.squadra[p + 2]!));
        for (const p of pos) {
          const id = u16(s, p + 4);
          expect(BABY.has(id) || LEGGENDARI.has(id)).toBe(false);
          expect(u16(s, p + 8)).toBeGreaterThan(0);
          const quattro = [0, 2, 4, 6].map((k) => u16(s, p + 10 + k)).filter(Boolean);
          expect(new Set(quattro).size).toBe(quattro.length);
          expect(quattro.some((m) => mosse.mossa(m).potenza > 0)).toBe(true);
          expect(quattro).not.toContain(45);
        }
        expect(Math.max(...pos.map((p) => s[p + 2]!))).toBeGreaterThan(Math.min(99, alto));
      });
    }
  });

  it("chi non sa attaccare resta fuori e gli allenatori comuni non hanno tutti lo stesso strumento", () => {
    // Le specie pari conoscono solo il potenziamento.
    const inermi = { ...mosse, note: (id: number, livello: number) => (id % 2 === 0 ? [14] : mosse.note(id, livello)), mt: [] };
    const visti = new Set<number>();
    for (const [lotte, seme] of [[3, "A"], [4, "B"]] as const) {
      const a = allenatori();
      const [record, squadre] = [narc(a.map((x) => x.record)), narc(a.map((x) => x.squadra))];
      generaLotte(record, squadre, specie, opzioni({ seme, lotte }), { mosse: inermi, limiti: { primeLotte: [], insieme: [], boss: [6], fissi: [] } });
      record.file.forEach((scheda, i) => {
        if (i === 0) return;
        for (const p of postiSquadra(scheda, squadre.file[i]!)) {
          expect(u16(squadre.file[i]!, p + 4) % 2).toBe(1);
          if (i !== 6) visti.add(u16(squadre.file[i]!, p + 8));
        }
      });
    }
    expect(visti.size).toBeGreaterThanOrEqual(8);
  });

  it("la prima lotta del rivale è alla pari e solo con attacchi", () => {
    const { record, squadre, prima } = genera("A");
    const [scheda, s] = [record.file[5]!, squadre.file[5]!];
    const pos = postiSquadra(scheda, s);
    expect(scheda[0]! & 2 || scheda[0]! & 1).toBeTruthy();
    expect(s.length).toBe(pos.length * passo(scheda[0]!));
    expect(pos.map((p) => s[p + 2])).toEqual(
      postiSquadra(prima[5]!.record, prima[5]!.squadra).map((p) => prima[5]!.squadra[p + 2]));
    for (const p of pos) {
      const quattro = [8, 6, 4, 2].map((k) => u16(s, p + passo(scheda[0]!) - k)).filter(Boolean);
      expect(quattro.length).toBeGreaterThan(0);
      expect(quattro.every((m) => mosse.mossa(m).potenza > 0)).toBe(true);
    }
  });

  it("dalla versione 6 il rivale ha tre Pokémon già alla seconda sfida e gli altri non pescano dal fondo", () => {
    const [prima, adesso] = [5, 6].map((versione) => regolePer({ lotte: 4, versione })!) as [Regole, Regole];
    expect([5, 8, 21].map((l) => grandezza(prima, "rivale", l))).toEqual([2, 2, 4]);
    expect([5, 8, 21].map((l) => grandezza(adesso, "rivale", l))).toEqual([2, 3, 4]);
    for (const k of [0, 1] as const) expect(adesso.normali[k][1]).toBeLessThan(prima.normali[k][1]);
    // Le altre difficoltà non cambiano.
    for (const lotte of [1, 2, 3]) expect(regolePer({ lotte, versione: 6 })).toBe(regolePer({ lotte, versione: 5 }));
  });

  it("due Pokémon uguali nella stessa squadra non hanno mosse in comune", () => {
    for (const ruolo of ["attacco", "potenziamento"] as const) {
      const primo = mosseHardcore(specie[23]!, 40, mosse, ruolo, false).mosse;
      const secondo = mosseHardcore(specie[23]!, 40, mosse, ruolo, false, { gemello: primo.slice(0, 2) }).mosse;
      expect(primo.length).toBeGreaterThan(2);
      expect(secondo.length).toBeGreaterThan(0);
      expect(secondo.some((m) => primo.slice(0, 2).includes(m))).toBe(false);
    }
  });

  it("con le mosse più utili salgono i boss di metà viaggio, non il primo né quelli del finale", () => {
    for (const lotte of [3, 4]) {
      const [senza, con] = [[], ["mosse"]].map((extra) => regolePer({ lotte, versione: 6, extra })!) as [Regole, Regole];
      const salita = con.obiettivi.map((x, i) => senza.obiettivi[i]! - x);
      expect([salita[0], ...salita.slice(-2)]).toEqual([0, 0, 0]);
      expect(salita.slice(1, 8).every((x) => x > 0 && x <= 1.001)).toBe(true);
      expect({ ...con, obiettivi: [] }).toEqual({ ...senza, obiettivi: [] });
    }
    for (const lotte of [0, 1, 2]) expect(regolePer({ lotte, versione: 6, extra: ["mosse"] })).toBeUndefined();
    for (const versione of [1, 5]) for (const lotte of [3, 4]) {
      expect(regolePer({ lotte, versione, extra: ["mosse"] })).toBe(regolePer({ lotte, versione }));
    }
  });

  it("dalla versione 7 i boss sono più duri, la Lega resta com'era e senza le mosse più utili c'è un po' di respiro", () => {
    for (const lotte of [3, 4]) {
      const [prima, adesso] = [6, 7].map((versione) => regolePer({ lotte, versione, extra: ["mosse"] })!) as [Regole, Regole];
      // In Hardcore gli obiettivi non si possono confrontare: dalla 7 la stima conta anche forza media e debolezze in comune.
      const media = (r: Regole) => r.obiettivi.reduce((t, x) => t + x, 0) / r.obiettivi.length;
      if (lotte === 3) expect(media(adesso)).toBeLessThan(media(prima));
      else expect(adesso).toMatchObject({ compagniPari: true, coperturaInPiu: true, cureInPiu: 2, cambiaPalestre: true });
      for (const cosa of ["obiettiviLega", "cureLega", "cureCampione", "curva"] as const) expect(adesso[cosa]).toEqual(prima[cosa]);
    }
    const [senza, con] = [[], ["mosse"]].map((extra) => regolePer({ lotte: 4, versione: 7, extra })!) as [Regole, Regole];
    expect(senza.respiro).toBeGreaterThan(0);
    expect({ ...senza, respiro: undefined }).toEqual({ ...con, respiro: undefined });
    for (const lotte of [0, 1, 2]) expect(regolePer({ lotte, versione: 7 })).toBe(regolePer({ lotte, versione: 6 }));
  });

  it("una squadra regge di più se è forte e se i suoi Pokémon non soffrono tutti lo stesso attacco", () => {
    const finta = (forza: number, tipi: (typeof TIPI)[number][]) => {
      const sue = tipi.map((t) => ({ forza, tipi: [tipo(t), tipo(t)] })) as unknown as Parameters<typeof fragilita>[1];
      return fragilita(sue.map((_, specie) => ({ specie, livello: 60 })), sue);
    };
    const uguali = Array.from({ length: 6 }, () => "fuoco" as const), varia = ["fuoco", "acqua", "erba", "elettro", "acciaio", "buio"] as const;
    expect(finta(540, [...varia])).toBeLessThan(finta(540, uguali));
    expect(finta(580, uguali)).toBeLessThan(finta(500, uguali));
  });

  describe("il rivale dalla versione 7", () => {
    // La stessa persona in sei lotte, sempre più in alto: la quarta è in coppia e lì porta pochi Pokémon.
    const STARTER = [498, 498, 499, 499, 500, 500, 500], LIVELLI = [8, 16, 24, 30, 36, 45, 57];
    const COMPAGNI = [[23], [23], [23, 44], [44], [23, 44, 70], [44, 70, 90], [23, 44, 70, 90]];
    // Nei dati finti gli starter non si evolvono: qui sì, come nel gioco.
    const evo = evoluzioni();
    [[498, 17], [499, 36]].forEach(([da, livello]) => [4, livello!, da! + 1].forEach((x, k) => scriviU16(evo[da!]!, k * 2, x)));
    const conStarter = leggiSpecie(narc(statistiche()), narc(evo));
    const viaggio = (versione: number, seme: string) => {
      const fatte = STARTER.map((starter, i) => {
        const specieSue = [...COMPAGNI[i]!, starter];
        const [scheda, squadra] = [new Uint8Array(20), new Uint8Array(specieSue.length * passo(0))];
        [scheda[1], scheda[3]] = [145, specieSue.length];
        specieSue.forEach((x, k) => { squadra[k * passo(0) + 2] = LIVELLI[i]!; scriviU16(squadra, k * passo(0) + 4, x); });
        return { scheda, squadra };
      });
      const record = narc([new Uint8Array(20), ...fatte.map((x) => x.scheda), new Uint8Array(20).fill(6, 3, 4)]);
      const boss = new Uint8Array(6 * passo(0));
      for (let k = 0; k < 6; k++) { boss[k * passo(0) + 2] = 60; scriviU16(boss, k * passo(0) + 4, 100 + k); }
      const squadre = narc([new Uint8Array(8), ...fatte.map((x) => x.squadra), boss]);
      generaLotte(record, squadre, conStarter, opzioni({ versione, seme }), {
        mosse, limiti: { primeLotte: [1], insieme: [4], boss: [8], fissi: [] },
        appuntamenti: new Map([[8, { tappa: 7 }]]),
        // Un giocatore finto per cui ogni squadra è troppo facile, ma alcune meno di altre.
        sfidanti: () => (squadra) => 20 + (squadra.reduce((t, x, i) => t + JSON.stringify(x).length * (i + 3), 0) % 97) / 10,
      });
      return LIVELLI.map((_, i) => {
        const [scheda, squadra] = [record.file[i + 1]!, squadre.file[i + 1]!];
        const pos = postiSquadra(scheda, squadra);
        return { specie: pos.map((x) => u16(squadra, x + 4)), livelli: pos.map((x) => squadra[x + 2]!), cure: u16(scheda, 4) };
      });
    };
    const famiglia = analizzaFamiglie(conStarter).famiglia;
    const semi = Array.from({ length: 12 }, (_, i) => `RIVALE${i}`);

    it("tiene sempre lo starter e il compagno di spicco, ma ogni tanto cambia gli altri", () => {
      let cambiati = 0;
      for (const seme of semi) {
        const importanti = viaggio(7, seme).filter((_, i) => LIVELLI[i]! >= 14 && i !== 3).map((x) => x.specie.map((s) => famiglia[s]!));
        for (const f of importanti) expect(new Set(f).size).toBe(f.length);
        const sempre = importanti.reduce((x, y) => x.filter((s) => y.includes(s)));
        expect(sempre.length, `${seme}: ${JSON.stringify(importanti)}`).toBeGreaterThanOrEqual(2);
        for (let i = 1; i < importanti.length; i++) cambiati += importanti[i - 1]!.filter((s) => !importanti[i]!.includes(s)).length;
      }
      expect(cambiati).toBeGreaterThan(semi.length);
    });

    it("si prepara come un boss, tranne all'inizio e nelle lotte in coppia", () => {
      const [prima, adesso] = [6, 7].map((versione) => viaggio(versione, "RIVALE0"));
      expect(adesso![0]).toEqual(prima![0]);
      expect(prima!.map((x) => x.cure)).toEqual(LIVELLI.map(() => 0));
      expect(adesso!.map((x) => x.cure > 0)).toEqual([false, true, true, false, true, true, true]);
      expect(adesso!.map((x) => x.specie.length)).toEqual([2, 4, 5, 3, 6, 6, 6]);
      for (const i of [1, 2, 4, 5, 6]) expect(Math.max(...adesso![i]!.livelli) - Math.min(...adesso![i]!.livelli)).toBeLessThanOrEqual(2);
    });
  });

  it("squadre piene per i boss, limitate nelle lotte in più persone", () => {
    const { record, prima } = genera("A");
    expect(record.file[5]![3]).toBe(prima[5]!.record[3]); // prima lotta del rivale
    expect(record.file[8]![3]).toBe(Math.max(3, prima[8]!.record[3]!));
    expect(record.file[20]![3]).toBe(6);
    expect(u16(record.file[20]!, 4)).toBe(23); // il boss si cura
    expect([3, 9, 25].map((l) => grandezza(REGOLE[4]!, "normale", l))).toEqual([1, 2, 3]);
    expect([13, 18, 24].map((l) => grandezza(REGOLE[4]!, "boss", l))).toEqual([4, 5, 6]);
    expect([5, 14, 20, 65, 100].map(curva)).toEqual([6, 20, 27, 85, 100]);
    for (let l = 2; l <= 100; l++) {
      expect(curva(l)).toBeGreaterThan(curva(l - 1) - 1);
      expect(curva(l)).toBeGreaterThanOrEqual(curvaSelvatici(l));
    }
  });

  it("la percentuale scelta si aggiunge ai livelli della Hardcore", () => {
    expect([13, 59].map((l) => livelloAllenatore(l, 4, 10))).toEqual([20, 85]);
    expect([13, 59].map((l) => livelloAllenatore(l, 2, 10))).toEqual([14, 65]);
    for (const l of [5, 12, 30, 59]) {
      for (const [i, v] of VARIAZIONI_LIVELLI.entries()) {
        const altri = VARIAZIONI_LIVELLI.slice(i + 1).map((w) => livelloAllenatore(l, 4, w));
        expect(Math.min(101, ...altri)).toBeGreaterThanOrEqual(livelloAllenatore(l, 4, v));
        expect(livelloAllenatore(l, 4, v)).toBeLessThanOrEqual(100);
      }
    }
  });

  it("le mosse coprono più tipi, seguono il ruolo e non sono troppo forti all'inizio", () => {
    const s = { ...specie[1]!, tipi: [0], attacco: 80, macchine: new Uint8Array(16) };
    const fatto = mosseHardcore(s, 12, mosse, "potenziamento", false);
    expect(fatto).toEqual({ mosse: expect.arrayContaining([1, 2, 3, 14]), ruolo: "potenziamento" });
    expect(mosseHardcore(s, 40, mosse, "attacco", false).mosse).toContain(4);
    // Senza mosse di disturbo il ruolo diventa quello di chi attacca.
    expect(mosseHardcore(s, 12, mosse, "disturbo", false).ruolo).toBe("attacco");
  });

  it("i selvatici ragionati non sono né scarsi né esagerati", () => {
    const famiglie = analizzaFamiglie(specie);
    const n = narc(incontri());
    generaPercorsi(n, specie, opzioni());
    n.file.forEach((zona) => posti(zona).forEach((p) => {
      const id = u16(zona, p.pos);
      if (!id) return;
      expect(famiglie.forzaFinale[id]).toBeGreaterThanOrEqual(390);
      expect(famiglie.forzaFinale[id]).toBeLessThan(590);
    }));
  });

  it("il codice conserva i negozi e quelli vecchi restano validi", () => {
    const o = opzioni({ negozi: "riforniti" });
    expect(opzioniDa(codiceDa(o))).toEqual(o);
    expect(opzioniDa("P3.L2.E1.G0.W10.X0.A0.S0.PROVA9")).toMatchObject({ negozi: "auto", lotte: 2, seme: "PROVA9" });
  });

  it("le istruzioni riportano i limiti di livello", async () => {
    const { riepilogo } = await generaRom(new Blob([romDiGioco()]), opzioni({ negozi: "originali" }));
    const limiti = [{ nome: "Komor", livello: 16 }];
    const negozi = [{ negozio: "30", oggetti: [{ id: 155, prezzo: 100 }] }];
    const testo = testoRiepilogo({ ...riepilogo, limiti, negozi });
    expect(testo).toContain("Komor: 16");
    expect(testo).toContain("Venturia\n  100₽: ");
    expect(testo).not.toMatch(/undefined|\{\w+\}/);
  });
});

describe("negozi", () => {
  const dove = { merce: "", dimensioni: "", strumenti: "", meandri: "", inizioDimensioni: 4 };
  const strumenti = () => narc(Array.from({ length: 639 }, () => new Uint8Array(36)));

  it("cambia merce, quantità e prezzi insieme", () => {
    const merce = narc(Array.from({ length: 32 }, () => new Uint8Array(14).fill(1)));
    const oggetti = strumenti();
    const { dimensioni, elenco } = rifornisci(merce, new Uint8Array(40).fill(7), oggetti, dove);
    for (const { negozio, oggetti: venduti } of elenco) {
      expect(merce.file[Number(negozio)]!.length).toBe(venduti.length * 2);
      expect(dimensioni[4 + Number(negozio)]).toBe(venduti.length);
      expect(new Set(venduti.map((x) => x.id)).size).toBe(venduti.length);
    }
    expect(u16(oggetti.file[50]!, 0) * 10).toBe(PREZZI[50]);
    expect(merce.file[0]).toEqual(new Uint8Array(14).fill(1)); // il banco principale resta
    expect(() => rifornisci(merce, new Uint8Array(40), oggetti, dove)).toThrow();
  });

  it("gli strumenti per evolvere si aggiungono al venditore di aromi, senza togliergli niente", () => {
    const aromi = Uint8Array.from([314, 254, 318].flatMap((id) => [id & 255, id >> 8]));
    const merce = narc(Array.from({ length: 32 }, (_, i) => (i === 22 ? aromi : new Uint8Array(14).fill(1))));
    const quantita = new Uint8Array(40).fill(7);
    quantita[4 + 22] = 3;
    const oggetti = strumenti();
    const { dimensioni, elenco } = vendiEvoluzioni(merce, quantita, oggetti, dove, [233, 221, 84])!;
    expect(Array.from({ length: 6 }, (_, i) => u16(merce.file[22]!, i * 2))).toEqual([314, 254, 318, 233, 221, 84]);
    expect(dimensioni[4 + 22]).toBe(6);
    expect(elenco).toEqual([{ negozio: "22", oggetti: [233, 221, 84].map((id) => ({ id, prezzo: PREZZO_EVOLUZIONI })) }]);
    expect(u16(oggetti.file[50]!, 0)).toBe(0); // gli altri prezzi non cambiano
    // Se il negozio non è quello previsto non si tocca niente.
    const altro = narc(Array.from({ length: 32 }, () => new Uint8Array(14).fill(1)));
    expect(vendiEvoluzioni(altro, new Uint8Array(40).fill(7), oggetti, dove, [233])).toBeNull();
    expect(altro.file[22]).toEqual(new Uint8Array(14).fill(1));
  });

  it("nei Meandri mette oggetti da vendere solo dove se li aspetta", () => {
    const file = new Uint8Array(220);
    [72, 73, 74, 75, 87, 86, 86, 86, 95, 96, 97, 98].forEach((id, k) => scriviU16(file, 0xc4 + k * 2, id));
    const n = narc([file]);
    arricchisciMeandri(n);
    expect(u16(n.file[0]!, 0xc4 + 8)).toBe(92); // Pepita
    expect(n.file[0]!.length).toBe(220);
    expect(() => arricchisciMeandri(narc([new Uint8Array(220)]))).toThrow();
  });
});
