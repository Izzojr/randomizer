import { describe, expect, it } from "vitest";
import { scriviU16, u16, u32, uguali, type Byte } from "../src/core/binario.ts";
import { apriNarc, type Narc } from "../src/core/narc.ts";
import { apriRom, idDi, leggiFile } from "../src/core/nds.ts";
import { passo, postiSquadra } from "../src/dati/allenatori.ts";
import { inAcqua, mosso, posti, raro } from "../src/dati/incontri.ts";
import { luoghiDelleZone } from "../src/dati/luoghi.ts";
import { leggiMosse, MOSSA_CUORDILEONE, type DatiMosse } from "../src/dati/mosse.ts";
import { nuota, SOLO_ACQUA, BABY, impara, LEGGENDARI, leggiEvoluzioni, leggiSpecie, MN } from "../src/dati/specie.ts";
import { leggiNomi, leggiTesto, scriviRighe } from "../src/dati/testo.ts";
import {
  adattaDisegno, cambiaConsegna, cambiaNomeRivale, cambiaTipi, cambiaVersi, STARTER_ORIGINALI,
} from "../src/dati/starter.ts";
import { scegliStarter } from "../src/random/starter.ts";
import { apriBlz, apriLz11 } from "../src/core/compressione.ts";
import { PROFILI, type NomeArchivio } from "../src/giochi/profili.ts";
import { velocizzaEsperienza } from "../src/random/esperienza.ts";
import { senzaScambi } from "../src/random/evoluzioni.ts";
import { generaRom } from "../src/random/genera.ts";
import { analizzaFamiglie, pisoForza, tettoForza, tettoPotenza } from "../src/random/famiglie.ts";
import { scala } from "../src/random/livelli.ts";
import { mosseStudiate } from "../src/random/mosse-studiate.ts";
import { generaLotte, quantiDallaSette, quantiInPiu, tipoDiSquadra } from "../src/random/lotte.ts";
import { codiceDa, LIVELLI, MOTORE, opzioniDa, PREDEFINITE, type Opzioni } from "../src/random/opzioni.ts";
import { LIVELLO_SPECIALI, generaPercorsi, MASSIMO_ZONE, utileContro } from "../src/random/percorsi.ts";
import { testoBoss, testoRiepilogo } from "../src/random/riepilogo.ts";
import { nuovaSfida, sfidaDi } from "../src/random/sfide.ts";
import { fintoNarc } from "./finta-rom.ts";
import { allenatori, cifra, curve, evoluzioni, incontri, romDiGioco, statistiche } from "./dati-finti.ts";

const narc = (file: Byte[]) => apriNarc(fintoNarc(file));
const specie = leggiSpecie(narc(statistiche()), narc(evoluzioni()));
const opzioni = (altre: Partial<Opzioni> = {}): Opzioni => ({ ...PREDEFINITE, seme: "PROVA", ...altre });
const famiglie = analizzaFamiglie(specie);
const SEMI = Array.from({ length: 25 }, (_, i) => `S${i}`);
const quadre = () => {
  const a = allenatori();
  return { record: narc(a.map((x) => x.record)), squadre: narc(a.map((x) => x.squadra)) };
};

/** Tutti i posti occupati, prima e dopo. */
function confronta(dopo: Narc) {
  return incontri().flatMap((zona, z) => posti(zona)
    .filter((p) => u16(zona, p.pos) !== 0)
    .map((p) => ({
      z, p,
      prima: specie[u16(zona, p.pos)]!,
      dopo: specie[u16(dopo.file[z]!, p.pos)]!,
      livelli: [dopo.file[z]![p.pos + 2]!, dopo.file[z]![p.pos + 3]!],
    })));
}

function percorsi(altre: Partial<Opzioni>) {
  const n = narc(incontri());
  generaPercorsi(n, specie, opzioni(altre));
  return n;
}

describe("MN", () => {
  // Byte 0x34 delle statistiche (bit 96-103) e bit 95, letti dalla ROM reale di Nero 2 italiana.
  const conMacchine = (byte11: number, byte12: number) => {
    const macchine = new Uint8Array(16);
    macchine.set([byte11, byte12], 11);
    return { ...specie[1]!, macchine };
  };
  const imparate = (s: ReturnType<typeof conMacchine>) =>
    [MN.taglio, MN.surf, MN.forza].map((bit) => impara(s, bit));

  it("riconosce le MN dopo le 95 MT", () => {
    expect(imparate(conMacchine(0xa2, 0x04))).toEqual([true, false, true]); // Charmander
    expect(imparate(conMacchine(0x22, 0x1e))).toEqual([false, true, true]); // Squirtle
    expect(imparate(conMacchine(0x03, 0x01))).toEqual([false, false, false]); // Pidgey: solo Volo
  });
});

describe("codice da condividere", () => {
  it("si rilegge identico, anche con livelli negativi", () => {
    const o = opzioni({ percorsi: 5, lotte: 0, leggendari: "no", livelli: -10 });
    expect(opzioniDa(codiceDa(o))).toEqual(o);
    expect(opzioniDa(codiceDa({ ...o, aggiunte: "crescente" }))?.aggiunte).toBe("crescente");
    expect(opzioniDa("P3.L2.E1.G0.W10.X0.PROVA4")?.aggiunte).toBe("auto"); // codice vecchio
    expect(opzioniDa("qualcosa")).toBeNull();
    expect(opzioniDa(codiceDa(o).replace("L0", "L5"))).toBeNull();
  });
});

