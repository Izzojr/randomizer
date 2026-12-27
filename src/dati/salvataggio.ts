// Medaglie, tempo di gioco, fine della storia e Pokémon catturati, letti da un salvataggio. Non si scrive mai.
// Posizioni e controlli da PKHeX di kwsch (GPL-3.0), confrontati con pokebw2 di fuddlesworth (GPL-3.0).
import { u16, u32 } from "../core/binario.ts";
import { apriPokemon, IN_SQUADRA, nomeQuinta, NEL_BOX, type Posseduto } from "./pokemon-salvato.ts";
import { nomeQuarta } from "./testo-quarta.ts";

export interface Avanzamento {
  /** Prime tre lettere dei giochi a cui può appartenere: Diamante e Perla non si distinguono. */
  giochi: readonly string[];
  /** Chi ha consegnato le medaglie, con i nomi delle tappe nei profili. */
  medaglie: string[];
  ore: number;
  minuti: number;
  /** La squadra è entrata nella Sala d'Onore. */
  finita: boolean;
  /** Chi gioca: il numero, visibile e segreto insieme, cambia a ogni partita nuova. */
  allenatore: { numero: number; nome: string };
  /** Squadra e Box, nell'ordine del gioco. Le uova non ci sono. */
  pokemon: Posseduto[];
}

/** Un salvataggio pesa 512 KB; DeSmuME aggiunge in fondo poche righe sue. */
export const PESO_SALVATAGGIO = 0x80000;
export const PESO_MASSIMO = PESO_SALVATAGGIO + 0x1000;

const SINNOH = ["Pedro", "Gardenia", "Marzia", "Omar", "Fannie", "Ferruccio", "Bianca", "Corrado"];
const JOHTO = ["Valerio", "Raffaello", "Chiara", "Angelo", "Furio", "Jasmine", "Alfredo", "Sandra"];
const KANTO = ["Brock", "Misty", "Lt. Surge", "Erika", "Nina", "Sabrina", "Blaine", "Blu"];
const UNIMA = ["Spighetto, Chicco e Maisello", "Aloé", "Artemisio", "Camelia", "Rafan", "Anemone", "Silvestro", "Aristide e Iris"];
const UNIMA_2 = ["Komor", "Velia", "Artemisio", "Camelia", "Rafan", "Anemone", "Aristide", "Ciprian"];

/** Chi dà le otto medaglie di quel gioco, con i nomi delle tappe. L'ordine del viaggio è quello dei profili. */
export function capipalestra(gioco: string): readonly string[] {
  const versione = gioco.slice(0, 3);
  return /^IP/.test(versione) ? JOHTO : /^(ADA|APA|CPU)/.test(versione) ? SINNOH : /^IR[AB]/.test(versione) ? UNIMA : UNIMA_2;
}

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
  { giochi: ["ADA", "APA"], lungo: 0xc100, chiusura: 0x14, allenatore: 0x64, squadra: 0x98, box: { inizio: 0xc100, lungo: 0x121e0, primo: 4, passo: 0xff0 } },
  { giochi: ["CPU"], lungo: 0xcf2c, chiusura: 0x14, allenatore: 0x68, squadra: 0xa0, box: { inizio: 0xcf2c, lungo: 0x121e4, primo: 4, passo: 0xff0 } },
  { giochi: ["IPK", "IPG"], lungo: 0xf628, chiusura: 0x10, allenatore: 0x64, squadra: 0x98, box: { inizio: 0xf700, lungo: 0x12310, primo: 0, passo: 0x1000 } },
] as const;
const [BOX_QUARTA, BOX_QUINTA, POSTI_BOX] = [18, 24, 30];
const PESO_IN_SQUADRA = { 4: 236, 5: 220 } as const;

