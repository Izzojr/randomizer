import { describe, expect, it } from "vitest";
import { crc16, u32, uguali, type Byte } from "../src/core/binario.ts";
import { ispeziona } from "../src/core/ispezione.ts";
import { apriNarc, salvaNarc } from "../src/core/narc.ts";
import { apriRom, idDi, leggiFile } from "../src/core/nds.ts";
import { costruisciRom, margine, puoCrescere } from "../src/core/patch.ts";
import { PROFILI } from "../src/giochi/profili.ts";
import { byte, fintaRom, fintoNarc, type Opzioni } from "./finta-rom.ts";

const FILE = {
  "skb.narc": byte(100, 1),
  "a/0/0/2": byte(700, 2),
  "a/0/0/3": byte(5, 3),
  "a/1/2/7": byte(0x200, 4),
};
const overlay = [byte(50, 9), byte(60, 8)];
const apri = (opzioni: Opzioni = {}) =>
  apriRom(new Blob([fintaRom(FILE, { overlay, ...opzioni })]));
const tutto = async (b: Blob): Promise<Byte> => new Uint8Array(await b.arrayBuffer());
const errore = (codice: string) => expect.objectContaining({ codice });

/** Ogni file tranne quelli indicati deve essere rimasto com'era. */
async function altriIntatti(prima: Blob, dopo: Blob, esclusi: number[]) {
  const a = await apriRom(prima);
  const b = await apriRom(dopo);
  expect(b.percorsi).toEqual(a.percorsi);
  for (let id = 0; id < a.fat.length; id++) {
    if (!esclusi.includes(id)) expect(await leggiFile(b, id)).toEqual(await leggiFile(a, id));
  }
  return b;
}

describe("lettura ROM", () => {
  it("calcola il CRC-16 standard", () => {
    expect(crc16(new TextEncoder().encode("123456789"))).toBe(0x4b37);
  });

  it("legge intestazione, percorsi e contenuti, contando prima gli overlay", async () => {
    const rom = await apri();
    expect(rom.codice).toBe("IREI");
    expect(rom.titolo).toBe("POKEMON FINT");
    expect(rom.crcValido).toBe(true);
    expect(rom.percorsi.size).toBe(4);
    expect(idDi(rom, "skb.narc")).toBe(2);
    for (const [percorso, dati] of Object.entries(FILE)) {
      expect(await leggiFile(rom, idDi(rom, percorso))).toEqual(dati);
    }
    expect(await leggiFile(rom, 1)).toEqual(overlay[1]);
  });

  it("rifiuta file che non sono ROM e ROM troncate", async () => {
    await expect(apriRom(new Blob([byte(10, 0)]))).rejects.toEqual(errore("rom_non_valida"));
    await expect(apriRom(new Blob([byte(0x8000, 0x50)]))).rejects.toEqual(errore("rom_non_valida"));
    const intera = fintaRom(FILE, { coda: 0 });
    await expect(apriRom(new Blob([intera.slice(0, 0x4600)]))).rejects.toEqual(errore("rom_troncata"));
  });

  it("segnala un percorso assente", async () => {
    const rom = await apri();
    expect(() => idDi(rom, "a/9/9/9")).toThrow(errore("file_mancante"));
  });
});

describe("NARC", () => {
  const file = [byte(4, 1), byte(7, 2), byte(0, 0), byte(9, 3)];

  it("si riscrive identico anche con riempimento insolito", () => {
    for (const coda of [0, 12]) {
      const dati = fintoNarc(file, coda);
      expect(apriNarc(dati).file).toEqual(file);
      expect(salvaNarc(apriNarc(dati))).toEqual(dati);
    }
  });

  it("accetta modifiche con e senza cambio di dimensione", () => {
    for (const nuovo of [byte(7, 5), byte(30, 5), byte(1, 5)]) {
      const originale = fintoNarc(file);
      const narc = apriNarc(originale);
      narc.file[1] = nuovo;
      const letto = apriNarc(salvaNarc(narc));
      expect(letto.file).toEqual([file[0], nuovo, file[2], file[3]]);
      expect(originale).toEqual(fintoNarc(file));
    }
  });

  it("rifiuta archivi rovinati", () => {
    const dati = fintoNarc(file);
    expect(() => apriNarc(dati.slice(0, -4))).toThrow(errore("narc_non_valido"));
    expect(() => apriNarc(byte(64, 0))).toThrow(errore("narc_non_valido"));
  });
});