describe("Percorsi", () => {
  it("il livello 1 non cambia nulla", () => {
    expect(percorsi({ percorsi: 1 }).file).toEqual(incontri());
  });

  it("il livello 2 cambia solo gli incontri rari", () => {
    const esito = confronta(percorsi({ percorsi: 2 }));
    expect(esito.filter((x) => !raro(x.p)).every((x) => x.dopo === x.prima)).toBe(true);
    expect(esito.filter((x) => raro(x.p)).every((x) => x.dopo !== x.prima)).toBe(true);
  });

  it("il livello 3 mantiene il tema della zona", () => {
    for (const seme of SEMI) {
      for (const x of confronta(percorsi({ percorsi: 3, seme, versione: 1 })).filter((x) => !inAcqua(x.p))) {
        expect(x.dopo.tipi.some((t) => x.prima.tipi.includes(t))).toBe(true);
      }
    }
  });

  it("con un tema, in ogni zona solo chi c'entra: niente Budew nelle grotte", () => {
    // Zone pari: grotte (Terra e Roccia, con qualche Veleno). Zone dispari: boschi (Erba e Coleottero, con qualche Veleno).
    const [grotta, bosco] = [[4, 5, 3], [11, 6, 3]];
    const abitanti = [grotta, bosco].map((tipi) => specie.filter((s) => s.id > 0 && s.id < 600 && !SOLO_ACQUA.has(s.id) && !nuota(s) &&
      s.tipi.every((t) => tipi.includes(t))));
    expect(Math.min(...abitanti.map((a) => a.length))).toBeGreaterThan(8);
    const mondo = () => incontri().map((zona, z) => {
      const dati = zona.slice();
      const qui = abitanti[z % 2]!;
      posti(dati).forEach((p, k) => { if (z > 0 && !inAcqua(p)) scriviU16(dati, p.pos, qui[(z * 5 + k) % qui.length]!.id); });
      return dati;
    });
    const stonati = (percorsi: 2 | 3 | 4 | 6, versione: number) => {
      let [male, tutti] = [0, 0];
      for (const seme of SEMI.slice(0, 8)) {
        const n = narc(mondo());
        generaPercorsi(n, specie, opzioni({ percorsi, seme, versione }));
        n.file.forEach((dati, z) => posti(dati).filter((p) => z > 0 && !inAcqua(p)).forEach((p) => {
          const { tipi } = specie[u16(dati, p.pos)]!;
          tutti++;
          male += tipi.some((t) => ![grotta, bosco][z % 2]!.includes(t)) ? 1 : 0;
        }));
      }
      return male / tutti;
    };
    for (const livello of [2, 3] as const) expect(stonati(livello, 3), `livello ${livello}`).toBeLessThan(0.05);
    expect(stonati(3, 1)).toBeGreaterThan(0.2);
    // Con i pochi "Ragionati" dei dati finti la scelta è più stretta.
    expect(stonati(6, 3)).toBeLessThan(stonati(6, 1) / 2);
    // "Avventura" promette ogni tipo in ogni zona.
    expect(stonati(4, 3)).toBeGreaterThan(0.5);
  });

  it("niente pesci fuori dall'acqua e in acqua solo chi nuota", () => {
    for (const seme of SEMI) {
      for (const livello of [3, 4, 5] as const) {
        for (const x of confronta(percorsi({ percorsi: livello, seme }))) {
          if (inAcqua(x.p)) expect(nuota(x.dopo)).toBe(true);
          else expect(SOLO_ACQUA.has(x.dopo.id)).toBe(false);
        }
      }
    }
  });

  it("le specie speciali sono solo sorprese, mai all'inizio", () => {
    let viste = 0;
    for (const seme of SEMI) {
      for (const x of confronta(percorsi({ percorsi: 4, seme }))) {
        if (!famiglie.speciali.has(x.dopo.id)) continue;
        viste++;
        expect(raro(x.p) || mosso(x.p)).toBe(true);
        expect(x.livelli[0]).toBeGreaterThanOrEqual(LIVELLO_SPECIALI);
      }
    }
    expect(viste).toBeGreaterThan(0);
  });

  it("mai troppo forti né evoluti per il livello, a nessuna difficoltà", () => {
    for (const seme of SEMI) {
      for (const livello of LIVELLI.slice(2)) {
        for (const x of confronta(percorsi({ percorsi: livello, seme, leggendari: "si" }))) {
          expect(x.dopo.forza).toBeLessThanOrEqual(tettoForza(x.livelli[0]!));
          expect(famiglie.livelloMinimo[x.dopo.id]).toBeLessThanOrEqual(x.livelli[0]!);
        }
      }
    }
  });

  it("poche ripetizioni e una sola specie per famiglia in ogni zona", () => {
    for (const livello of [3, 4, 5] as const) {
      const zonePerSpecie = new Map<number, Set<number>>();
      const esito = confronta(percorsi({ percorsi: livello }));
      // I dati finti hanno poche specie d'acqua: le ripetizioni si misurano sulla terraferma.
      for (const x of esito.filter((x) => !inAcqua(x.p))) {
        zonePerSpecie.set(x.dopo.id, (zonePerSpecie.get(x.dopo.id) ?? new Set()).add(x.z));
      }
      expect(Math.max(...[...zonePerSpecie.values()].map((z) => z.size))).toBeLessThanOrEqual(MASSIMO_ZONE);
      for (const z of new Set(esito.map((x) => x.z))) {
        const nuove = new Set(esito.filter((x) => x.z === z).map((x) => x.dopo.id));
        expect(new Set([...nuove].map((id) => famiglie.famiglia[id])).size).toBe(nuove.size);
      }
    }
  });

  it("con un tema, tra gli incontri comuni le specie ambite quasi non ci sono", () => {
    const quante = (livello: 3, versione: number) => {
      const comuni = SEMI.flatMap((seme) => confronta(percorsi({ percorsi: livello, seme, versione })).filter((x) => !inAcqua(x.p) && !raro(x.p)));
      return comuni.filter((x) => famiglie.gemme.has(x.dopo.id)).length / comuni.length;
    };
    expect(quante(3, 3)).toBeLessThan(0.06);
    expect(quante(3, 3)).toBeLessThan(quante(3, 1));
  });

  it("le specie ambite compaiono presto, come incontri rari", () => {
    expect(famiglie.gemme.has(10)).toBe(true);
    expect(famiglie.gemme.has(12)).toBe(false);
    const trovate = SEMI.flatMap((seme) => confronta(percorsi({ percorsi: 4, seme })))
      .filter((x) => famiglie.gemme.has(x.dopo.id) && raro(x.p));
    expect(trovate.length).toBeGreaterThan(0);
  });

  it("leggendari solo dove richiesti", () => {
    for (const seme of SEMI) {
      for (const livello of LIVELLI.slice(0, 4)) {
        const nuovi = confronta(percorsi({ percorsi: livello, seme })).filter((x) => x.dopo !== x.prima);
        expect(nuovi.some((x) => LEGGENDARI.has(x.dopo.id))).toBe(false);
      }
      const vietati = confronta(percorsi({ percorsi: 5, leggendari: "no", seme }));
      expect(vietati.filter((x) => x.dopo !== x.prima).some((x) => LEGGENDARI.has(x.dopo.id))).toBe(false);
    }
    expect(confronta(percorsi({ percorsi: 5 })).some((x) => LEGGENDARI.has(x.dopo.id))).toBe(true);
  });

  it("ci si allontana dall'originale salendo di livello", () => {
    const misura = LIVELLI.map((livello) => {
      const esito = confronta(percorsi({ percorsi: livello }));
      return {
        scarto: esito.reduce((s, x) => s + Math.abs(x.dopo.forza - x.prima.forza), 0) / esito.length,
        diversi: esito.filter((x) => x.dopo !== x.prima).length,
      };
    });
    expect(misura[0]).toEqual({ scarto: 0, diversi: 0 });
    expect(misura[1]!.diversi).toBeLessThan(misura[2]!.diversi);
    expect(misura[4]!.scarto).toBeGreaterThan(misura[3]!.scarto);
  });

  it("stesso seme stesso risultato; livelli modificati solo su richiesta", () => {
    expect(percorsi({}).file).toEqual(percorsi({}).file);
    expect(percorsi({}).file).not.toEqual(percorsi({ seme: "ALTRO" }).file);
    for (const x of confronta(percorsi({ livelli: 20 }))) {
      expect(x.livelli).toEqual([scala(2 + x.z, 20), scala(3 + x.z, 20)]);
    }
  });
});

