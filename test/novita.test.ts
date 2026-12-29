// Le novità che si accendono una per una: comodità, abilità e tipi casuali, oggetti a terra, scambi, sfida "un solo tipo".
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { scriviU16, scriviU32, u16, u32, uguali, type Byte } from "../src/core/binario.ts";
import { leggiCodice } from "../src/core/codice.ts";
import { chiudiBlz } from "../src/core/compressione.ts";
import { apriNarc, type Narc } from "../src/core/narc.ts";
import { apriRom, idDi, leggiFile } from "../src/core/nds.ts";
import { apriOverlay } from "../src/core/overlay.ts";
import { arrivoDi, chiama, modello, trovaTutti, trovaUno } from "../src/core/thumb.ts";
import {
  applica, barreVeloci, corsaQuarta, corsaQuinta, LETTERE_PER_VOLTA, mnDimenticabili, mnDimenticabiliQuinta, mtInfinite, testiQuarta, testiQuinta,
} from "../src/dati/comodita.ts";
import { cercasfideConBox, compagnoConBox, tastoConBox } from "../src/dati/box-ovunque.ts";
import { conScriptDelBox, numeriDelFile, puntiBox, scriptDelPc, tastoYConBox } from "../src/dati/box-quinta.ts";
import { cambiaNomiNellaFrase, CODICI_QUARTA, CODICI_QUINTA } from "../src/dati/dialoghi.ts";
import { leggiOggetti } from "../src/dati/oggetti.ts";
import { leggiEvoluzioni, leggiSpecie, LEGGENDARI, type Specie } from "../src/dati/specie.ts";
import { leggiTestoQuarta } from "../src/dati/testo-quarta.ts";
import { traduciStatistiche } from "../src/dati/quarta.ts";
import { MT_QUARTA } from "../src/dati/mosse.ts";
import { puntiQuarta } from "../src/giochi/comodita.ts";
import { oggettiDi, scambiDi } from "../src/giochi/luoghi-nascosti.ts";
import { PROFILI, TUTTI_I_PROFILI } from "../src/giochi/profili.ts";
import { PROFILI_QUARTA } from "../src/giochi/quarta.ts";
import { TESTI } from "../src/i18n/lingua.ts";
import type { Famiglie } from "../src/random/famiglie.ts";
import { generaRom } from "../src/random/genera.ts";
import { mescolaIdentita, STATISTICHE_QUARTA, STATISTICHE_QUINTA, uovaRapide } from "../src/random/identita.ts";
import { mescolaOggetti, numeroMt } from "../src/random/oggetti.ts";
import { CAOS, codiceAttuale, codiceDa, COMODITA, EXTRA, giaCosi, NOMI_EXTRA, opzioniDa, PREDEFINITE, RINFORZI, type Extra, type Opzioni } from "../src/random/opzioni.ts";
import { mancate, testoRiepilogo } from "../src/random/riepilogo.ts";
import { casuale } from "../src/random/rng.ts";
import { preparaRitmo, quantiDelTipo } from "../src/random/un-tipo.ts";
import * as cinque from "./dati-finti.ts";
import * as quattro from "./dati-quarta.ts";
import { fintoNarc } from "./finta-rom.ts";
import { esegui, type Partita } from "./storia-quarta.ts";
import { BASE_CAMPO, BASE_EVENTI, CREA, DISSOLVENZE_PRIMI, DOMANDA, FILE_PC, FUNZIONI, PRIMO, scriptPc, tastoY } from "./tasto-y.ts";

const opzioni = (altro: Partial<Opzioni>): Opzioni => ({ ...PREDEFINITE, seme: "NOVITA", ...altro });
const esadecimale = (testo: string) => Uint8Array.from(testo.trim().split(/\s+/).map((x) => parseInt(x, 16)));
const metti = (d: Uint8Array, pos: number, testo: string) => d.set(esadecimale(testo), pos);

describe("codice da condividere", () => {
  it("resta quello di sempre senza novità, e con le novità si rilegge uguale", () => {
    expect(codiceDa(opzioni({}))).toBe("P3.L2.E1.G0.W0.X0.A0.N0.R0.S0.V10.NOVITA");
    // Un codice già condiviso si riscrive com'era.
    for (const c of ["P3.L2.E1.G0.W0.X0.A0.N0.R0.S0.NOVITA", "P3.L2.E1.G0.W0.X0.A0.N0.R0.S0.CMIO.T10.V2.NOVITA"]) expect(codiceDa(opzioniDa(c)!)).toBe(c);
    const con = opzioni({ extra: ["mn", "testi", "oggetti"], tema: 10 });
    expect(codiceDa(con)).toBe("P3.L2.E1.G0.W0.X0.A0.N0.R0.S0.CMIO.T10.V10.NOVITA");
    expect(opzioniDa(codiceDa(con))).toEqual(con);
    for (const e of NOMI_EXTRA) expect(opzioniDa(codiceDa(opzioni({ extra: [e] })))?.extra).toEqual([e]);
    expect(opzioniDa(codiceDa(opzioni({ extra: [...NOMI_EXTRA], tema: 0, starter: "scelti", starterScelti: [1, 4, 7] })))?.extra).toEqual(NOMI_EXTRA);
  });
  it("rifiuta lettere sconosciute o ripetute e tipi inesistenti", () => {
    for (const x of ["CZ", "CMM", "T17", "C", "T"]) expect(opzioniDa(`P3.L2.E1.G0.W0.X0.A0.N0.R0.S0.${x}.NOVITA`)).toBeNull();
    // Un seme che somiglia a una novità resta un seme.
    expect(opzioniDa("P3.L2.E1.G0.W0.X0.A0.N0.R0.S0.CM")).toMatchObject({ seme: "CM", extra: [] });
  });
  it("ogni novità sta in un gruppo solo e ha una lettera sua", () => {
    expect([...COMODITA, ...CAOS, ...RINFORZI].sort()).toEqual([...NOMI_EXTRA].sort());
    expect(new Set(Object.values(EXTRA)).size).toBe(NOMI_EXTRA.length);
    expect(giaCosi("mt", 5) && giaCosi("barre", 5)).toBe(true);
    expect(giaCosi("mt", 4) || giaCosi("mn", 5)).toBe(false);
  });
});