describe("costruzione ROM", () => {
  it("senza modifiche effettive il risultato è identico", async () => {
    const rom = await apri();
    const prima = await tutto(rom.blob);
    expect(uguali(await tutto(await costruisciRom(rom, new Map())), prima)).toBe(true);
    const uguale = new Map([[3, await leggiFile(rom, 3)]]);
    expect(uguali(await tutto(await costruisciRom(rom, uguale)), prima)).toBe(true);
  });

  it("a parità di dimensione cambia solo i byte del file", async () => {
    const rom = await apri();
    const id = idDi(rom, "a/0/0/2");
    const nuova = await costruisciRom(rom, new Map([[id, byte(700, 0xaa)]]));
    const attesa = await tutto(rom.blob);
    attesa.fill(0xaa, rom.fat[id]!.inizio, rom.fat[id]!.fine);
    expect(uguali(await tutto(nuova), attesa)).toBe(true);
  });

  it("sposta in fondo i file cresciuti e lascia intatti gli altri", async () => {
    const rom = await apri();
    const [a, b, c] = ["a/0/0/2", "a/0/0/3", "skb.narc"].map((p) => idDi(rom, p)) as [number, number, number];
    const nuova = await costruisciRom(
      rom, new Map([[a, byte(900, 0xaa)], [b, byte(1000, 0xbb)], [c, byte(10, 0xcc)]]),
    );
    expect(nuova.size).toBe(rom.blob.size);
    const letta = await altriIntatti(rom.blob, nuova, [a, b, c]);
    expect(await leggiFile(letta, a)).toEqual(byte(900, 0xaa));
    expect(await leggiFile(letta, b)).toEqual(byte(1000, 0xbb));
    expect(await leggiFile(letta, c)).toEqual(byte(10, 0xcc));
    expect(letta.crcValido).toBe(true);
    expect(u32(letta.intestazione, 0x80)).toBe(Math.max(...letta.fat.map((f) => f.fine)));
  });

  it("allunga una ROM accorciata", async () => {
    const rom = await apri({ coda: 0 });
    const nuova = await costruisciRom(rom, new Map([[2, byte(5000, 0xaa)]]));
    const letta = await altriIntatti(rom.blob, nuova, [2]);
    expect(await leggiFile(letta, 2)).toEqual(byte(5000, 0xaa));
  });

  it("non sovrascrive l'area DSi", async () => {
    const fineDsi = 0x8000;
    const rom = await apri({ fineDsi });
    const nuova = await costruisciRom(rom, new Map([[2, byte(5000, 0xaa)]]));
    expect((await apriRom(nuova)).fat[2]!.inizio).toBeGreaterThanOrEqual(fineDsi);
  });

  it("non mette mai file nell'area DSi, illeggibile in modalità DS", async () => {
    const inizioDsi = 0x80000;
    const rom = await apri({ inizioDsi, fineDsi: inizioDsi + 0x1000, capienza: 4 });
    const letta = await apriRom(await costruisciRom(rom, new Map([[2, byte(5000, 0xaa)]])));
    expect(letta.fat[2]!.fine).toBeLessThanOrEqual(inizioDsi);
    expect(await leggiFile(letta, 2)).toEqual(byte(5000, 0xaa));
    // Oltre c'è altro spazio vuoto, ma non si può usare.
    await expect(costruisciRom(rom, new Map([[2, byte(0x7f000, 1)]])))
      .rejects.toEqual(errore("spazio_esaurito"));
  });

  it("allunga sul posto se basta il riempimento", async () => {
    const rom = await apri();
    const id = idDi(rom, "a/0/0/2");
    const { inizio, fine } = rom.fat[id]!;
    const nuova = await costruisciRom(rom, new Map([[id, byte(fine - inizio + 4, 0xaa)]]));
    const letta = await altriIntatti(rom.blob, nuova, [id]);
    expect(letta.fat[id]).toEqual({ inizio, fine: fine + 4 });
  });

  it("fa posto a un archivio grande spostando in fondo il piccolo file che lo segue", async () => {
    // Come gli script di Nero: 447 KB, un archivio da 9 KB subito dopo e troppo poco spazio in fondo prima dell'area DSi.
    const [grande, piccolo] = [447336, 8876];
    const file = { "a/0/5/6": byte(700, 1), "a/0/5/7": byte(grande, 2), "a/0/5/8": byte(piccolo, 3), "a/0/5/9": byte(900, 4) };
    const con = (vicino: number) => apriRom(new Blob([fintaRom({ ...file, "a/0/5/8": byte(vicino, 3) }, { inizioDsi: 0x100000, fineDsi: 0x101000, capienza: 4 })]));
    const rom = await con(piccolo);
    const [id, vicino, dopo] = ["a/0/5/7", "a/0/5/8", "a/0/5/9"].map((p) => idDi(rom, p)) as [number, number, number];
    for (const cresce of [600, 9000]) {
      expect(await puoCrescere(rom, id, grande + cresce)).toBe(true);
      const nuova = await costruisciRom(rom, new Map([[id, byte(grande + cresce, 5)], [dopo, byte(900, 6)]]));
      const letta = await altriIntatti(rom.blob, nuova, [id, vicino, dopo]);
      expect(letta.fat[id]).toEqual({ inizio: rom.fat[id]!.inizio, fine: rom.fat[id]!.fine + cresce });
      expect(await leggiFile(letta, id)).toEqual(byte(grande + cresce, 5));
      expect(await leggiFile(letta, vicino)).toEqual(byte(piccolo, 3));
      expect(letta.fat[vicino]!.inizio).toBeGreaterThanOrEqual(rom.fat[dopo]!.fine);
      expect(letta.fat[vicino]!.fine).toBeLessThanOrEqual(0x100000);
      expect(letta.fat[dopo]).toEqual(rom.fat[dopo]);
      expect(await margine(letta, letta.fat[id]!.fine)).toBeGreaterThan(0); // il resto è di nuovo vuoto
      expect(letta.crcValido).toBe(true);
    }
    // Se cambia anche il vicino, in fondo va la versione nuova.
    const insieme = await apriRom(await costruisciRom(rom, new Map([[id, byte(grande + 600, 5)], [vicino, byte(piccolo + 40, 7)]])));
    expect(await leggiFile(insieme, vicino)).toEqual(byte(piccolo + 40, 7));
    // Oltre il posto del vicino, o con un vicino grande, non si può.
    expect(await puoCrescere(rom, id, grande + 10000)).toBe(false);
    expect(await puoCrescere(await con(0x9000), id, grande + 600)).toBe(false);
  });

  it("si ferma se lo spazio finale è occupato o finito", async () => {
    const piena = fintaRom(FILE, { overlay });
    piena.fill(0x77, piena.length - 0x3000);
    const occupata = await apriRom(new Blob([piena]));
    await expect(costruisciRom(occupata, new Map([[2, byte(0x3000, 1)]])))
      .rejects.toEqual(errore("spazio_esaurito"));
    await expect(costruisciRom(await apri(), new Map([[2, byte(0x20000, 1)]])))
      .rejects.toEqual(errore("spazio_esaurito"));
  });
});

describe("riconoscimento", () => {
  it.each(PROFILI)("riconosce $nome e controlla gli archivi", async (profilo) => {
    const file = Object.fromEntries(
      Object.values(profilo.archivi).map((p, i) => [p, fintoNarc([byte(i + 1, i)])]),
    );
    const esito = await ispeziona(new Blob([fintaRom(file, { codice: profilo.codice })]));
    expect(esito.profilo).toBe(profilo);
    expect(esito.archivi.every((a) => a.numeroFile === 1)).toBe(true);
  });

  it("rifiuta giochi sconosciuti", async () => {
    await expect(ispeziona(new Blob([fintaRom(FILE, { codice: "ABCD" })])))
      .rejects.toEqual(errore("gioco_sconosciuto"));
  });
});