describe("aiuto prima delle palestre", () => {
  it("nel tratto prima di ogni palestra c'è chi può affrontarla, senza più ripetizioni", () => {
    const tipi = [0, 9, 10]; // Normale, Fuoco, Acqua
    const viaggio = tipi.map((tipo, i) => ({ tipo, zone: Array.from({ length: 6 }, (_, k) => 1 + i * 6 + k) }));
    for (const seme of SEMI) {
      const n = narc(incontri());
      const zone = generaPercorsi(n, specie, opzioni({ percorsi: 4, seme }), viaggio);
      expect(zone.map((z) => z.zona)).toEqual([...zone.map((z) => z.zona)].sort((a, b) => a - b));
      viaggio.forEach(({ tipo, zone: tratto }) => {
        const utili = tratto.flatMap((z) => posti(n.file[z]!).filter((p) => !inAcqua(p)).map((p) => u16(n.file[z]!, p.pos)))
          .filter((id) => utileContro(specie[id]!, tipo));
        expect(new Set(utili.map((id) => famiglie.famiglia[id])).size).toBeGreaterThanOrEqual(2);
      });
    }
  });

  it("chi si è appena visto non torna subito, e in una zona i tipi si alternano", () => {
    const zone = narc(incontri()).file.map((_, z) => z).filter((z) => z > 0);
    const viaggio = Array.from({ length: 8 }, (_, i) => ({ tipo: null, zone: zone.filter((_, k) => Math.floor(k * 8 / zone.length) === i) }));
    const misura = (versione: number) => {
      let [tornate, famiglieViste, ammassate, zoneViste] = [0, 0, 0, 0];
      for (const seme of SEMI) {
        const n = narc(incontri());
        generaPercorsi(n, specie, opzioni({ percorsi: 4, seme, versione }), viaggio);
        const aTerra = zone.map((z) => [...new Set(posti(n.file[z]!).filter((p) => !inAcqua(p)).map((p) => u16(n.file[z]!, p.pos)))]);
        aTerra.forEach((qui, i) => {
          const prima = new Set(aTerra.slice(Math.max(0, i - 3), i).flat().map((id) => famiglie.famiglia[id]));
          tornate += qui.filter((id) => prima.has(famiglie.famiglia[id])).length;
          famiglieViste += qui.length;
          const tipi = qui.flatMap((id) => [...new Set(specie[id]!.tipi)]);
          ammassate += Math.max(...tipi.map((t) => tipi.filter((x) => x === t).length)) / qui.length;
          zoneViste++;
        });
      }
      return { tornate: tornate / famiglieViste, ammassate: ammassate / zoneViste };
    };
    const [prima, adesso] = [misura(1), misura(3)];
    expect(adesso.tornate).toBeLessThan(0.05);
    expect(adesso.tornate).toBeLessThanOrEqual(prima.tornate);
    expect(adesso.ammassate).toBeLessThan(prima.ammassate);
  });
});

describe("varietà", () => {
  it("dalla versione 6 le prime zone cambiano di più, e chi è in panchina torna dopo la prima palestra", () => {
    const viaggio = [[1, 2, 3], [4, 5, 6, 7], [8, 9, 10, 11]].map((zone) => ({ tipo: 9, zone }));
    const partite = 40;
    const misura = (versione: number) => {
      const conta = new Map<number, number>();
      let nuove = 0;
      for (let k = 0; k < partite; k++) {
        const n = narc(incontri());
        generaPercorsi(n, specie, opzioni({ percorsi: 3, seme: `V${k}`, versione }), viaggio);
        const [prime, dopo] = [[1, 2, 3], [4, 5, 6, 7]].map((zone) => new Set(zone.flatMap((z) =>
          posti(n.file[z]!).filter((p) => !inAcqua(p)).map((p) => famiglie.famiglia[u16(n.file[z]!, p.pos)]!)))) as [Set<number>, Set<number>];
        for (const f of prime) conta.set(f, (conta.get(f) ?? 0) + 1);
        nuove += [...dopo].filter((f) => !prime.has(f)).length / dopo.size;
      }
      return { massimo: Math.max(...conta.values()) / partite, nuove: nuove / partite };
    };
    const [prima, adesso] = [misura(5), misura(6)];
    expect(adesso.massimo).toBeLessThan(prima.massimo);
    expect(adesso.massimo).toBeLessThanOrEqual(0.7);
    expect(adesso.nuove).toBeGreaterThan(0.8);
  });

  it("due semi diversi danno partite quasi del tutto diverse", () => {
    const uguali = (a: number[], b: number[]) => a.filter((v, i) => v === b[i]).length / a.length;
    const incontriDi = (seme: string, versione?: number) => confronta(percorsi({ seme, ...(versione ? { versione } : {}) }))
      .filter((x) => !inAcqua(x.p)).map((x) => x.dopo.id);
    const squadreDi = (seme: string) => {
      const q = quadre();
      generaLotte(q.record, q.squadre, specie, opzioni({ seme }));
      return q.squadre.file.flatMap((s, i) => postiSquadra(q.record.file[i]!, s).map((pos) => u16(s, pos + 4)));
    };
    for (const [a, b] of [["A1", "B2"], ["C3", "D4"], ["E5", "F6"]] as const) {
      expect(uguali(incontriDi(a, 1), incontriDi(b, 1))).toBeLessThan(0.2);
      // Dalla versione 3 chi non c'entra con la zona resta fuori: con le poche specie dei dati finti la scelta si stringe.
      expect(uguali(incontriDi(a), incontriDi(b))).toBeLessThan(0.25);
      expect(uguali(squadreDi(a), squadreDi(b))).toBeLessThan(0.2);
    }
  });
});

describe("Lotte", () => {
  const genera = (altre: Partial<Opzioni>) => {
    const q = quadre();
    const riepilogo = generaLotte(q.record, q.squadre, specie, opzioni(altre));
    const mostri = q.squadre.file.flatMap((s, i) => postiSquadra(q.record.file[i]!, s)
      .map((pos) => ({ allenatore: i, livello: s[pos + 2]!, id: u16(s, pos + 4) })));
    return { ...q, riepilogo, mostri };
  };

  it("con squadre e livelli originali non cambia nulla", () => {
    const g = genera({ lotte: 0 });
    expect(g.squadre.file).toEqual(quadre().squadre.file);
    expect(g.record.file).toEqual(quadre().record.file);
  });

  it("le lotte da non toccare cambiano solo nei livelli", () => {
    for (const lotte of [2, 4] as const) {
      const q = quadre();
      const limiti = { primeLotte: [], insieme: [], boss: [], fissi: [5] };
      generaLotte(q.record, q.squadre, specie, opzioni({ lotte, livelli: 10 }), { limiti });
      const prima = allenatori()[5]!;
      expect(q.record.file[5]).toEqual(prima.record);
      const attesa = prima.squadra.slice();
      for (const pos of postiSquadra(prima.record, prima.squadra)) attesa[pos + 2] = scala(attesa[pos + 2]!, 10);
      expect(q.squadre.file[5]).toEqual(attesa);
    }
  });

  it("i livelli salgono come quelli dei selvatici", () => {
    const prima = genera({ lotte: 0 }).mostri;
    for (const lotte of [0, 1] as const) {
      genera({ lotte, livelli: 20 }).mostri.forEach((x, i) => {
        expect(x.livello).toBe(scala(prima[i]!.livello, 20));
      });
    }
  });

  it("la Facile ha avversari più deboli della Normale, la Difficile li allena di più", () => {
    const media = (lotte: Opzioni["lotte"], quanto: (g: ReturnType<typeof genera>) => number[]) => {
      const m = SEMI.slice(0, 8).flatMap((seme) => quanto(genera({ lotte, seme })));
      return m.reduce((s, x) => s + x, 0) / m.length;
    };
    const forza = (g: ReturnType<typeof genera>) => g.mostri.map((x) => specie[x.id]!.forza);
    expect(media(1, forza)).toBeLessThan(media(2, forza));
    const valori = (g: ReturnType<typeof genera>) => g.squadre.file.flatMap((s, i) =>
      postiSquadra(g.record.file[i]!, s).map((pos) => s[pos]!));
    expect(media(2, valori)).toBeLessThan(media(3, valori));
  });

  it("rispettano livello, strumenti e tipo degli specialisti", () => {
    const originali = genera({ lotte: 0 }).mostri;
    const g = genera({ lotte: 2 });
    g.record.file.forEach((scheda, i) => {
      if (i === 0) return;
      const s = g.squadre.file[i]!;
      expect(s.length).toBe(scheda[3]! * passo(scheda[0]!));
      if (i % 4 & 2) {
        // Gli strumenti originali restano; i Pokémon in più non ne hanno.
        const strumenti = postiSquadra(scheda, s).map((pos) => u16(s, pos + 8));
        const prima = originali.filter((x) => x.allenatore === i).length;
        expect(strumenti.filter((x) => x === 234).length).toBe(prima);
        expect(strumenti.filter((x) => x === 0).length).toBe(strumenti.length - prima);
      }
      const tipo = tipoDiSquadra(originali.filter((x) => x.allenatore === i).map((x) => specie[x.id]!));
      if (tipo !== null) {
        for (const x of g.mostri.filter((x) => x.allenatore === i)) {
          expect(specie[x.id]!.tipi).toContain(tipo);
        }
      }
    });
    for (const x of g.mostri) {
      expect(LEGGENDARI.has(x.id)).toBe(false);
      expect(famiglie.livelloMinimo[x.id]).toBeLessThanOrEqual(x.livello);
      expect(specie[x.id]!.forza).toBeLessThanOrEqual(tettoForza(x.livello));
    }
  });
});

