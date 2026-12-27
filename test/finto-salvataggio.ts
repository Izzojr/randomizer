// Salvataggi ricostruiti con le posizioni e i controlli di quelli veri, per provare la lettura senza averne uno.
import { scriviU16, scriviU32, type Byte } from "../src/core/binario.ts";
import { crcSalvataggio, PESO_SALVATAGGIO } from "../src/dati/salvataggio.ts";

export interface Finto { medaglie?: number; kanto?: number; ore?: number; minuti?: number; finita?: boolean }
const QUARTA: Record<string, [lungo: number, chiusura: number, allenatore: number, versione: number]> = {
  ADA: [0xc100, 0x14, 0x64, 0], APA: [0xc100, 0x14, 0x64, 0], CPU: [0xcf2c, 0x14, 0x68, 0], IPK: [0xf628, 0x10, 0x64, 7], IPG: [0xf628, 0x10, 0x64, 8],
};
const QUINTA: Record<string, [lungo: number, indice: number, medaglie: number, pesoMedaglie: number, pesoAllenatore: number, versione: number]> = {
  IRB: [0x24000, 0x8c, 0x21200, 0xec, 0x68, 21], IRA: [0x24000, 0x8c, 0x21200, 0xec, 0x68, 20],
  IRE: [0x26000, 0x94, 0x21100, 0xf0, 0xb0, 23], IRD: [0x26000, 0x94, 0x21100, 0xf0, 0xb0, 22],
};

/** Scrive una delle due copie; nella quarta generazione vale quella con il contatore più alto. */
export function scriviCopia(dati: Byte, gioco: string, quale: 0 | 1, contatore: number, { medaglie = 0, kanto = 0, ore = 0, minuti = 0, finita = false }: Finto) {
  const quarta = QUARTA[gioco];
  if (quarta) {
    const [lungo, chiusura, allenatore, versione] = quarta;
    const copia = dati.subarray(quale * 0x40000, quale * 0x40000 + lungo);
    copia.fill(0);
    copia.set([medaglie, 0, versione, finita ? 1 : 0, 0, kanto], allenatore + 0x1a);
    scriviU16(copia, allenatore + 0x22, ore);
    copia[allenatore + 0x24] = minuti;
    scriviU32(copia, lungo - 0x10, contatore);
    if (chiusura === 0x14) scriviU32(copia, lungo - 0x14, contatore);
    scriviU32(copia, lungo - 0xc, lungo);
    scriviU32(copia, lungo - 8, 0x20060623);
    scriviU16(copia, lungo - 2, crcSalvataggio(copia.subarray(0, -chiusura)));
    return;
  }
  const [lungo, indice, blocco, pesoMedaglie, pesoAllenatore, versione] = QUINTA[gioco]!;
  const copia = dati.subarray(quale * lungo, (quale + 1) * lungo);
  copia.fill(0);
  copia[0x1941f] = versione;
  scriviU16(copia, 0x19424, ore);
  copia[0x19426] = minuti;
  copia[blocco + 4] = medaglie;
  if (finita) scriviU32(copia, 0x1d93c, 800_000_000);
  for (const [inizio, peso] of [[0x19400, pesoAllenatore], [0x1d900, 0x5c], [blocco, pesoMedaglie]] as const) {
    scriviU16(copia, inizio + peso + 2, crcSalvataggio(copia.subarray(inizio, inizio + peso)));
  }
  scriviU16(copia, lungo - 0x100 + indice + 0xe, crcSalvataggio(copia.subarray(lungo - 0x100, lungo - 0x100 + indice)));
}

export function salvataggioFinto(gioco: string, cosa: Finto): Byte {
  const dati = new Uint8Array(PESO_SALVATAGGIO).fill(0xff);
  scriviCopia(dati, gioco, 1, 1, {});
  scriviCopia(dati, gioco, 0, 2, cosa);
  return dati;
}
