// Medaglie, tempo di gioco e fine della storia, letti da un salvataggio. Non si scrive e non si guarda altro.
// Posizioni e controlli da PKHeX di kwsch (GPL-3.0), confrontati con pokebw2 di fuddlesworth (GPL-3.0).
import { u16, u32 } from "../core/binario.ts";

export interface Avanzamento {
  /** Prime tre lettere dei giochi a cui può appartenere: Diamante e Perla non si distinguono. */
  giochi: readonly string[];
  /** Chi ha consegnato le medaglie, con i nomi delle tappe nei profili. */
  medaglie: string[];
  ore: number;
  minuti: number;
  /** La squadra è entrata nella Sala d'Onore. */
  finita: boolean;
}

/** Un salvataggio pesa 512 KB; DeSmuME aggiunge in fondo poche righe sue. */
export const PESO_SALVATAGGIO = 0x80000;
export const PESO_MASSIMO = PESO_SALVATAGGIO + 0x1000;

const SINNOH = ["Pedro", "Gardenia", "Marzia", "Omar", "Fannie", "Ferruccio", "Bianca", "Corrado"];
const JOHTO = ["Valerio", "Raffaello", "Chiara", "Angelo", "Furio", "Jasmine", "Alfredo", "Sandra"];
const KANTO = ["Brock", "Misty", "Lt. Surge", "Erika", "Nina", "Sabrina", "Blaine", "Blu"];
const UNIMA = ["Spighetto, Chicco e Maisello", "Aloé", "Artemisio", "Camelia", "Rafan", "Anemone", "Silvestro", "Aristide e Iris"];
const UNIMA_2 = ["Komor", "Velia", "Artemisio", "Camelia", "Rafan", "Anemone", "Aristide", "Ciprian"];

/** Il gioco scrive nel salvataggio la propria versione; Diamante, Perla e Platino no. */
const VERSIONI: Record<number, string> = { 7: "IPK", 8: "IPG", 20: "IRA", 21: "IRB", 22: "IRD", 23: "IRE" };

/** CRC-16 CCITT, quello che chiude ogni blocco. */
export function crcSalvataggio(dati: Uint8Array): number {
  let crc = 0xffff;
  for (const byte of dati) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i++) crc = (crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1) & 0xffff;
  }
  return crc;
}
const conquistate = (nomi: readonly string[], bit: number) => nomi.filter((_, i) => bit & (1 << i));

// Quarta generazione: due copie, usate a turno. Vale quella integra con il contatore più alto.
const COPIE_QUARTA = [0, 0x40000];
const QUARTA = [
  { giochi: ["ADA", "APA"], lungo: 0xc100, chiusura: 0x14, allenatore: 0x64 },
  { giochi: ["CPU"], lungo: 0xcf2c, chiusura: 0x14, allenatore: 0x68 },
  { giochi: ["IPK", "IPG"], lungo: 0xf628, chiusura: 0x10, allenatore: 0x64 },
] as const;

function leggiQuarta(dati: Uint8Array): Avanzamento | null {
  for (const { giochi, lungo, chiusura, allenatore } of QUARTA) {
    const copie = COPIE_QUARTA.map((inizio) => dati.subarray(inizio, inizio + lungo)).filter((copia) => (
      copia.length === lungo && u32(copia, lungo - 0xc) === lungo && crcSalvataggio(copia.subarray(0, -chiusura)) === u16(copia, lungo - 2)));
    // Il contatore occupa i primi quattro byte della chiusura; in Diamante, Perla e Platino ne segue un secondo.
    const [ultima] = copie.sort((a, b) => u32(b, lungo - chiusura) - u32(a, lungo - chiusura) || u32(b, lungo - 0x10) - u32(a, lungo - 0x10));
    if (!ultima) continue;
    const t = ultima.subarray(allenatore);
    const johto = chiusura === 0x10;
    const versione = VERSIONI[t[0x1c]!];
    return {
      giochi: johto && versione ? [versione] : giochi,
      medaglie: johto ? [...conquistate(JOHTO, t[0x1a]!), ...conquistate(KANTO, t[0x1f]!)] : conquistate(SINNOH, t[0x1a]!),
      ore: u16(t, 0x22), minuti: t[0x24]!, finita: (t[0x1d]! & 1) === 1,
    };
  }
  return null;
}

// Quinta generazione: due copie uguali, la seconda di riserva. Ogni blocco ha il suo controllo, due byte dopo la fine.
const ALLENATORE = 0x19400;
const AVVENTURA = 0x1d900;
const QUINTA = [
  { giochi: ["IRB", "IRA"], lungo: 0x24000, indice: 0x8c, medaglie: 0x21200, blocchi: [[ALLENATORE, 0x68], [AVVENTURA, 0x5c], [0x21200, 0xec]], nomi: UNIMA },
  { giochi: ["IRE", "IRD"], lungo: 0x26000, indice: 0x94, medaglie: 0x21100, blocchi: [[ALLENATORE, 0xb0], [AVVENTURA, 0x5c], [0x21100, 0xf0]], nomi: UNIMA_2 },
] as const;

function leggiQuinta(dati: Uint8Array): Avanzamento | null {
  for (const { giochi, lungo, indice, medaglie, blocchi, nomi } of QUINTA) {
    const integro = (copia: Uint8Array, inizio: number, peso: number, controllo: number) => (
      crcSalvataggio(copia.subarray(inizio, inizio + peso)) === u16(copia, controllo));
    const buona = [0, lungo].map((inizio) => dati.subarray(inizio, inizio + lungo)).find((copia) => (
      copia.length === lungo && integro(copia, lungo - 0x100, indice, lungo - 0x100 + indice + 0xe)
      && blocchi.every(([inizio, peso]) => integro(copia, inizio, peso, inizio + peso + 2))));
    if (!buona) continue;
    const versione = VERSIONI[buona[ALLENATORE + 0x1f]!];
    return {
      giochi: versione ? [versione] : giochi,
      medaglie: conquistate(nomi, buona[medaglie + 4]!),
      ore: u16(buona, ALLENATORE + 0x24), minuti: buona[ALLENATORE + 0x26]!,
      // La data in cui la squadra è entrata nella Sala d'Onore: zero se non è ancora successo.
      finita: u32(buona, AVVENTURA + 0x3c) !== 0 || u32(buona, AVVENTURA + 0x40) !== 0,
    };
  }
  return null;
}

/** Null se il file non contiene un salvataggio integro di uno dei nove giochi. */
export const leggiSalvataggio = (dati: Uint8Array): Avanzamento | null => leggiQuarta(dati) ?? leggiQuinta(dati);