describe("Pokémon in più", () => {
  const limiti = { primeLotte: [7], insieme: [8], boss: [9], fissi: [] };
  const quanti = (id: number, livelli: number[], lotte: number, aggiunte: Opzioni["aggiunte"] = "auto") =>
    quantiInPiu(id, livelli, { lotte: lotte as Opzioni["lotte"], aggiunte }, limiti);

  it("si scelgono separatamente dalle lotte", () => {
    expect([1, 2, 3].map((l) => quanti(1, [30, 32], l, "nessuno"))).toEqual([0, 0, 0]);
    expect([0, 1, 2, 3].map((l) => quanti(1, [30, 32], l, "due"))).toEqual([0, 2, 2, 2]);
    expect(quanti(1, [6, 6], 3, "uno")).toBe(0);
    // Crescente: fino a sei Pokémon, senza mai togliere.
    expect([4, 9, 15, 30, 40, 60].map((l) => quanti(1, [l], 1, "crescente"))).toEqual([1, 1, 2, 3, 4, 5]);
    expect(quanti(1, [12, 12, 12, 12], 1, "crescente")).toBe(0);
    expect(quanti(7, [5], 3, "crescente")).toBe(0);
    expect(quanti(8, [60, 60], 3, "crescente")).toBe(1);
  });

  it("dalla versione 7 partono dalla squadra che dà già la difficoltà, senza mai toglierne", () => {
    const totale = (id: number, livelli: number[], aggiunte: Opzioni["aggiunte"], base: number, seme = "A") =>
      livelli.length + quantiDallaSette(id, livelli, { lotte: 4, aggiunte, seme }, limiti, base);
    // Un boss della seconda palestra: due nel gioco originale, cinque in Hardcore. Più avanti si sale fino a sei.
    expect((["auto", "nessuno", "uno", "due", "crescente", "piene"] as const).map((x) => totale(9, [16, 18], x, 5))).toEqual([5, 2, 5, 5, 5, 5]);
    expect((["auto", "nessuno", "uno", "due", "crescente", "piene"] as const).map((x) => totale(9, [28, 30], x, 4))).toEqual([4, 2, 5, 6, 4, 6]);
    // Un allenatore normale, man mano che il viaggio avanza.
    expect([4, 8, 12, 17, 30].map((l) => totale(1, [l], "piene", 2))).toEqual([2, 3, 4, 5, 6]);
    expect([4, 8, 12, 17, 30].map((l) => totale(1, [l], "due", 2))).toEqual([2, 3, 4, 4, 4]);
    // I boss hanno cinque Pokémon dalla prima palestra; chi lotta in gruppo ne porta al massimo tre; le prime lotte non cambiano.
    expect([totale(9, [11, 13], "piene", 4), totale(8, [40], "piene", 3), totale(7, [5], "piene", 1)]).toEqual([5, 3, 1]);

    const sorprese = Array.from({ length: 400 }, (_, i) => totale(100 + i, [40, 40], "sorpresa", 3));
    const parte = (n: number) => sorprese.filter((x) => x === n).length / sorprese.length;
    expect(Math.min(...sorprese)).toBe(3);
    expect(parte(3)).toBeGreaterThan(0.4);
    for (const n of [4, 5, 6]) expect(parte(n)).toBeGreaterThan(0.07);
    // Stesso codice, stesse sorprese; un altro seme ne dà altre.
    expect(totale(100, [40, 40], "sorpresa", 3)).toBe(sorprese[0]);
    expect(sorprese).not.toEqual(Array.from({ length: 400 }, (_, i) => totale(100 + i, [40, 40], "sorpresa", 3, "B")));
  });

  it("le scelte nuove esistono solo dalla versione 7", () => {
    for (const aggiunte of ["sorpresa", "piene"] as const) {
      const codice = codiceDa({ ...PREDEFINITE, aggiunte, seme: "PROVA" });
      expect(opzioniDa(codice)?.aggiunte).toBe(aggiunte);
      expect(opzioniDa(codice.replace(`.V${MOTORE}.`, ".V6."))).toBeNull();
    }
  });

  it("un aumento dei livelli si sente anche all'inizio", () => {
    expect([1, 2, 4, 5, 50, 100].map((l) => scala(l, 10))).toEqual([2, 3, 5, 6, 55, 100]);
    expect([1, 4, 50].map((l) => scala(l, 0))).toEqual([1, 4, 50]);
    expect([1, 4, 50].map((l) => scala(l, -10))).toEqual([1, 4, 45]);
  });

  it("con la scelta automatica dipendono dalle lotte", () => {
    // Normale: nessuno resta con un solo Pokémon e i boss ne hanno uno in più.
    expect([1, 2].map((l) => quanti(1, [30], l))).toEqual([0, 1]);
    expect([1, 2].map((l) => quanti(1, [30, 32], l))).toEqual([0, 0]);
    expect([1, 2].map((l) => quanti(9, [30, 32], l))).toEqual([0, 1]);
    expect(quanti(9, [50, 50, 50, 50, 50, 50], 2)).toBe(0);
  });

  it("rispettano prime lotte, lotte insieme e segnaposto", () => {
    expect(quanti(7, [5], 2, "due")).toBe(0);
    expect(quanti(8, [30, 30], 2, "due")).toBe(1);
    expect(quanti(8, [30, 30, 30, 30], 2, "due")).toBe(0);
    expect(quanti(1, [1], 2, "due")).toBe(0);
  });

  it("le squadre restano leggibili e il più forte resta ultimo", () => {
    for (const seme of SEMI) {
      const a = allenatori();
      const record = narc(a.map((x) => x.record));
      const squadre = narc(a.map((x) => x.squadra));
      const r = generaLotte(record, squadre, specie, opzioni({ lotte: 3, seme }));
      let differenza = 0;
      a.forEach((x, i) => {
        if (i === 0) return;
        const dopo = postiSquadra(record.file[i]!, squadre.file[i]!);
        const livelli = dopo.map((pos) => squadre.file[i]![pos + 2]!);
        differenza += dopo.length - x.record[3]!;
        expect(dopo.length).toBeLessThanOrEqual(6);
        expect(livelli.at(-1)).toBe(Math.max(...livelli));
      });
      expect(r.aggiunti).toBe(differenza);
      expect(differenza).toBeGreaterThan(0);
    }
  });
});

