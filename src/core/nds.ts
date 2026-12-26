import { ascii, crc16, leggi, u16, u32, type Byte } from "./binario.ts";
import { ErroreRom } from "./errori.ts";

export const DIM_INTESTAZIONE = 0x200;
const FINE_CRC_INTESTAZIONE = 0x15e;

export interface Intervallo {
  inizio: number;
  fine: number;
}

export interface Rom {
  /** Contenuto originale: non viene mai caricato per intero in memoria. */
  blob: Blob;
  intestazione: Byte;
  titolo: string;
  /** Codice di quattro lettere; l'ultima indica la lingua ("I" = italiano). */
  codice: string;
  /** L'intestazione ha un CRC corretto. */
  crcValido: boolean;
  fatInizio: number;
  /** Intervallo di ogni file, indicizzato per ID. */
  fat: Intervallo[];
  /** Percorso -> ID. Gli overlay non hanno percorso, quindi non compaiono qui. */
  percorsi: Map<string, number>;
}

export async function apriRom(blob: Blob): Promise<Rom> {
  if (blob.size < DIM_INTESTAZIONE) {
    throw new ErroreRom("rom_non_valida", "File più piccolo di un'intestazione NDS.");
  }
  const intestazione = await leggi(blob, 0, DIM_INTESTAZIONE);
  const fntInizio = u32(intestazione, 0x40);
  const fntDim = u32(intestazione, 0x44);
  const fatInizio = u32(intestazione, 0x48);
  const fatDim = u32(intestazione, 0x4c);

  if (fntInizio < DIM_INTESTAZIONE || fatInizio < DIM_INTESTAZIONE || fntDim < 8 ||
      fatDim === 0 || fatDim % 8 !== 0 || fatDim / 8 > 0xf000 || fntDim > 0x1000000) {
    throw new ErroreRom("rom_non_valida", "Tabelle FNT/FAT assenti o incoerenti.");
  }
  if (fntInizio + fntDim > blob.size || fatInizio + fatDim > blob.size) {
    throw new ErroreRom("rom_troncata", "Le tabelle FNT/FAT superano la fine del file.");
  }

  const fnt = await leggi(blob, fntInizio, fntInizio + fntDim);
  const datiFat = await leggi(blob, fatInizio, fatInizio + fatDim);
  const fat: Intervallo[] = [];
  for (let pos = 0; pos < datiFat.length; pos += 8) {
    const inizio = u32(datiFat, pos);
    const fine = u32(datiFat, pos + 4);
    if (inizio > fine) {
      throw new ErroreRom("rom_non_valida", `Intervallo FAT non valido per il file ${pos / 8}.`);
    }
    if (fine > blob.size) {
      throw new ErroreRom("rom_troncata", `Il file ${pos / 8} supera la fine della ROM.`);
    }
    fat.push({ inizio, fine });
  }

  return {
    blob,
    intestazione,
    titolo: ascii(intestazione, 0, 12).replace(/\0.*$/s, ""),
    codice: ascii(intestazione, 0x0c, 0x10),
    crcValido:
      crc16(intestazione.subarray(0, FINE_CRC_INTESTAZIONE)) ===
      u16(intestazione, FINE_CRC_INTESTAZIONE),
    fatInizio,
    fat,
    percorsi: leggiPercorsi(fnt, fat.length),
  };
}

function leggiPercorsi(fnt: Byte, numeroFile: number): Map<string, number> {
  const percorsi = new Map<string, number>();
  const visitate = new Set<number>();
  const nonValida = (motivo: string) => new ErroreRom("rom_non_valida", `FNT: ${motivo}.`);

  const visita = (cartella: number, prefisso: string) => {
    if (visitate.has(cartella)) throw nonValida("cartella ripetuta");
    visitate.add(cartella);
    const voce = (cartella - 0xf000) * 8;
    if (voce < 0 || voce + 8 > fnt.length) throw nonValida("cartella fuori tabella");

    let pos = u32(fnt, voce);
    let id = u16(fnt, voce + 4);
    for (;;) {
      const tipo = fnt[pos++];
      if (tipo === undefined) throw nonValida("elenco non terminato");
      if (tipo === 0) return;
      const fineNome = pos + (tipo & 0x7f);
      const isCartella = (tipo & 0x80) !== 0;
      if (fineNome === pos || fineNome + (isCartella ? 2 : 0) > fnt.length) {
        throw nonValida("nome non valido");
      }
      const percorso = prefisso + ascii(fnt, pos, fineNome);
      pos = fineNome;
      if (isCartella) {
        visita(u16(fnt, pos), `${percorso}/`);
        pos += 2;
      } else {
        if (id >= numeroFile) throw nonValida("ID assente nella FAT");
        percorsi.set(percorso, id++);
      }
    }
  };

  visita(0xf000, "");
  return percorsi;
}

export function idDi(rom: Rom, percorso: string): number {
  const id = rom.percorsi.get(percorso);
  if (id === undefined) throw new ErroreRom("file_mancante", `File assente: ${percorso}`);
  return id;
}

export async function leggiFile(rom: Rom, id: number): Promise<Byte> {
  const intervallo = rom.fat[id];
  if (!intervallo) throw new ErroreRom("file_mancante", `ID assente: ${id}`);
  return leggi(rom.blob, intervallo.inizio, intervallo.fine);
}

/** Ricalcola il CRC dopo una modifica all'intestazione. */
export function aggiornaCrc(intestazione: Byte): void {
  const crc = crc16(intestazione.subarray(0, FINE_CRC_INTESTAZIONE));
  new DataView(intestazione.buffer, intestazione.byteOffset).setUint16(
    FINE_CRC_INTESTAZIONE, crc, true,
  );
}