describe("ritocchi al codice del gioco", () => {
  it("una chiamata porta dove deve, avanti e indietro", () => {
    for (const [da, a] of [[0x100, 0x20000], [0x20000, 0x100], [0, 4], [0x3ffffc, 0]] as const) {
      const d = new Uint8Array(da + 4);
      d.set(chiama(da, a), da);
      expect(arrivoDi(d, da)).toBe(a);
    }
  });
  it("trova un modello solo se è uno", () => {
    const d = new Uint8Array(64);
    metti(d, 10, "01 28 05 D1");
    expect(trovaUno(d, modello("01 28 .. D1"))).toBe(10);
    metti(d, 30, "01 28 07 D1");
    expect(trovaTutti(d, modello("01 28 .. D1"))).toEqual([10, 30]);
    expect(trovaUno(d, modello("01 28 .. D1"))).toBe(-1);
  });
  it("MN: ogni domanda riceve un no; se un punto non torna non si tocca niente", () => {
    const d = new Uint8Array(100);
    for (const p of [20, 60]) {
      d.set(chiama(p, 0), p);
      metti(d, p + 4, "01 28");
    }
    const dopo = applica(d, mnDimenticabili(d, [20, 60])!);
    for (const p of [20, 60]) expect([...dopo.subarray(p, p + 6)]).toEqual([0xc0, 0x46, 0, 0x20, 1, 0x28]);
    expect(mnDimenticabili(d, [20, 62])).toBeNull();
    const quinta = new Uint8Array(200);
    metti(quinta, 50, "08 4A 00 23 59 00 51 18 B8 31 09 88 88 42 01 D1 01 20 70 47 59 1C 09 06 0B 0E 06 2B F2 D3 00 20 70 47 C0 46");
    expect([...applica(quinta, mnDimenticabiliQuinta(quinta)!).subarray(50, 54)]).toEqual([0, 0x20, 0x70, 0x47]);
    expect(mnDimenticabiliQuinta(new Uint8Array(200))).toBeNull();
  });
  it("MT: il salto diventa sempre vero e arriva nello stesso posto", () => {
    const d = new Uint8Array(20);
    metti(d, 8, "00 28 03 D1");
    expect([...applica(d, mtInfinite(d, 11)!).subarray(8, 12)]).toEqual([0, 0x28, 3, 0xe0]);
    d[10] = 0x90; // un salto all'indietro non si può convertire così
    expect(mtInfinite(d, 11)).toBeNull();
    expect(mtInfinite(d, null)).toBeNull();
  });
  it("corsa e barre", () => {
    const passi = new Uint8Array(60);
    metti(passi, 20, "28 1C 0C 24");
    metti(passi, 32, "01 28 05 D1");
    expect(corsaQuarta(passi, "sinnoh")).toEqual([[34, new Uint8Array(2)]]);
    expect(corsaQuarta(passi, "johto")).toBeNull();
    metti(passi, 40, "01 D0 01 20 08 BD 00 20 08 BD 63");
    expect(corsaQuinta(passi)).toEqual([[40, new Uint8Array(2)]]);
    const lotta = barreFinte();
    const dopo = applica(lotta, barreVeloci(lotta)!);
    expect([dopo[16], dopo[48], dopo[49], dopo[86]]).toEqual([2, 0xb0, 0x19, 0x40]);
    lotta[16] = 9;
    expect(barreVeloci(lotta)).toBeNull();
  });
  it("testi della quinta: cambia solo la tabella a cui il codice punta davvero", () => {
    const d = new Uint8Array(80);
    d.set([3, 1, 0xfe, 0xfc, 6], 11);
    d.set([3, 1, 0xfe, 0xfc, 6], 41);
    expect(testiQuinta(d, 0x02004000)).toBeNull();
    scriviU32(d, 60, 0x02004000 + 41);
    // Solo la velocità più alta delle tre, e la casella dopo: le prime due restano quelle del gioco.
    const ritocchi = testiQuinta(d, 0x02004000)!;
    expect(ritocchi).toEqual([[43, new Uint8Array(2).fill(256 - LETTERE_PER_VOLTA)]]);
    expect([...applica(d, ritocchi).subarray(41, 46)]).toEqual([3, 1, 240, 240, 6]);
  });
  it.each([[0x29, 0x8d21], [0x25, 0x8ca1]] as const)("testi della quarta (%i): sta nei suoi posti e nient'altro cambia", (posizione, legge) => {
    const d = codiceTesti();
    const dopo = applica(d, testiQuarta(d, posizione)!);
    const cambiati = [...d.keys()].filter((i) => d[i] !== dopo[i]);
    // Le due funzioni delle opzioni, una dopo l'altra, e la fine di quella che disegna.
    expect(cambiati.every((i) => (i >= SALVA && i < SALVA + 48) || (i >= 0x10c && i < 0x114))).toBe(true);
    expect(arrivoDi(dopo, 0x10c)).toBe(SALVA + 12);
    expect(u16(dopo, SALVA + 12)).toBe(legge);
    // Dalla prima parte della domanda si salta alla seconda, oltre la funzione della velocità.
    expect(SALVA + 18 + 4 + (u16(dopo, SALVA + 18) & 0x7ff) * 2).toBe(0x40 + 16);
    expect([u16(dopo, 0x110), u16(dopo, 0x112)]).toEqual([0xd0f8, 0xbd10]);
  });
  it("testi della quarta: il codice scritto è quello già provato", () => {
    // Eseguito in un emulatore di processore, nelle tre velocità, accanto all'originale di Diamante, Platino e HeartGold.
    const somma = createHash("sha256");
    for (const posizione of [0x25, 0x29] as const) for (const [pos, dati] of testiQuarta(codiceTesti(), posizione)!) somma.update(`${pos}`).update(dati);
    expect(somma.digest("hex").slice(0, 16)).toBe("503589a7d9c1227d");
  });
  it("testi della quarta: se qualcosa è diverso dal previsto non tocca niente", () => {
    const rotture: [string, (d: Byte) => void][] = [
      ["chi salva la scelta chiama altro", (d) => d.set(chiama(SALVA + 4, 0x200), SALVA + 4)],
      ["chi salva la scelta non la scrive", (d) => scriviU16(d, SALVA + 16, 0x2000)],
      ["dopo la velocità non c'è posto", (d) => scriviU16(d, 0x40 + 26, 0xb510)],
      ["la velocità è un'altra", (d) => scriviU16(d, 0x40 + 10, 0x2007)],
      ["due modi di disegnare", (d) => d.set(d.slice(0x100, 0x114), 0x180)],
    ];
    for (const [quale, rompi] of rotture) {
      const d = codiceTesti();
      rompi(d);
      expect(testiQuarta(d, 0x29), quale).toBeNull();
    }
  });
});