describe("rivale e prime lotte", () => {
  /** Squadre senza mosse né strumenti: elenco di [specie, livello]. */
  const fai = (classe: number, pokemon: [number, number][]) => {
    const record = new Uint8Array(20);
    record[1] = classe;
    record[3] = pokemon.length;
    const squadra = new Uint8Array(8 * pokemon.length);
    pokemon.forEach(([id, livello], i) => {
      squadra[i * 8 + 2] = livello;
      scriviU16(squadra, i * 8 + 4, id);
    });
    return { record, squadra };
  };
  // Le lotte sono fuori ordine apposta: conta il livello, non il numero.
  const lotte = [
    fai(145, [[500, 60], [521, 58]]), fai(145, [[498, 5]]), fai(145, [[499, 20], [519, 18]]),
    fai(145, [[495, 5]]), fai(2, [[10, 5]]),
  ];
  const vere = evoluzioni();
  const evolve = (da: number, livello: number, a: number) => {
    scriviU16(vere[da]!, 0, 4);
    scriviU16(vere[da]!, 2, livello);
    scriviU16(vere[da]!, 4, a);
  };
  evolve(498, 17, 499); evolve(499, 36, 500); evolve(519, 21, 520); evolve(520, 32, 521);
  const conLinee = leggiSpecie(narc(statistiche()), narc(vere));
  const parenti = analizzaFamiglie(conLinee);
  const conPotenza = (potenza: DatiMosse["potenza"]): DatiMosse => ({
    mossa: () => ({ tipo: 0, categoria: 1, potenza: 50, precisione: 100, priorita: 0, colpi: 1 }), note: () => [33], potenza, mt: [], cuordileone: null,
  });
  const genera = (seme: string, potenza?: DatiMosse["potenza"], altre: Partial<Opzioni> = {}, starter = [40, 10, 20]) => {
    const record = narc([new Uint8Array(16), ...lotte.map((l) => l.record)]);
    const squadre = narc([new Uint8Array(8), ...lotte.map((l) => l.squadra)]);
    const r = generaLotte(record, squadre, conLinee, opzioni({ lotte: 2, seme, ...altre }), {
      starter, ...(potenza ? { mosse: conPotenza(potenza) } : {}),
    });
    const di = (id: number) => r.squadre.find((s) => s.allenatore === id)!.pokemon.map((p) => p.specie);
    return { r, di, record, squadre };
  };

  it("il rivale tiene gli stessi Pokémon e li fa evolvere", () => {
    for (const seme of SEMI) {
      const { r, di } = genera(seme, undefined, { aggiunte: "uno" });
      const famiglia = (id: number) => parenti.famiglia[id];
      // Nella prima lotta il compagno in più precede lo starter.
      expect(famiglia(di(3)[0]!)).toBe(famiglia(di(2).at(-1)!));
      // C'è un compagno in più, e anche lui resta.
      expect(di(1).map(famiglia)).toEqual(di(3).map(famiglia));
      expect(new Set(di(1).map(famiglia)).size).toBe(3);
      expect(r.squadre.map((s) => s.allenatore)).toEqual([1, 2, 3, 4, 5]);
    }
  });

  it("il rivale usa uno dei tre starter proposti, anche con le squadre originali", () => {
    for (const seme of SEMI) {
      const { di } = genera(seme);
      expect(di(2).at(-1)).toBe(10); // al posto di Tepig
      expect(di(4).at(-1)).toBe(40); // al posto di Snivy
      expect(di(1)[0]).toBe(12); // la stessa linea, evoluta
    }
    const o = genera("PROVA", undefined, { lotte: 0 });
    expect([o.di(2), o.di(3)]).toEqual([[10], [11, 519]]);
    expect(o.r.squadre.map((s) => s.allenatore)).toEqual([1, 2, 3, 4]);
    const uguale = genera("PROVA", undefined, { lotte: 0 }, [495, 498, 501]);
    expect(uguale.r.squadre).toEqual([]);
  });

  it("il rivale non si tiene chi non può crescere", () => {
    // Lo starter originale arriva alla forza della specie 500: il sostituto deve arrivarci vicino.
    const voluta = conLinee[500]!.forza;
    for (const seme of SEMI) {
      // Il primo è lo starter; il secondo è il compagno in più, scelto dal programma.
      const finale = conLinee[genera(seme).di(1)[1]!]!;
      expect(Math.abs(finale.forza - voluta)).toBeLessThanOrEqual(voluta * 0.15);
    }
  });

  it("all'inizio niente mosse troppo forti, poi nessun limite", () => {
    const potenza = (id: number) => (id % 2 ? 90 : 50);
    for (const seme of SEMI) {
      const { di } = genera(seme, potenza);
      expect(di(5).map(potenza)).toEqual(di(5).map(() => 50));
      expect(potenza(di(2)[0]!)).toBe(50);
    }
    // Chi impara una mossa forte poco dopo non va bene per il rivale, che se lo tiene.
    const cresce = (id: number, livello: number) => (id % 2 && livello >= 8 ? 90 : 50);
    for (const seme of SEMI) {
      const { di } = genera(seme, cresce);
      expect(di(2)[0]! % 2).toBe(0);
    }
    expect([5, 9, 15].map(tettoPotenza)).toEqual([50, 65, 65]);
    expect(tettoPotenza(16)).toBe(Infinity);
  });

  it("conta solo le ultime quattro mosse conosciute a quel livello", () => {
    const apprese = new Uint8Array(28);
    [[1, 1], [2, 1], [3, 4], [4, 5], [5, 7], [49, 9], [0xffff, 0xffff]].forEach(([m, l], i) => {
      scriviU16(apprese, i * 4, m!);
      scriviU16(apprese, i * 4 + 2, l!);
    });
    const mosse = [0, 90, 20, 30, 40, 50].map((p) => new Uint8Array([0, 0, 0, p]));
    const { potenza } = leggiMosse(narc([new Uint8Array(4), apprese]), narc(mosse));
    expect([1, 5, 7, 9].map((l) => potenza(1, l))).toEqual([90, 90, 50, 100]);
  });
});

