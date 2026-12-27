// Le novità che si accendono una per una: comodità, abilità e tipi casuali, oggetti a terra, scambi, sfida "un solo tipo".
import { describe, expect, it } from "vitest";
import { scriviU16, scriviU32, u16, u32, uguali, type Byte } from "../src/core/binario.ts";
import { leggiCodice } from "../src/core/codice.ts";
import { apriNarc, type Narc } from "../src/core/narc.ts";
import { apriRom, idDi, leggiFile } from "../src/core/nds.ts";
import { arrivoDi, chiama, modello, trovaTutti, trovaUno } from "../src/core/thumb.ts";
import {
  applica, barreVeloci, corsaQuarta, corsaQuinta, LETTERE_PER_VOLTA, mnDimenticabili, mnDimenticabiliQuinta, mtInfinite, testiQuarta, testiQuinta,
} from "../src/dati/comodita.ts";
import { cercasfideConBox, compagnoConBox, tastoConBox } from "../src/dati/box-ovunque.ts";
import { cambiaNomiNellaFrase, CODICI_QUARTA, CODICI_QUINTA } from "../src/dati/dialoghi.ts";
import { leggiOggetti } from "../src/dati/oggetti.ts";
import { leggiEvoluzioni, leggiSpecie, LEGGENDARI } from "../src/dati/specie.ts";
import { leggiTestoQuarta } from "../src/dati/testo-quarta.ts";
import { traduciStatistiche } from "../src/dati/quarta.ts";
import { puntiQuarta } from "../src/giochi/comodita.ts";
import { oggettiDi, scambiDi } from "../src/giochi/luoghi-nascosti.ts";
import { PROFILI, TUTTI_I_PROFILI } from "../src/giochi/profili.ts";
import { PROFILI_QUARTA } from "../src/giochi/quarta.ts";
import { TESTI } from "../src/i18n/lingua.ts";
import { generaRom } from "../src/random/genera.ts";
import { mescolaIdentita, STATISTICHE_QUARTA, STATISTICHE_QUINTA, uovaRapide } from "../src/random/identita.ts";
import { mescolaOggetti, numeroMt } from "../src/random/oggetti.ts";
import { CAOS, codiceDa, COMODITA, EXTRA, giaCosi, NOMI_EXTRA, opzioniDa, PREDEFINITE, type Extra, type Opzioni } from "../src/random/opzioni.ts";
import { mancate, testoRiepilogo } from "../src/random/riepilogo.ts";
import * as cinque from "./dati-finti.ts";
import * as quattro from "./dati-quarta.ts";
import { fintoNarc } from "./finta-rom.ts";
import { esegui, type Partita } from "./storia-quarta.ts";

const opzioni = (altro: Partial<Opzioni>): Opzioni => ({ ...PREDEFINITE, seme: "NOVITA", ...altro });
const esadecimale = (testo: string) => Uint8Array.from(testo.trim().split(/\s+/).map((x) => parseInt(x, 16)));
const metti = (d: Uint8Array, pos: number, testo: string) => d.set(esadecimale(testo), pos);

describe("codice da condividere", () => {
  it("resta quello di sempre senza novità, e con le novità si rilegge uguale", () => {
    expect(codiceDa(opzioni({}))).toBe("P3.L2.E1.G0.W0.X0.A0.N0.R0.S0.NOVITA");
    const con = opzioni({ extra: ["mn", "testi", "oggetti"], tema: 10 });
    expect(codiceDa(con)).toBe("P3.L2.E1.G0.W0.X0.A0.N0.R0.S0.CMIO.T10.NOVITA");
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
    expect([...COMODITA, ...CAOS].sort()).toEqual([...NOMI_EXTRA].sort());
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
    expect(testiQuinta(d, 0x02004000)).toEqual([[41, new Uint8Array(4).fill(256 - LETTERE_PER_VOLTA)]]);
  });
  it("testi della quarta: riscrive le due funzioni e lascia stare il resto", () => {
    const d = codiceTesti();
    const ritocchi = testiQuarta(d, 0x29)!;
    expect(ritocchi.map(([pos]) => pos)).toEqual([0x40, 0x44, 0x100 + 12, 0x110]);
    const dopo = applica(d, ritocchi);
    expect(arrivoDi(dopo, 0x110)).toBe(0x44);
    expect(arrivoDi(dopo, 0x44 + 14)).toBe(0x200);
    d.set(chiama(0x180, 0x100), 0x180);
    d.set([0x60, 0x68, ...chiama(0x18a, 0x204)], 0x188);
    expect(testiQuarta(d, 0x29)).toBeNull(); // due modi diversi di copiare la finestra: non si sa quale usare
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
/** Velocità del testo a 0x40, disegno a 0x100, chi lo usa a 0x150, copia della finestra a 0x200. */
function codiceTesti(d: Byte = new Uint8Array(0x240)): Byte {
  metti(d, 0x40, "08 B5 00 F0 00 F8 00 28 01 D1 08 20 08 BD 01 28 01 D1 04 20 08 BD 01 20 08 BD");
  metti(d, 0x100, "10 B5 04 1C 20 7A 21 1C 00 F0 00 F8 02 28 F9 D0 10 BD 00 00");
  d.set(chiama(0x150, 0x100), 0x150);
  metti(d, 0x15c, "60 68");
  d.set(chiama(0x15e, 0x200), 0x15e);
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
  const tutto = opzioni({ extra: [...NOMI_EXTRA], regali: true, starter: "equilibrati" });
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
    expect(riepilogo.identita.length).toBe(493);

    for (const lingua of ["it", "en"] as const) {
      const { novita, riepilogo: scritte, tipi } = TESTI[lingua];
      const testo = testoRiepilogo(riepilogo, lingua);
      expect(testo).not.toMatch(/undefined|\{\w+\}/);
      for (const e of COMODITA) expect(testo).toContain(novita.voci[e].nome);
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
      const { riepilogo } = await generaRom(new Blob([cinque.romDiGioco(profilo)]), opzioni({ extra: tutto.extra }));
      expect(riepilogo.comodita).toEqual({ fatte: ["uova"], mancate: ["mn", "corsa", "testi", "box"] });
      expect(riepilogo.altri).toEqual({ scambi: { elenco: [], nomiVecchi: false }, oggetti: { quanti: 0, mt: [] } });
      expect(riepilogo.identita.length).toBe(649);
      expect(mancate(riepilogo)).toEqual(["mn", "corsa", "testi", "box", "scambi", "oggetti"]);
      const testo = testoRiepilogo(riepilogo);
      expect(testo).not.toMatch(/undefined|\{\w+\}/);
      expect(testo).toContain("In questa ROM non è stato possibile aggiungere: MN dimenticabili, ");
    }
  });
});

describe("sfida: un solo tipo", () => {
  it("ogni zona con dell'erba ha almeno un Pokémon di quel tipo", async () => {
    for (const tema of [10, 15]) {
      const { riepilogo } = await generaRom(new Blob([cinque.romDiGioco()]), opzioni({ tema }));
      const { atlante } = await generaRom(new Blob([cinque.romDiGioco()]), opzioni({ tema }));
      const tipi = (id: number) => atlante.tipi[id]!;
      const conTerra = riepilogo.zone.filter((z) => z.cambi.some((c) => !c.acqua));
      expect(conTerra.length).toBeGreaterThan(5);
      const giuste = conTerra.filter((z) => z.cambi.some((c) => !c.acqua && tipi(c.a).includes(tema)));
      expect(giuste.length / conTerra.length).toBeGreaterThan(0.95);
    }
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