/** Le tre istruzioni delle barre, ognuna dopo ciò che la fa riconoscere. */
function barreFinte(): Byte {
  const d = new Uint8Array(120);
  metti(d, 10, "0C D1 06 20 00 90 01");
  metti(d, 40, "01 1C 00 D1 01 21 2E 6C 30 1C");
  metti(d, 80, "70 BD 90 42 1D DA 00 02");
  return d;
}
/** Chi salva la velocità del testo: qui basta che legga, faccia due conti e scriva. */
const SALVA = 0x40 - 20;
/** Velocità del testo a 0x40, disegno a 0x100. */
function codiceTesti(d: Byte = new Uint8Array(0x240)): Byte {
  metti(d, 0x40, "08 B5 00 F0 00 F8 00 28 01 D1 08 20 08 BD 01 28 01 D1 04 20 08 BD 01 20 08 BD");
  metti(d, 0x100, "10 B5 04 1C 20 7A 21 1C 00 F0 00 F8 02 28 F9 D0 10 BD 00 00");
  [0x8803, 0x2201, 0x2202, 0x2203, 0x2204, 0x2205, 0x2206, 0x2207, 0x8001, 0x4770].forEach((p, k) => scriviU16(d, SALVA + k * 2, p));
  scriviU16(d, 0x40 + 26, 0x46c0);
  return d;
}

describe("abilità e tipi casuali", () => {
  const narc = (file: Byte[]) => apriNarc(fintoNarc(file));
  const banchi = [
    { nome: "quarta", forma: STATISTICHE_QUARTA, dati: quattro },
    { nome: "quinta", forma: STATISTICHE_QUINTA, dati: cinque },
  ];
  it.each(banchi)("$nome: famiglie coerenti, niente fuori posto", ({ forma, dati }) => {
    const [prima, statistiche, evoluzioni] = [narc(dati.statistiche()), narc(dati.statistiche()), narc(dati.evoluzioni())];
    const tipi = (n: typeof prima, id: number) => [...new Set([n.file[id]![6]!, n.file[id]![7]!])];
    for (const seme of ["A", "B", "C"]) {
      statistiche.file = prima.file.map((f) => f);
      mescolaIdentita(statistiche, evoluzioni, opzioni({ seme, extra: ["abilita", "tipi"] }), forma);
      let diversi = 0;
      for (let id = 1; id <= forma.ultimaSpecie; id++) {
        const [a, b] = [prima.file[id]!, statistiche.file[id]!];
        const tocca = new Set([6, 7, ...forma.abilita]);
        a.forEach((x, i) => { if (!tocca.has(i)) expect(b[i]).toBe(x); });
        expect(tipi(statistiche, id).length).toBe(tipi(prima, id).length);
        for (const t of tipi(statistiche, id)) expect(forma.tipo(t)).toBeLessThan(17);
        if (forma === STATISTICHE_QUARTA) expect(tipi(statistiche, id)).not.toContain(9);
        if (tipi(statistiche, id).join() !== tipi(prima, id).join()) diversi++;
        forma.abilita.forEach((p) => expect(b[p] === 0).toBe(a[p] === 0));
        for (const e of leggiEvoluzioni(evoluzioni.file[id]!)) {
          if (e.specie > forma.ultimaSpecie || tipi(prima, id).join() !== tipi(prima, e.specie).join()) continue;
          // Chi si evolveva senza cambiare tipo continua a non cambiarlo, salvo che abbia più di un "genitore".
          const genitori = Array.from({ length: forma.ultimaSpecie }, (_, i) => i + 1)
            .filter((g) => leggiEvoluzioni(evoluzioni.file[g]!).some((x) => x.specie === e.specie));
          if (genitori.length === 1) expect(tipi(statistiche, e.specie)).toEqual(tipi(statistiche, id));
        }
      }
      expect(diversi).toBeGreaterThan(forma.ultimaSpecie * 0.8);
      expect(tipi(statistiche, 493)).toEqual(tipi(prima, 493)); // Arceus cambia già tipo da solo
    }
  });
  it("spente non toccano niente; una sola non tocca l'altra", () => {
    const prova = (extra: Extra[]) => {
      const s = narc(quattro.statistiche());
      mescolaIdentita(s, narc(quattro.evoluzioni()), opzioni({ extra }), STATISTICHE_QUARTA);
      return s;
    };
    const vere = quattro.statistiche();
    prova(["mn"]).file.forEach((f, i) => expect(uguali(f, vere[i]!)).toBe(true));
    prova(["tipi"]).file.forEach((f, i) => expect([f[22], f[23]]).toEqual([vere[i]![22], vere[i]![23]]));
    prova(["abilita"]).file.forEach((f, i) => expect([f[6], f[7]]).toEqual([vere[i]![6], vere[i]![7]]));
  });
  it("la traduzione e i tipi scritti nel gioco dicono la stessa cosa", () => {
    for (let t = 0; t < 17; t++) expect(STATISTICHE_QUARTA.tipo(STATISTICHE_QUARTA.tipoNelGioco(t))).toBe(t);
    const s = narc(quattro.statistiche());
    const { tipi } = mescolaIdentita(s, narc(quattro.evoluzioni()), opzioni({ extra: ["tipi"] }), STATISTICHE_QUARTA);
    const lette = leggiSpecie(traduciStatistiche(s), { ...s, file: Array.from({ length: 650 }, () => new Uint8Array(42)) });
    tipi.forEach((t, id) => expect(lette[id]!.tipi).toEqual(t));
  });
  it("uova: cambia solo il numero dei passi", () => {
    const [s, vere] = [narc(cinque.statistiche()), cinque.statistiche()];
    uovaRapide(s, STATISTICHE_QUINTA);
    s.file.forEach((f, id) => f.forEach((x, i) => expect(x).toBe(i === 19 && vere[id]!.some(Boolean) ? 1 : vere[id]![i])));
  });
});

/** Script degli oggetti a terra come nel gioco: elenco delle posizioni, poi un comando per oggetto. */
function scriptOggetti(oggetti: readonly number[], { comando = 0x28, variabile = 0x8008, rientro = 0 } = {}): Byte {
  const testa = oggetti.length * 4 + 2;
  const lungo = rientro + 10;
  const d = new Uint8Array(testa + oggetti.length * lungo);
  oggetti.forEach((id, n) => {
    const inizio = testa + n * lungo;
    scriviU32(d, n * 4, inizio - n * 4 - 4);
    [comando, variabile, id].forEach((x, i) => scriviU16(d, inizio + rientro + i * 2, x));
  });
  scriviU16(d, oggetti.length * 4, 0xfd13);
  return d;
}