describe("avversari temibili", () => {
  it("mai Pokémon baby o senza attacchi, tranne con le lotte rilassate", () => {
    const potenza = (id: number) => (id % 3 === 0 ? 10 : 50);
    const mosse = { ...leggiMosse(narc([]), narc([])), potenza };
    for (const seme of SEMI) {
      const a = allenatori();
      const record = narc(a.map((x) => x.record));
      const squadre = narc(a.map((x) => x.squadra));
      const r = generaLotte(record, squadre, specie, opzioni({ lotte: 2, seme }), { mosse });
      for (const s of r.squadre.filter((s) => s.pokemon.every((p) => p.livello < 30))) {
        for (const p of s.pokemon) {
          expect(BABY.has(p.specie)).toBe(false);
          expect(potenza(p.specie)).toBe(50);
          expect(specie[p.specie]!.forza).toBeGreaterThanOrEqual(pisoForza(p.livello));
        }
      }
    }
  });

  it("con la Facile sono deboli, ma nessuno resta senza attacchi", () => {
    const potenza = (id: number) => (id % 3 === 0 ? 0 : 40);
    const mosse = { ...leggiMosse(narc([]), narc([])), potenza };
    for (const seme of SEMI) {
      const a = allenatori();
      const r = generaLotte(narc(a.map((x) => x.record)), narc(a.map((x) => x.squadra)), specie, opzioni({ lotte: 1, seme }), { mosse });
      for (const p of r.squadre.flatMap((s) => s.pokemon)) {
        expect(potenza(p.specie)).toBe(40);
        if (p.livello >= 20) expect(BABY.has(p.specie)).toBe(false);
      }
    }
  });

  // Mosse: 1 Normale 40, 2 Normale 60, 3 Fuoco 60, 4 Fuoco 120, 14 supporto.
  const elenco = Array.from({ length: 15 }, () => new Uint8Array(5));
  [[1, 0, 1, 40], [2, 0, 1, 60], [3, 9, 2, 60], [4, 9, 2, 120]].forEach(([m, tipo, categoria, p]) =>
    elenco[m!]!.set([tipo!, 0, categoria!, p!, 100]));
  const apprese = new Uint8Array(24);
  [[1, 1], [2, 5], [3, 8], [4, 9], [14, 10], [0xffff, 0xffff]].forEach(([m, l], i) => {
    scriviU16(apprese, i * 4, m!);
    scriviU16(apprese, i * 4 + 2, l!);
  });
  const mosse = leggiMosse(narc([new Uint8Array(4), apprese]), narc(elenco));
  const lottatore = { ...specie[1]!, tipi: [0], attacco: 80, attaccoSpeciale: 60, macchine: new Uint8Array(16) };

  it("i boss hanno attacchi di tipi diversi e una mossa di supporto", () => {
    expect(mosseStudiate(lottatore, 12, mosse)).toEqual([2, 3, 14, 1]); // la 4 è troppo forte
    expect(mosseStudiate(lottatore, 30, mosse)).toEqual([2, 4, 14, 1]);
    const macchine = new Uint8Array(16);
    macchine[82 >> 3] = 1 << (82 & 7);
    expect(mosseStudiate({ ...lottatore, macchine }, 9, mosse)).toContain(MOSSA_CUORDILEONE);
  });

  it("niente mosse riempitive: un posto vuoto è meglio di Ruggito", () => {
    // Conosce due attacchi; la 13 qui non fa danno e non è tra quelle utili.
    const conRiempitivo = { ...mosse, note: () => [13, 1, 2] };
    expect(mosseStudiate(lottatore, 8, conRiempitivo)).toEqual([2, 1]);
    // Con un solo attacco la mossa di supporto resta ai boss.
    const unAttacco = { ...mosse, note: () => [1, 14] };
    expect(mosseStudiate(lottatore, 12, unAttacco)).toEqual([1]);
    expect(mosseStudiate(lottatore, 12, unAttacco, true)).toEqual([1, 14]);
    // Senza attacchi non resta mai a mani vuote.
    expect(mosseStudiate(lottatore, 12, { ...mosse, note: () => [13] })).toEqual([13]);
  });

  it("le mosse dei boss finiscono nella squadra", () => {
    const a = allenatori();
    const record = narc(a.map((x) => x.record));
    const squadre = narc(a.map((x) => x.squadra));
    const limiti = { primeLotte: [], insieme: [], boss: [4, 6], fissi: [] };
    const tutti = { ...mosse, note: () => [1, 2, 3], potenza: () => 50 };
    generaLotte(record, squadre, specie, opzioni({ lotte: 2 }), { mosse: tutti, limiti });
    for (const id of [4, 6]) {
      const scheda = record.file[id]!;
      expect(scheda[0]! & 1).toBe(1);
      const lungo = scheda[0]! & 2 ? 18 : 16;
      expect(squadre.file[id]!.length).toBe(scheda[3]! * lungo);
      for (const pos of postiSquadra(scheda, squadre.file[id]!)) {
        const m = [0, 2, 4, 6].map((k) => u16(squadre.file[id]!, pos + lungo - 8 + k));
        expect(m).toEqual(expect.arrayContaining([1, 2, 3]));
      }
    }
  });

  it("dalle Lotte 2 tutti giocano meglio, tranne nelle primissime lotte", () => {
    const originali = allenatori();
    for (const lotte of [1, 2, 3] as const) {
      const a = allenatori();
      a.forEach((x) => { if (x.record.length >= 20) x.record[12] = 0x81; });
      const record = narc(a.map((x) => x.record));
      const squadre = narc(a.map((x) => x.squadra));
      const limiti = { primeLotte: [5], insieme: [], boss: [], fissi: [] };
      generaLotte(record, squadre, specie, opzioni({ lotte }), { limiti });
      record.file.forEach((scheda, i) => {
        const s = squadre.file[i]!;
        const pos = postiSquadra(scheda, s);
        if (i === 0 || pos.length === 0) return;
        const prima = originali[i]!;
        const massimo = Math.max(...postiSquadra(prima.record, prima.squadra).map((p) => prima.squadra[p + 2]!));
        const bravo = i !== 5 && (lotte === 2 ? massimo >= 6 : lotte > 2 && massimo > 1);
        expect(scheda[12]).toBe(bravo ? 0x87 : 0x81); // la lotta in coppia resta tale
        expect(scheda[0]! & 1).toBe(bravo ? 1 : 0);
        if (!bravo) return;
        for (const p of pos) expect(s[p]).toBeGreaterThanOrEqual(Math.min(60, s[p + 2]! * 6));
        if (s[pos.at(-1)! + 2]! >= 10) expect(u16(s, pos.at(-1)! + 8)).toBeGreaterThan(0);
      });
    }
  });
});

describe("evoluzioni senza scambi", () => {
  it("toglie ogni scambio e lascia stare il resto", () => {
    const n = narc(evoluzioni());
    senzaScambi(n);
    const di = (id: number) => leggiEvoluzioni(n.file[id]!);
    for (let id = 0; id < 650; id++) {
      expect(di(id).some((e) => e.metodo >= 5 && e.metodo <= 7)).toBe(false);
    }
    expect(di(64)).toEqual([{ metodo: 4, parametro: 37, specie: 65 }]);
    expect(di(95)).toEqual([
      { metodo: 19, parametro: 233, specie: 208 }, { metodo: 20, parametro: 233, specie: 208 },
    ]);
    expect(di(79)).toEqual([
      { metodo: 4, parametro: 37, specie: 80 }, { metodo: 8, parametro: 84, specie: 199 },
    ]);
    expect(di(366).map((e) => [e.metodo, e.parametro, e.specie]).sort()).toEqual(
      [[19, 226, 367], [19, 227, 368], [20, 226, 367], [20, 227, 368]],
    );
    expect(di(588)).toEqual([{ metodo: 22, parametro: 616, specie: 589 }]);
    expect(di(616)).toEqual([{ metodo: 22, parametro: 588, specie: 617 }]);
    for (const id of [10, 11, 200]) expect(n.file[id]).toEqual(evoluzioni()[id]);
  });
});

describe("esperienza e testi", () => {
  it("riduce le curve mantenendole crescenti", () => {
    const n = narc(curve());
    velocizzaEsperienza(n, "velocissima");
    expect(u32(n.file[0]!, 400)).toBe(500_000);
    for (let l = 1; l <= 100; l++) {
      expect(u32(n.file[0]!, l * 4)).toBeGreaterThanOrEqual(u32(n.file[0]!, l * 4 - 4));
    }
  });

  it("trova il luogo di ogni zona di incontri", () => {
    const mappe = new Uint8Array(48 * 3);
    [[128, 5], [0x1fff, 6], [128 | 0x2000, 7]].forEach(([zona, luogo], i) => {
      scriviU16(mappe, i * 48 + 20, zona!);
      scriviU16(mappe, i * 48 + 26, luogo! | 0x400);
    });
    expect([...luoghiDelleZone(mappe, 13)]).toEqual([[128, [5, 7]]]);
  });

  it("legge le righe compresse, come i nomi degli allenatori", () => {
    // "Komor": caratteri da 9 bit dal bit più basso, chiusi da 0x1ff.
    const codici = [0xf100];
    let resto = 0;
    let bit = 0;
    for (const c of [...[..."Komor"].map((x) => x.charCodeAt(0)), 0x1ff]) {
      resto |= c << bit;
      for (bit += 9; bit >= 16; bit -= 16, resto >>>= 16) codici.push(resto & 0xffff);
    }
    codici.push(resto | (0xffff << bit) & 0xffff, 0xffff);
    const file = new Uint8Array(28 + codici.length * 2);
    scriviU16(file, 2, 1);
    file[12] = 16;
    file[20] = 12;
    scriviU16(file, 24, codici.length);
    let chiave = 0x7c89;
    codici.forEach((c, i) => {
      scriviU16(file, 28 + i * 2, c ^ chiave);
      chiave = ((chiave << 3) | (chiave >>> 13)) & 0xffff;
    });
    expect(leggiTesto(file)).toEqual(["Komor"]);
  });

  it("decifra le righe di testo", () => {
    const righe = Array.from({ length: 700 }, (_, i) =>
      i === 1 ? "Bulbasaur" : i === 4 ? "Charmander" : `N${i}`);
    const file = cifra(righe);
    expect(leggiTesto(file)).toEqual(righe);
    const testi = narc([new Uint8Array(4), file]);
    expect(leggiNomi(testi, 1, 650)?.[4]).toBe("Charmander");
    expect(leggiNomi(testi, 0, 650)).toBeNull();
    expect(leggiNomi(testi, 9, 650)).toBeNull();
  });
});