/** L'ultima copia integra di un pezzo del salvataggio: dati generali e Box si salvano ognuno per conto suo. */
function ultimaCopia(dati: Uint8Array, inizio: number, lungo: number, chiusura: number): Uint8Array | undefined {
  const copie = COPIE_QUARTA.map((copia) => dati.subarray(copia + inizio, copia + inizio + lungo)).filter((copia) => (
    copia.length === lungo && u32(copia, lungo - 0xc) === lungo && crcSalvataggio(copia.subarray(0, -chiusura)) === u16(copia, lungo - 2)));
  // Il contatore occupa i primi quattro byte della chiusura; in Diamante, Perla e Platino ne segue un secondo.
  return copie.sort((a, b) => u32(b, lungo - chiusura) - u32(a, lungo - chiusura) || u32(b, lungo - 0x10) - u32(a, lungo - 0x10))[0];
}

/** Squadra e Box; ogni Pokémon ha il suo controllo, quindi i posti vuoti o rovinati si saltano. */
function pokemonIn(
  generazione: 4 | 5, squadra: Uint8Array, quanti: number, box: { dati: Uint8Array; quanti: number; primo: number; passo: number } | null,
): Posseduto[] {
  const trovati: (Posseduto | null)[] = [];
  const peso = PESO_IN_SQUADRA[generazione];
  for (let i = 0; i < Math.min(6, quanti); i++) trovati.push(apriPokemon(squadra.subarray(i * peso, (i + 1) * peso), generazione, IN_SQUADRA));
  for (let b = 0; box && b < box.quanti; b++) {
    for (let i = 0; i < POSTI_BOX; i++) {
      const pos = box.primo + b * box.passo + i * NEL_BOX;
      trovati.push(apriPokemon(box.dati.subarray(pos, pos + NEL_BOX), generazione, NEL_BOX));
    }
  }
  return trovati.filter((p) => p !== null);
}

function leggiQuarta(dati: Uint8Array): Avanzamento | null {
  for (const { giochi, lungo, chiusura, allenatore, squadra, box } of QUARTA) {
    const ultima = ultimaCopia(dati, 0, lungo, chiusura);
    if (!ultima) continue;
    const depositati = ultimaCopia(dati, box.inizio, box.lungo, chiusura);
    const t = ultima.subarray(allenatore);
    const johto = chiusura === 0x10;
    const versione = VERSIONI[t[0x1c]!];
    return {
      giochi: johto && versione ? [versione] : giochi,
      medaglie: johto ? [...conquistate(JOHTO, t[0x1a]!), ...conquistate(KANTO, t[0x1f]!)] : conquistate(SINNOH, t[0x1a]!),
      ore: u16(t, 0x22), minuti: t[0x24]!, finita: (t[0x1d]! & 1) === 1,
      allenatore: { numero: u32(t, 0x10), nome: nomeQuarta(t.subarray(0, 16)) },
      pokemon: pokemonIn(4, ultima.subarray(squadra), ultima[squadra - 4]!, depositati ? { ...box, dati: depositati, quanti: BOX_QUARTA } : null),
    };
  }
  return null;
}

// Quinta generazione: due copie uguali, la seconda di riserva. Ogni blocco ha il suo controllo, due byte dopo la fine.
const ALLENATORE = 0x19400;
/** Quanti Pokémon ci sono in squadra, e il primo dopo quattro byte. */
const SQUADRA = 0x18e04;
const BOX = { primo: 0x400, passo: 0x1000, quanti: BOX_QUINTA };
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
      allenatore: { numero: u32(buona, ALLENATORE + 0x14), nome: nomeQuinta(buona.subarray(ALLENATORE + 4, ALLENATORE + 20)) },
      pokemon: pokemonIn(5, buona.subarray(SQUADRA + 4), buona[SQUADRA]!, { ...BOX, dati: buona }),
    };
  }
  return null;
}

/** Null se il file non contiene un salvataggio integro di uno dei nove giochi. */
export const leggiSalvataggio = (dati: Uint8Array): Avanzamento | null => leggiQuarta(dati) ?? leggiQuinta(dati);