describe("oggetti a terra", () => {
  // Pozioni, Caramelle Rare, pietre, MT, una Master Ball, una MN, un oggetto chiave.
  const PRIMA = [...Array<number>(60).fill(17), ...Array<number>(12).fill(50), 80, 81, 82, 83, 84, 85, 328, 340, 350, 372, 390, 1, 422, 440, 92, 109];
  it("si leggono nelle due generazioni; con un file sbagliato non si tocca niente", () => {
    const file = Array.from({ length: 1300 }, () => new Uint8Array(2));
    const quinta = oggettiDi("IREI");
    for (const [i, { file: n, comando, variabile, rientro }] of quinta.terra.entries()) file[n] = scriptOggetti(i ? PRIMA.slice(20) : PRIMA, { comando, variabile, rientro });
    const letti = leggiOggetti({ file } as never, null, quinta)!;
    expect(letti.map((p) => p.id)).toEqual([...PRIMA, ...PRIMA.slice(20)]);
    expect(leggiOggetti({ file: file.map(() => new Uint8Array(400)) } as never, null, quinta)).toBeNull();
    expect(leggiOggetti({ file: [] } as never, null, quinta)).toBeNull();
  });
  it("quelli della storia restano fermi, i pezzi unici non spariscono, le MT si scambiano tra loro", () => {
    for (const seme of ["A", "B", "C", "D"]) {
      const posti = PRIMA.map((id, pos) => ({ id, dove: 0, pos }));
      const forte = (mt: number) => mt > 40;
      const { mt, quanti } = mescolaOggetti(posti, 4, seme, forte);
      const dopo = posti.map((p) => p.id);
      for (const id of [1, 422, 440]) expect(dopo.indexOf(id)).toBe(PRIMA.indexOf(id));
      const macchine = (x: number[]) => x.filter((id) => numeroMt(id) >= 0).sort();
      expect(macchine(dopo)).toEqual(macchine(PRIMA));
      for (const { da, a } of mt) expect(forte(numeroMt(da))).toBe(forte(numeroMt(a)));
      for (const id of [80, 81, 82, 83, 84, 85, 109]) expect(dopo).toContain(id);
      expect(quanti).toBeGreaterThan(50);
      expect(new Set(dopo).size).toBeGreaterThan(30);
      expect(dopo.every((id) => id > 0 && id <= 467)).toBe(true); // nella quarta non esistono quelli della quinta
    }
  });
});

describe("nomi nei dialoghi", () => {
  const quinta = (s: string) => [...s].map((c) => c.charCodeAt(0));
  const base = (c: number) => String.fromCharCode(c).toUpperCase();
  const cambia = (frase: string, da: string, a: string) => {
    const nuova = cambiaNomiNellaFrase(quinta(frase), [[quinta(da), quinta(a)]], CODICI_QUINTA, base);
    return nuova && String.fromCharCode(...nuova);
  };
  it("cambia il nome anche se scritto in maiuscolo, e va a capo solo se serve", () => {
    expect(cambia("Hai un ABRA?", "Abra", "Kadabra")).toBe("Hai un\ufffeKadabra?");
    expect(cambia("Cerco un Abra da tempo\ufffeMe lo daresti?", "Abra", "Pichu")).toBe("Cerco un Pichu da\ufffetempo Me lo daresti?");
    expect(cambia("Cerco un Pikachu forte", "Pikachu", "Abra")).toBe("Cerco un Abra forte");
    expect(cambia("Niente nomi", "Abra", "Pichu")).toBeNull();
  });
  it("oltre le due righe si continua nella finestra dopo, e le variabili restano intere", () => {
    const lunga = cambia("\uf000\u0100\u0001\u0000, ecco\ufffeAbra per te ora", "Abra", "Fletchinder")!;
    expect(lunga).toContain("\uf000\u0100\u0001\u0000");
    expect(lunga).toContain("Fletchinder");
    expect(lunga).toContain("\uf000\ube01\u0000\ufffe");
  });
  it("nella quarta usa i codici della quarta", () => {
    const [da, a] = [quattro.codiciDi("ABRA"), quattro.codiciDi("PICHU")];
    const frase = [...quattro.codiciDi("Un "), ...da, 0x25bc, ...quattro.codiciDi("Ciao")];
    const nuova = cambiaNomiNellaFrase(frase, [[da, a]], CODICI_QUARTA, (c) => c)!;
    expect(nuova).toContain(0x25bc);
    expect(nuova.join()).toContain(a.join());
  });
});

/** Le prime righe della tabella "cosa fa lo strumento", con funzioni inventate ma della forma giusta. */
const COLONNE = "_X_ X__ XX_ XXX XXX XX_ X__ X__ X_X XX_ XX_ XXX XXX X_X X__ XXX XXX XXX XXX _X_ X__ X_X XXX XX_ XX_".split(" ");
function tabellaStrumenti(d: Byte, pos: number): void {
  let nuova = 0x02068001;
  COLONNE.forEach((riga, r) => [...riga].forEach((c, k) => {
    const stessa = (r === 0 || r === 19) && k === 1 ? 0x02069001 : r >= 16 && r <= 18 && k === 2 ? 0x02069101 : nuova += 0x20;
    scriviU32(d, pos + r * 12 + k * 4, c === "X" ? stessa : 0);
  }));
}
/** PC del Centro Pokémon che sposta i Pokémon. */
const pcSposta = (johto: boolean) => {
  const [box, torna] = johto ? [0x9e, 0x96] : [0xab, 0xa1];
  return new Uint8Array([2, 0, box!, 0, 2, torna!, 0, 0x16, 0, 0, 0, 0, 0]);
};
const parole = (...p: number[]) => p.flatMap((x) => [x & 255, x >> 8]);
const cercasfide = () => new Uint8Array([4, 0, 0, 0, 0x13, 0xfd, ...parole(0x28, 0x800c, 0, 0x20a, 0x800c, 0x28, 0x8008, 0x800c, 0x61, 2)]);
const compagno = () => new Uint8Array([4, 0, 0, 0, 0x13, 0xfd, ...parole(0x49, 1500, 0x60, 601, 711, 0x16, 4, 0), 2, 0, 2, 0, ...parole(0x61, 2)]);