describe("file delle istruzioni", () => {
  const riepilogo = async (altre: Partial<Opzioni>) =>
    (await generaRom(new Blob([romDiGioco()]), opzioni(altre))).riepilogo;

  it("spiega come evolvere usando i nomi della ROM", async () => {
    const r = await riepilogo({ lotte: 3 });
    const nomi: string[] = [];
    const strumenti: string[] = [];
    nomi[95] = "Onix";
    nomi[208] = "Steelix";
    nomi[588] = "Karrablast";
    nomi[589] = "Escavalier";
    nomi[616] = "Shelmet";
    strumenti[233] = "Metalcoperta";
    const testo = testoRiepilogo({ ...r, nomi, strumenti });
    expect(testo).toContain("Onix diventa Steelix: fallo salire di livello mentre tiene lo strumento Metalcoperta.");
    expect(testo).toContain("Karrablast diventa Escavalier: fallo salire di livello mentre Shelmet è in squadra.");
    expect(testo).toContain("Incontri: A tema.");
    expect(testo).toContain("SQUADRE DEGLI ALLENATORI MODIFICATE");
    expect(testo).not.toMatch(/undefined|\{\w+\}/);
  });

  it("in una sfida ricorda anche le regole da seguire e il traguardo", async () => {
    const r = await riepilogo({ lotte: 3 });
    const sfida = sfidaDi(13);
    const testo = testoRiepilogo({ ...r, codice: sfida.codice, opzioni: sfida.opzioni });
    expect(testo).toContain("Prima Nuzlocke\nÈ la sfida della settimana n. 13");
    expect(testo).toContain("Traguardo: 3 medaglie.");
    expect(testo).toContain("Difficoltà: Facile");
    expect(testo).toMatch(/^Regola della sfida: Nuzlocke\. Un Pokémon per zona/m);
    expect(testoRiepilogo(r)).not.toMatch(/sfida|Traguardo/);
    const volo = nuovaSfida({ tipo: "difficile", traguardo: 5, tema: 9 }, [], "0A1B2C3D");
    expect(testoRiepilogo({ ...r, codice: volo.codice, opzioni: volo.opzioni })).toContain("Un tipo fisso: Fuoco\nÈ una sfida al volo");
  });

  it("usa i nomi di luoghi e allenatori e tiene i boss in un file a parte", async () => {
    const r = await riepilogo({ lotte: 3 });
    const pokemon = [{ specie: 10, livello: 20, strumento: 155, mosse: [33] }];
    const finto = {
      ...r, luoghi: new Map([[1, "Percorso 19"], [2, "Percorso 19"], [3, "Percorso 20"]]),
      allenatori: new Map([[4, "Bullo Rino"], [5, "Capopalestra Komor"]]),
      viaggio: [{ tappa: "Komor", zone: [1, 2] }], boss: [{ tappa: "Komor", allenatore: 5, pokemon }],
      nomi: null, strumenti: null, mosse: null,
    };
    const testo = testoRiepilogo(finto);
    expect(testo.match(/^Percorso 19: /gm)).toHaveLength(1);
    expect(testo.indexOf("FINO A: KOMOR")).toBeLessThan(testo.indexOf("Percorso 19"));
    expect(testo.indexOf("Percorso 19")).toBeLessThan(testo.indexOf("Percorso 20"));
    expect(testo).toMatch(/^Bullo Rino: /m);
    expect(testo).not.toMatch(/^Capopalestra Komor: /m);
    const boss = testoBoss(finto);
    expect(boss).toContain("Capopalestra Komor\n- Pokémon n. 10 (livello 20), con n. 155: n. 33");
    expect(boss).not.toMatch(/undefined|\{\w+\}/);
    expect(testoBoss({ ...finto, boss: [] })).toBe("");
  });

  it("dice chiaramente cosa è rimasto originale", async () => {
    const r = await riepilogo({ percorsi: 1, lotte: 0, evoluzioniSenzaScambi: false });
    expect(r.lotte.squadre).toEqual([]);
    const testo = testoRiepilogo(r);
    expect(testo).toContain("per alcune serve ancora lo scambio");
    expect(testo).toContain("Le squadre degli allenatori sono quelle originali.");
    expect(testo).toContain("Le specie dei Pokémon selvatici sono quelle originali.");
  });

});

describe("finale della Normale", () => {
  it("Ghecis, N e il Campione hanno squadre più forti, una bacca a testa e una cura in più", () => {
    const id = 29; // sei Pokémon di livello alto
    const media = (finale: boolean) => {
      let somma = 0, quanti = 0;
      for (const seme of SEMI) {
        const { record, squadre } = quadre();
        generaLotte(record, squadre, specie, opzioni({ lotte: 2, seme }), {
          limiti: { primeLotte: [], insieme: [], boss: [id], fissi: [] },
          appuntamenti: new Map([[id, { tappa: 9, finale: "asso" as const, culmine: finale }]]),
        });
        const [scheda, squadra] = [record.file[id]!, squadre.file[id]!];
        const posizioni = postiSquadra(scheda, squadra);
        for (const pos of posizioni) {
          somma += specie[u16(squadra, pos + 4)]!.forza;
          quanti++;
        }
        expect(u16(scheda, 4)).toBe(finale ? 23 : 0);
        if (finale) expect(posizioni.every((pos) => u16(squadra, pos + 8) !== 0)).toBe(true);
      }
      return somma / quanti;
    };
    expect(media(true)).toBeGreaterThan(media(false) + 10);
  });

  it("i culmini della storia sono segnati in ogni gioco", () => {
    for (const p of PROFILI) expect(p.tappe.filter((t) => t.culmine).length).toBe(2);
  });
});

describe("generazione completa", () => {
  const originale = new Blob([romDiGioco()]);
  const tutto = async (b: Blob) => new Uint8Array(await b.arrayBuffer());

  it("su Nero usa i suoi file, diversi da quelli di Nero 2", async () => {
    const nero = PROFILI.find((p) => p.codice === "IRBI")!;
    const prima = new Blob([romDiGioco(nero)]);
    const { rom, profilo } = await generaRom(prima, opzioni({ lotte: 2 }));
    expect(profilo).toBe(nero);
    const [a, b] = [await apriRom(prima), await apriRom(rom)];
    for (const percorso of ["a/1/2/6", "a/0/9/3"]) {
      expect(await leggiFile(b, idDi(b, percorso))).not.toEqual(await leggiFile(a, idDi(a, percorso)));
    }
  });

  it("con tutto originale restituisce la stessa ROM", async () => {
    const { rom } = await generaRom(originale, opzioni({
      percorsi: 1, lotte: 0, evoluzioniSenzaScambi: false,
    }));
    expect(uguali(await tutto(rom), await tutto(originale))).toBe(true);
  });

  it("cambia solo gli archivi previsti ed è ripetibile", async () => {
    const o = opzioni({ percorsi: 4, lotte: 3, livelli: 10, esperienza: "veloce" });
    const a = await generaRom(originale, o);
    const b = await generaRom(originale, o);
    expect(uguali(await tutto(a.rom), await tutto(b.rom))).toBe(true);
    const prima = await apriRom(originale);
    const dopo = await apriRom(a.rom);
    const intatti: NomeArchivio[] = ["testi", "statistiche", "mosse", "mosseApprese", "script"];
    for (const nome of intatti) {
      const id = idDi(prima, PROFILI[0]!.archivi[nome]);
      expect(await leggiFile(dopo, id)).toEqual(await leggiFile(prima, id));
    }
    expect(a.riepilogo.evoluzioni.length).toBeGreaterThan(0);
    expect(a.riepilogo.mn.surf).toBeGreaterThan(0);
  });

  it("le lotte non cambiano i percorsi", async () => {
    const a = await generaRom(originale, opzioni({ lotte: 1 }));
    const b = await generaRom(originale, opzioni({ lotte: 3 }));
    expect(a.riepilogo.zone).toEqual(b.riepilogo.zone);
  });
});

describe("starter", () => {
  const catena = evoluzioni();
  // Tre linee complete, con tipi diversi e forza finale da starter.
  const dati = statistiche();
  [[20, 1], [30, 2], [40, 3], [50, 4]].forEach(([id, tipo]) => {
    [50, 65, 86].forEach((valore, k) => {
      dati[id! + k]!.fill(valore, 0, 6);
      dati[id! + k]!.fill(tipo!, 6, 8);
      if (k < 2) [4, 16 + k * 16, id! + k + 1].forEach((v, i) => scriviU16(catena[id! + k]!, i * 2, v));
    });
  });
  const conLinee = leggiSpecie(narc(dati), narc(catena));
  const scegli = (altre: Partial<Opzioni>) => scegliStarter(conLinee, opzioni(altre), () => 40, 649);

  it("originali, equilibrati, a sorpresa o scelti a mano", () => {
    expect(scegli({})).toBeNull();
    expect(scegli({ starter: "scelti", starterScelti: [1, 25, 133] })).toEqual([1, 25, 133]);
    expect(() => scegli({ starter: "scelti", starterScelti: [1, 1, 133] })).toThrow();
    for (const seme of SEMI) {
      const equilibrati = scegli({ starter: "equilibrati", seme })!;
      expect(new Set(equilibrati).size).toBe(3);
      for (const id of equilibrati) expect([10, 20, 30, 40, 50]).toContain(id);
      const sorpresa = scegli({ starter: "sorpresa", seme })!;
      for (const id of sorpresa) {
        expect(LEGGENDARI.has(id)).toBe(false);
        expect(conLinee[id]!.forza).toBeLessThanOrEqual(tettoForza(5));
      }
      expect(scegli({ starter: "sorpresa", seme })).toEqual(sorpresa);
    }
  });

  it("il codice conserva la scelta e rifiuta terne sbagliate", () => {
    const o = opzioni({ starter: "scelti", starterScelti: [1, 25, 649] });
    expect(opzioniDa(codiceDa(o))).toEqual(o);
    for (const terna of ["1-1-2", "0-1-2", "1-2-650"]) {
      expect(opzioniDa(codiceDa(o).replace("1-25-649", terna))).toBeNull();
    }
  });

  it("cambia consegna e nomi senza toccare il rivale, e viceversa", () => {
    const comandi = STARTER_ORIGINALI.flatMap((s) => {
      const [a, b] = [s & 255, s >> 8];
      return [0x28, 0, 0x25, 0x80, a, b, 0x57, 0, 1, a, b, 0x57, 0, 2, a, b, 0x57, 0, 3, a, b];
    });
    const script = Uint8Array.from([0, 0, ...comandi, 0x28, 0, 0xa1, 0x40, 4, 0, 5, 0]);
    const nuovo = cambiaConsegna(script, [1, 4, 7]);
    [1, 4, 7].forEach((id, k) => {
      const inizio = 2 + k * 21;
      expect([4, 9, 14, 19].map((p) => u16(nuovo, inizio + p))).toEqual([id, id, id, STARTER_ORIGINALI[k]]);
    });
    // Il salto porta allo script aggiunto in fondo.
    const salto = 2 + 63;
    expect(u16(nuovo, salto)).toBe(0x1e);
    expect(salto + 6 + u32(nuovo, salto + 2)).toBe(script.length);
    const rivale = cambiaNomeRivale(script, new Map([[498, 25]]));
    expect([0, 1, 2].map((k) => u16(rivale, 2 + k * 21 + 19))).toEqual([495, 25, 501]);
    expect(u16(rivale, 2 + 4)).toBe(495);
    expect(() => cambiaConsegna(new Uint8Array(100), [1, 4, 7])).toThrow();
  });

  it("raddoppia e centra i disegni piccoli", () => {
    const sprite = new Uint8Array(4656);
    sprite[48] = 0x05; // un solo punto, in alto a sinistra
    const vecchio = new Uint8Array(4656).fill(0x77);
    const nuovo = adattaDisegno(sprite, vecchio);
    expect(nuovo.subarray(0, 48)).toEqual(vecchio.subarray(0, 48));
    const punti = [...nuovo.subarray(48)].flatMap((b) => [b & 15, b >> 4]).filter((v) => v > 0);
    expect(punti).toEqual([5, 5, 5, 5]);
    expect(() => adattaDisegno(new Uint8Array(4656), vecchio)).toThrow();
  });

  it("legge i dati compressi e trova i versi", () => {
    // LZ11: "AB" e poi una copia di quattro byte.
    expect([...apriLz11(Uint8Array.from([0x11, 6, 0, 0, 0x20, 65, 66, 0x30, 1]))])
      .toEqual([65, 66, 65, 66, 65, 66]);
    expect(() => apriLz11(new Uint8Array(8))).toThrow();
    const semplice = Uint8Array.from([1, 2, 3, 4, 0, 0, 0, 0]);
    expect(apriBlz(semplice)).toEqual(semplice);
    const overlay = Uint8Array.from([9, 0xef, 1, 0xf2, 1, 0xf5, 1, 9]);
    expect([...cambiaVersi(overlay, false, [1, 4, 7])]).toEqual([9, 1, 0, 4, 0, 7, 0, 9]);
    expect(() => cambiaVersi(new Uint8Array(8), false, [1, 4, 7])).toThrow();
  });

  it("riscrive i tipi solo nello spazio disponibile", () => {
    const righe = Array.from({ length: 40 }, (_, i) => `Riga ${i}`);
    righe[37] = "“X” di tipo Erba";
    righe[36] = "“X” di tipo Fuoco";
    righe[35] = "“X” di tipo Acqua";
    const testo = cifra(righe);
    expect(leggiTesto(scriviRighe(testo, new Map()))).toEqual(righe);
    const nomi = ["Normale", "Lotta", "Volante", "", "", "", "", "", "", "Fuoco", "Acqua", "Erba"];
    const tipi = [[0, 2], [1], [9]];
    const largo = leggiTesto(cambiaTipi(testo, 37, nomi, tipi, 100));
    expect(largo.slice(35, 38)).toEqual(["“X” di tipo Fuoco", "“X” di tipo Lotta", "“X” di tipo Normale/Volante"]);
    expect(largo[3]).toBe("Riga 3");
    expect(leggiTesto(cambiaTipi(testo, 37, nomi, tipi, 8))[37]).toBe("“X” di tipo Normale");
    expect(leggiTesto(cambiaTipi(testo, 37, nomi, tipi, 0))[37]).toBe("X di tipo Normale");
  });
});