describe("Box sempre a portata di mano", () => {
  const partita = (altro: Partial<Partita> = {}): Partita => ({ squadra: [1, 2], borsaPiena: false, mt: [], bandiera: false, registro: [], ...altro });
  it("il tasto Y senza oggetti fa ciò che fa il Cercasfide; senza la tabella giusta non si tocca niente", () => {
    const d = new Uint8Array(0x80000);
    tabellaStrumenti(d, 0x7a000);
    const [[pos, dati]] = tastoConBox(d, 0x02000000) as [[number, Byte]];
    expect(pos).toBe(0x7a004);
    expect(u32(dati, 0)).toBe(u32(d, 0x7a000 + 15 * 12 + 4));
    d.fill(0, 0x7a000 + 16 * 12, 0x7a000 + 16 * 12 + 4);
    expect(tastoConBox(d, 0x02000000)).toBeNull();
  });
  it("Diamante, Perla e Platino: col tasto si apre il Box, usando il Cercasfide no", () => {
    const script = { file: [pcSposta(false), cercasfide()] } as unknown as Narc;
    expect(cercasfideConBox(script)).toBe(true);
    const prova = (altro: Partial<Partita>) => esegui(script.file[1]!, 6, partita(altro)).registro;
    expect(prova({})).toEqual(["box", "libera"]);
    expect(prova({ squadra: [] })).toEqual(["libera"]);
    expect(prova({ strumento: 443 })).toEqual(["cercasfide", "libera"]);
    expect(cercasfideConBox({ file: [cercasfide()] } as unknown as Narc)).toBe(false);
  });
  it("HeartGold e SoulSilver: il compagno chiede in ogni lingua, e tace dove la squadra non è quella vera", () => {
    for (const lingua of ["italiano", "inglese", "francese", "tedesco", "spagnolo", "giapponese", "coreano"]) {
      const script = { file: [pcSposta(true), compagno()] } as unknown as Narc;
      const testi = { file: [new Uint8Array(4), quattro.cifraQuarta(["Una riga", "E due"])] } as unknown as Narc;
      const codice = new Uint8Array(64);
      [9700, 1, 1].forEach((n, i) => scriviU16(codice, 20 + i * 2, n));
      expect(compagnoConBox(codice, script, testi, lingua)).toBe(true);
      expect(leggiTestoQuarta(testi.file[1]!).length).toBe(3);
      if (lingua === "italiano") expect(leggiTestoQuarta(testi.file[1]!)[2]).toBe("Vuoi aprire il Box?");
      const prova = (altro: Partial<Partita>) => esegui(script.file[1]!, 6, partita(altro), true).registro;
      expect(prova({ risponde: "si" })).toEqual(["riga 2", "chiude", "box", "libera"]);
      expect(prova({ risponde: "no" })).toEqual(["riga 2", "chiude", "libera"]);
      expect(prova({ risponde: "si", segni: [0x996] })).toEqual(["libera"]);
      expect(prova({ risponde: "si", segni: [0x971] })).toEqual(["libera"]);
      scriviU16(codice, 40, 9700);
      scriviU16(codice, 42, 1);
      expect(compagnoConBox(codice, { file: [pcSposta(true), compagno()] } as unknown as Narc, testi, lingua)).toBe(false);
    }
  });
});

/** Platino finto con tutto ciò che serve alle novità. */
describe("Box sempre con te: Nero, Bianco e seguiti", () => {
  const caricati = (y = tastoY()) => [{ dati: y.eventi, base: BASE_EVENTI }, { dati: y.campo, base: BASE_CAMPO }] as const;
  it("trova i punti del tasto Y, con o senza spazio in più sulla pila", () => {
    for (const pila of [0, 4, 12]) {
      const y = tastoY({ pila });
      const punti = puntiBox(...caricati(y))!;
      expect(punti).toMatchObject({ domanda: DOMANDA, chiede: [0x200, 0x600], registri: 0xf8, pila, gioco: 5, crea: CREA, memoria: 0x15 });
      const { eventi, campo } = tastoYConBox(punti, 10091);
      const nuovo = applica(y.eventi, eventi);
      // Chi contava gli strumenti passa dal pezzo nuovo, che li conta con la stessa funzione e conosce lo script.
      expect(arrivoDi(nuovo, punti.conta)).toBe(DOMANDA);
      expect(arrivoDi(nuovo, DOMANDA + 2)).toBe(FUNZIONI[3]! - BASE_EVENTI);
      expect(arrivoDi(nuovo, DOMANDA + 22)).toBe(CREA);
      expect(u32(nuovo, DOMANDA + 28)).toBe(10091);
      expect(u16(nuovo, DOMANDA + 12)).toBe(0xb002 + pila / 4);
      expect(nuovo.filter((b, i) => b !== y.eventi[i] && (i < DOMANDA || i >= DOMANDA + 32)).length).toBeLessThanOrEqual(4);
      for (const pos of [0x200, 0x600]) expect([...applica(y.campo, campo).subarray(pos, pos + 6)]).toEqual([1, 0x20, 0xc0, 0x46, 0, 0x28]);
    }
  });
  it("non tocca niente se qualcosa è diverso dal previsto", () => {
    const cambiato = (fai: (y: ReturnType<typeof tastoY>) => void) => {
      const y = tastoY();
      fai(y);
      return puntiBox(...caricati(y));
    };
    expect(cambiato((y) => { y.eventi[DOMANDA + 18] = 1; })).toBeNull();
    expect(cambiato((y) => { y.eventi[DOMANDA + 33] = 0; })).toBeNull();
    expect(cambiato((y) => { y.eventi.set(chiama(DOMANDA + 42, 0x100), DOMANDA + 42); })).toBeNull(); // un'altra catena di chiamate
    expect(cambiato((y) => { y.campo[0x205] = 0; })).toBeNull();
    expect(cambiato((y) => { y.eventi.set(chiama(0x600, DOMANDA), 0x600); })).toBeNull(); // qualcun altro fa la stessa domanda
    expect(puntiBox(...caricati(tastoY({ chiamate: [] })))).toBeNull();
  });
  it("lo script nuovo si aggiunge in fondo e gli altri restano dove devono", () => {
    const file = [new Uint8Array(8), scriptPc([2]), new Uint8Array(8), scriptPc()];
    const eventi = caricati()[0];
    const trova = (elenco: Byte[]) => scriptDelPc({ file: elenco } as Narc, eventi);
    expect(trova(file)).toEqual({ file: FILE_PC, alNero: [420, 423], dalNero: [419, 423] });
    // Due file uguali: vale quello che il gioco sa caricare ovunque. Se nessuno dei due ha una riga nella tabella, niente.
    expect(trova([...file, scriptPc()])?.file).toBe(FILE_PC);
    expect(trova([scriptPc(), scriptPc(), new Uint8Array(8), new Uint8Array(8)])).toBeNull();
    // Il file del PC che apre il Box in meno modi, accanto a uno identico che non è nella tabella.
    expect(trova([scriptPc([2]), new Uint8Array(8), new Uint8Array(8), scriptPc([0, 2])])?.file).toBe(FILE_PC);
    // Nero e Bianco hanno altri numeri per le dissolvenze; se mancano, o se la seconda è dell'altro gioco, niente.
    expect(trova([...file.slice(0, 3), scriptPc(undefined, DISSOLVENZE_PRIMI)])).toEqual({ file: FILE_PC, ...DISSOLVENZE_PRIMI });
    expect(trova([...file.slice(0, 3), scriptPc(undefined, { alNero: [430, 433], dalNero: [419, 423] })])).toBeNull();
    expect(trova([...file.slice(0, 3), scriptPc(undefined, { alNero: [46], dalNero: [47] })])).toBeNull();
    expect(numeriDelFile(caricati()[0], FILE_PC)).toMatchObject({ primo: PRIMO, ultimo: PRIMO + 9 });
    expect(numeriDelFile(caricati()[0], 77)).toBeNull();
    const vecchio = scriptPc();
    const { file: nuovo, posto } = conScriptDelBox(vecchio, trova(file)!)!;
    expect(posto).toBe(1);
    const inizio = (d: Uint8Array, voce: number) => voce * 4 + 4 + u32(d, voce * 4);
    expect([...nuovo.subarray(inizio(nuovo, 0), inizio(nuovo, 0) + 40)]).toEqual([...vecchio.subarray(inizio(vecchio, 0), inizio(vecchio, 0) + 40)]);
    for (const squadra of [1, 6]) {
      expect(eseguiQuinta(nuovo, inizio(nuovo, 1), squadra)).toEqual(["ferma", "al nero", "attende", "box 2", "dal nero", "attende", "chiude", "libera"]);
    }
    expect(eseguiQuinta(nuovo, inizio(nuovo, 1), 0)).toEqual(["ferma", "chiude", "libera"]); // ancora nessun Pokémon
    expect(conScriptDelBox(new Uint8Array(4), trova(file)!)).toBeNull();
  });
  it("in una ROM intera entra tutto insieme, o niente", async () => {
    for (const profilo of PROFILI.filter((p) => p.codice.endsWith("I"))) {
      const primi = profilo.codice.startsWith("IRB") || profilo.codice.startsWith("IRA");
      const [a, b] = primi ? [10, 21] : [12, 36];
      const y = tastoY();
      const script = [new Uint8Array(8), new Uint8Array(8), new Uint8Array(8), scriptPc(undefined, primi ? DISSOLVENZE_PRIMI : undefined)];
      const crea = (eventi: Byte) => generaRom(new Blob([cinque.romDiGioco(profilo, { [profilo.archivi.script]: script }, {
        [a!]: [chiudiBlz(eventi), true], [b!]: [chiudiBlz(y.campo), true],
      }, { [a!]: BASE_EVENTI, [b!]: BASE_CAMPO })]), opzioni({ extra: ["box"] }));
      const { rom, riepilogo } = await crea(y.eventi);
      expect(riepilogo.comodita).toEqual({ fatte: ["box"], mancate: [] });
      const nuova = await apriRom(rom);
      const [eventi, campo] = [await apriOverlay(nuova, a!), await apriOverlay(nuova, b!)];
      expect([eventi.base, u32(eventi.dati, DOMANDA + 28)]).toEqual([BASE_EVENTI, PRIMO + 1]);
      expect(u16(campo.dati, 0x200)).toBe(0x2001);
      const pc = apriNarc(await leggiFile(nuova, idDi(nuova, profilo.archivi.script))).file[3]!;
      expect(eseguiQuinta(pc, 8 + u32(pc, 4), 1, primi)).toEqual(["ferma", "al nero", "attende", "box 2", "dal nero", "attende", "chiude", "libera"]);

      const guasto = await crea(new Uint8Array(0x2000));
      expect(guasto.riepilogo.comodita).toEqual({ fatte: [], mancate: ["box"] });
      expect(uguali((await apriOverlay(await apriRom(guasto.rom), b!)).dati, y.campo)).toBe(true);
    }
  });
});
/**
 * Segue lo script come farebbe il gioco, solo per i comandi che servono qui. Il salto con 0xff scatta quando sulla pila NON
 * c'è 1, cioè a confronto falso: così è scritto nel gioco (ScriptCommand_Vm_VMJumpIf in pokebw2).
 */
function eseguiQuinta(d: Uint8Array, inizio: number, squadra: number, primi = false): string[] {
  const spostate = primi ? 10 : 0;
  const visto: string[] = [];
  let pos = inizio;
  const pila: number[] = [];
  const legge = () => { pos += 2; return u16(d, pos - 2); };
  let variabile = 0;
  for (let passi = 0; passi < 50; passi++) {
    const comando = legge();
    if (comando === 2) return visto;
    if (comando === 46) visto.push("ferma");
    else if (comando === 47) visto.push("libera");
    else if (comando === 48) visto.push("chiude");
    else if (comando === 419 + spostate) visto.push("dal nero");
    else if (comando === 420 + spostate) visto.push("al nero");
    else if (comando === 423 + spostate) visto.push("attende");
    else if (comando === 259) { legge(); legge(); variabile = squadra; }
    else if (comando === 9) { legge(); pila.push(variabile); }
    else if (comando === 8) pila.push(legge());
    else if (comando === 17) {
      const [b, a, come] = [pila.pop()!, pila.pop()!, legge()];
      pila.push(Number([a < b, a === b, a > b, a <= b, a >= b, a !== b][come]!));
    }
    else if (comando === 31) {
      expect(d[pos]).toBe(0xff);
      const salto = u32(d, pos + 1) | 0;
      pos += 5 + (pila.pop() === 1 ? 0 : salto);
    } else if (comando === 335) { legge(); visto.push(`box ${legge()}`); }
    else throw new Error(`Comando ${comando} in ${pos}`);
  }
  throw new Error("Lo script non finisce.");
}

const platino = PROFILI_QUARTA.find((p) => p.codice === "CPUI")!;
const SCAMBI: [chiesto: number, dato: number][] = [[66, 63], [418, 441], [308, 93], [456, 129]];
const OGGETTI = Array.from({ length: 330 }, (_, i) => [17, 18, 50, 26, 78, 328 + (i % 90), 92, 109][i % 8]!);
function platinoFinto(guasta: (codice: Byte) => void = () => {}): Blob {
  const punti = puntiQuarta(platino.codice);
  const { terra: [terra], nascosti } = oggettiDi(platino.codice);
  const dove = scambiDi(platino.codice);
  const voci = SCAMBI.map(([chiesto, dato]) => {
    const d = new Uint8Array(0x50);
    scriviU32(d, dove.dato, dato);
    scriviU32(d, dove.chiesto, chiesto);
    return d;
  });
  const conMn = new Uint8Array(0x1000);
  conMn.set([...chiama(0x94e, 0x100), 1, 0x28], 0x94e);
  return new Blob([quattro.romQuarta(platino, (codice) => {
    codice.set([0, 0x28, 3, 0xd1], punti.mt! - 3);
    for (const p of punti.mn) codice.set([...chiama(p, 0x100), 1, 0x28], p);
    metti(codice, 0x30000, "28 1C 0C 24");
    metti(codice, 0x3000c, "01 28 05 D1");
    codice.set(codiceTesti(), 0x20000);
    tabellaStrumenti(codice, 0x40000);
    for (let i = 0; i < nascosti!.quanti; i++) scriviU16(codice, nascosti!.posizione + i * 8, [17, 50, 90, 80][i % 4]!);
    guasta(codice);
  }, { aggiunte: {
    archivi: { [dove.archivio]: voci },
    script: { [terra!.file]: scriptOggetti(OGGETTI), 498: cercasfide(), 499: pcSposta(false) },
    testi: Object.fromEntries(dove.dialoghi.map((n, i) => [n, quattro.cifraQuarta([`Vuoi SPECIE ${SCAMBI[i]![1]}.`, `Dammi SPECIE ${SCAMBI[i]![0]}.`, "Ciao"])])),
    overlay: { [punti.mnInLotta[0]]: conMn, [punti.lotta]: barreFinte() },
  } })]);
}

describe("una ROM intera con tutte le novità", () => {
  // Le due sull'esperienza si provano a parte, in esperienza-quarta.test.ts: qui la lotta finta non le ha.
  const altrove: readonly Extra[] = ["condividi", "cattura"];
  const tutto = opzioni({ extra: NOMI_EXTRA.filter((e) => !altrove.includes(e)), regali: true, starter: "equilibrati" });
  it("Platino: tutto entra, si rilegge e le istruzioni lo sanno", async () => {
    const originale = platinoFinto();
    const { rom, riepilogo } = await generaRom(originale, tutto);
    expect(riepilogo.comodita).toEqual({ fatte: ["mn", "mt", "corsa", "testi", "barre", "uova", "box"], mancate: [] });
    const [prima, dopo] = [await apriRom(originale), await apriRom(rom)];

    const scambi = riepilogo.altri.scambi!;
    expect(scambi.elenco.map((c) => [c.prima.chiesto, c.prima.dato])).toEqual(SCAMBI);
    expect(scambi.nomiVecchi).toBe(false);
    const dove = scambiDi(platino.codice);
    const archivio = apriNarc(await leggiFile(dopo, idDi(dopo, dove.archivio)));
    const testi = apriNarc(await leggiFile(dopo, idDi(dopo, platino.archivi.testi)));
    scambi.elenco.forEach(({ dopo: s }, i) => {
      expect([u32(archivio.file[i]!, dove.chiesto), u32(archivio.file[i]!, dove.dato)]).toEqual([s.chiesto, s.dato]);
      expect(s.dato).not.toBe(SCAMBI[i]![1]);
      expect(LEGGENDARI.has(s.dato)).toBe(false);
      const frasi = leggiTestoQuarta(testi.file[dove.dialoghi[i]!]!);
      expect(frasi[0]!.replaceAll(/\s+/g, "")).toBe(`VuoiSPECIE${s.dato}.`);
      expect(frasi[1]!.replaceAll(/\s+/g, "")).toBe(`DammiSPECIE${s.chiesto}.`);
      expect(frasi[2]).toBe("Ciao");
    });

    const script = async (r: typeof dopo) => apriNarc(await leggiFile(r, idDi(r, platino.script)));
    const dati = oggettiDi(platino.codice);
    const [a, b] = [leggiOggetti(await script(prima), (await leggiCodice(prima)).dati, dati)!, leggiOggetti(await script(dopo), (await leggiCodice(dopo)).dati, dati)!];
    expect(a.length).toBe(330 - 5 + 257);
    expect(b.filter((p, i) => p.id !== a[i]!.id).length).toBe(riepilogo.altri.oggetti!.quanti);
    expect(riepilogo.altri.oggetti!.quanti).toBeGreaterThan(400);
    // Le istruzioni usano il numero della MT (da 1 a 92), non quello dello strumento, e dicono la mossa giusta.
    const spostate = a.flatMap((p, i) => (numeroMt(p.id) >= 0 && p.id !== b[i]!.id ? [{ da: numeroMt(p.id), a: numeroMt(b[i]!.id) }] : []));
    expect(spostate.length).toBeGreaterThan(20);
    const ordina = (x: { da: number; a: number }[]) => x.map((m) => `${m.da}>${m.a}`).sort();
    expect(ordina(riepilogo.altri.oggetti!.mt)).toEqual(ordina(spostate));
    for (const m of riepilogo.altri.oggetti!.mt) expect(m.mossa).toBe(MT_QUARTA[m.a]);
    expect(riepilogo.identita.length).toBe(493);

    for (const lingua of ["it", "en"] as const) {
      const { novita, riepilogo: scritte, tipi } = TESTI[lingua];
      const testo = testoRiepilogo(riepilogo, lingua);
      expect(testo).not.toMatch(/undefined|\{\w+\}/);
      for (const e of COMODITA) expect(testo.includes(novita.voci[e].nome), e).toBe(!altrove.includes(e));
      expect(testo).toContain(novita.aprireIlBox.sinnoh);
      expect(testo).toContain(`${scritte.novita.sigla}${String(riepilogo.altri.oggetti!.mt[0]!.a + 1).padStart(2, "0")} (`);
      const { specie, tipi: suoi, abilita } = riepilogo.identita[0]!;
      const doti = [...new Set(abilita.filter((x) => x > 0))].map((x) => `Dote ${x}`).join(", ");
      expect(testo).toContain(`${riepilogo.nomi![specie]}: ${[...new Set(suoi)].map((x) => tipi[x]).join("/")}; ${doti}\n`);
    }
    expect(mancate(riepilogo)).toEqual([]);
  });
  it("lo stesso codice crea la stessa ROM", async () => {
    const [a, b] = await Promise.all([generaRom(platinoFinto(), tutto), generaRom(platinoFinto(), opzioniDa(codiceDa(tutto))!)]);
    expect(uguali(new Uint8Array(await a.rom.arrayBuffer()), new Uint8Array(await b.rom.arrayBuffer()))).toBe(true);
  });
  it("se il codice è diverso dal previsto quella novità manca, viene detto e il resto entra", async () => {
    const { mt, mn } = puntiQuarta(platino.codice);
    const { riepilogo } = await generaRom(platinoFinto((c) => {
      c.fill(0, mt! - 3, mt! + 1);
      c.fill(0, mn[0]!, mn[0]! + 6);
    }), tutto);
    expect(riepilogo.comodita).toEqual({ fatte: ["corsa", "testi", "barre", "uova", "box"], mancate: ["mn", "mt"] });
  });
  it("senza gli archivi giusti la ROM si crea lo stesso, per ogni gioco della quinta", async () => {
    for (const profilo of PROFILI.filter((p) => p.codice.endsWith("I"))) {
      const { riepilogo } = await generaRom(new Blob([cinque.romDiGioco(profilo)]), opzioni({ extra: [...NOMI_EXTRA] }));
      expect(riepilogo.comodita).toEqual({ fatte: ["uova"], mancate: ["mn", "corsa", "testi", "box", "condividi", "cattura"] });
      expect(riepilogo.altri).toEqual({ scambi: { elenco: [], nomiVecchi: false }, oggetti: { quanti: 0, mt: [] } });
      expect(riepilogo.identita.length).toBe(649);
      expect(mancate(riepilogo)).toEqual(["mn", "corsa", "testi", "box", "condividi", "cattura", "scambi", "oggetti"]);
      const testo = testoRiepilogo(riepilogo);
      expect(testo).not.toMatch(/undefined|\{\w+\}/);
      expect(testo).toContain("In questa ROM non è stato possibile aggiungere: MN dimenticabili, ");
    }
  });
});

describe("sfida: un solo tipo", () => {
  const viaggio = Array.from({ length: 8 }, (_, t) => ({
    tipo: null, zone: Array.from({ length: 8 }, (_, i) => t * 8 + i), luoghi: Array.from({ length: 8 }, (_, i) => [t * 8 + i]),
  }));
  const finte = Array.from({ length: 41 }, (_, id) => ({ id, tipi: [id % 2 ? 9 : 10], forza: 300 } as unknown as Specie));
  const famiglie = { famiglia: finte.map((s) => s.id), livelloMinimo: finte.map((s) => (s.id > 30 ? 30 : 1)), speciali: new Set<number>() } as unknown as Famiglie;
  const ritmo = (seme: string, tipo = 9, acqua = false) => preparaRitmo(tipo, viaggio, finte.slice(1), famiglie, () => acqua, casuale(seme, "prova"));

  it("qualche luogo resta vuoto, ma mai all'inizio e mai due di fila", () => {
    const quanti = Array.from({ length: 40 }, (_, s) => {
      const vuote = [...ritmo(`S${s}`).vuote].sort((a, b) => a - b);
      expect(vuote.every((z) => z >= 8)).toBe(true);
      expect(vuote.every((z, i) => i === 0 || z - vuote[i - 1]! >= 3)).toBe(true);
      for (let t = 0; t < 8; t++) expect(vuote.filter((z) => Math.floor(z / 8) === t).length).toBeLessThanOrEqual(2);
      return vuote.length;
    });
    expect(Math.min(...quanti)).toBeGreaterThan(3);
    expect(Math.max(...quanti)).toBeLessThanOrEqual(14);
    expect(ritmo("S1", 10, true).vuote.size).toBe(0); // sfida Acqua, dove si può nuotare
  });

  it("dalla versione 7 i Pokémon più ambiti arrivano dopo quelli comuni", () => {
    const ambite = { ...famiglie, speciali: new Set([1, 3, 5, 7, 9, 11, 13, 15, 17, 19]) } as unknown as Famiglie;
    const primi = (conCura: boolean) => Array.from({ length: 30 }, (_, s) => {
      const r = preparaRitmo(9, viaggio, finte.slice(1), ambite, () => false, casuale(`S${s}`, "prova"), conCura);
      r.entra(0, 5);
      return [...ambite.speciali].filter((id) => r.arrivata(finte[id]!)).length;
    }).reduce((x, y) => x + y);
    expect(primi(false)).toBeGreaterThan(0);
    expect(primi(true)).toBe(0);
  });

  it("le famiglie arrivano un po' alla volta, solo al livello giusto, e alla fine ci sono tutte", () => {
    const r = ritmo("S1");
    const arrivate = () => finte.filter((s) => s.id > 0 && s.tipi.includes(9) && r.arrivata(s)).length;
    const andamento = Array.from({ length: 64 }, (_, zona) => { r.entra(zona, 3 + zona); return arrivate(); });
    expect(andamento[0]).toBe(6); // tre su dieci
    expect(andamento[20]).toBeLessThan(13);
    expect(andamento[63]).toBe(20);
    expect(andamento.every((n, i) => i === 0 || (n >= andamento[i - 1]! && n - andamento[i - 1]! <= 1))).toBe(true);
    const basso = ritmo("S1");
    basso.entra(63, 5);
    expect(finte.some((s) => s.id > 30 && basso.arrivata(s))).toBe(false);
  });

  it("quanti per luogo: tanti, ma non più di due su tre e non sempre gli stessi", () => {
    expect([quantiDelTipo(10, 0), quantiDelTipo(10, 1), quantiDelTipo(10, 6), quantiDelTipo(10, 40), quantiDelTipo(1, 40)]).toEqual([0, 1, 3, 7, 1]);
  });

  it("in un gioco intero ce n'è in quasi tutti i luoghi, molti più che senza sfida, e mai un luogo vuoto all'inizio", async () => {
    for (const [tema, percorsi] of [[9, 3], [15, 4], [5, 5]] as const) {
      const conta = async (o: Partial<Opzioni>) => {
        const { riepilogo, atlante, profilo } = await generaRom(new Blob([cinque.romDiGioco()]), opzioni({ percorsi, ...o }));
        const inizio = new Set(profilo.tappe[0]!.luoghi.flat());
        const terra = riepilogo.zone.map((z) => ({ zona: z.zona, specie: z.cambi.filter((c) => !c.acqua).map((c) => c.a) })).filter((z) => z.specie.length > 0);
        const quanti = terra.map((z) => ({ ...z, suoi: z.specie.filter((id) => atlante.tipi[id]!.includes(tema)).length }));
        return { quanti, inizio, parte: quanti.reduce((n, z) => n + z.suoi, 0) / quanti.reduce((n, z) => n + z.specie.length, 0) };
      };
      const [senza, con] = [await conta({}), await conta({ tema })];
      expect(con.parte).toBeGreaterThan(senza.parte * 2);
      const vuoti = con.quanti.filter((z) => z.suoi === 0);
      expect(vuoti.length / con.quanti.length).toBeLessThan(0.25);
      expect(vuoti.some((z) => con.inizio.has(z.zona))).toBe(false);
    }
  });

  it("con i selvatici originali non cambia niente, e il codice ha la sua versione", async () => {
    const zone = async (o: Partial<Opzioni>) => (await generaRom(new Blob([cinque.romDiGioco()]), opzioni({ percorsi: 1, ...o }))).riepilogo.zone;
    expect(await zone({ tema: 9 })).toEqual(await zone({}));
    expect(codiceAttuale(codiceDa(opzioni({ tema: 9 })))).toBe(true);
    expect(codiceAttuale(codiceDa(opzioni({})))).toBe(true);
    expect(codiceAttuale("P3.L2.E1.G0.W0.X0.A0.N0.R0.S0.T9.SEME")).toBe(false); // prima delle regole nuove
  });
});

it("ogni gioco ha le sue posizioni", () => {
  for (const { codice, generazione } of TUTTI_I_PROFILI) {
    const oggetti = oggettiDi(codice);
    if (generazione === 4) expect(oggetti.nascosti!.posizione).toBeGreaterThan(0xe0000);
    expect(scambiDi(codice).archivio).not.toContain("undefined");
    if (generazione === 4) expect(puntiQuarta(codice).mn.every((p) => p % 2 === 0)).toBe(true);
  }
  expect(u16(new Uint8Array([1, 0]), 0)).toBe(1);
});
