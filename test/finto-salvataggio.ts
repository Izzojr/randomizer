// Salvataggi ricostruiti con le posizioni e i controlli di quelli veri, per provare la lettura senza averne uno.
import { scriviU16, scriviU32, type Byte } from "../src/core/binario.ts";
import { cifraPokemon, controlloPokemon, ordineDi } from "../src/dati/pokemon-salvato.ts";
import { crcSalvataggio, PESO_SALVATAGGIO } from "../src/dati/salvataggio.ts";
import { codificaQuarta } from "../src/dati/testo-quarta.ts";

/** Un Pokémon da mettere nel salvataggio; `box`: numero del Box, assente per chi è in squadra. */
export interface PokemonFinto {
  id: number; specie: number; livello?: number; luogo?: number; preso?: number; nome?: string; uovo?: boolean; daUovo?: boolean; box?: number;
}
export interface Finto {
  medaglie?: number; kanto?: number; ore?: number; minuti?: number; finita?: boolean;
  allenatore?: number; nome?: string; pokemon?: PokemonFinto[];
}

/** Cifrato e mischiato come nel gioco: 136 byte nel Box, di più in squadra. */
export function pokemonFinto(p: PokemonFinto, generazione: 4 | 5, peso: number): Byte {
  const chiaro = new Uint8Array(136);
  scriviU32(chiaro, 0, p.id);
  scriviU16(chiaro, 0x08, p.specie);
  const scriviNome = (testo: string) => (generazione === 4 ? codificaQuarta(testo, [], 1) : [...[...testo].map((c) => c.charCodeAt(0)), 0xffff])
    .forEach((c, i) => scriviU16(chiaro, 0x48 + i * 2, c));
  scriviNome(p.nome ?? "SPECIE");
  scriviU32(chiaro, 0x38, ((p.nome ? 0x80000000 : 0) + (p.uovo ? 0x40000000 : 0) + 0x1234567) >>> 0);
  scriviU16(chiaro, 0x80, p.luogo ?? 0);
  if (p.daUovo) scriviU16(chiaro, 0x7e, 2000);
  chiaro[0x84] = (p.preso ?? 5) | 0x80;
  const controllo = controlloPokemon(chiaro.subarray(8));
  scriviU16(chiaro, 6, controllo);
  const mischiato = new Uint8Array(128);
  [...ordineDi(p.id)].forEach((da, a) => mischiato.set(chiaro.subarray(8 + a * 32, 40 + a * 32), Number(da) * 32));
  const tutto = new Uint8Array(peso);
  tutto.set(chiaro.subarray(0, 8));
  tutto.set(cifraPokemon(mischiato, controllo), 8);
  if (peso > 136) {
    const lotta = new Uint8Array(peso - 136);
    lotta[4] = p.livello ?? 5;
    tutto.set(cifraPokemon(lotta, p.id), 136);
  }
  return tutto;
}
const BOX_QUARTA: Record<string, [squadra: number, inizio: number, lungo: number, primo: number, passo: number]> = {
  ADA: [0x98, 0xc100, 0x121e0, 4, 0xff0], APA: [0x98, 0xc100, 0x121e0, 4, 0xff0], CPU: [0xa0, 0xcf2c, 0x121e4, 4, 0xff0],
  IPK: [0x98, 0xf700, 0x12310, 0, 0x1000], IPG: [0x98, 0xf700, 0x12310, 0, 0x1000],
};
/** Mette squadra e Box nei loro posti. */
function sistema(pokemon: readonly PokemonFinto[], generazione: 4 | 5, squadra: Byte, box: Byte, primo: number, passo: number) {
  const peso = generazione === 4 ? 236 : 220;
  const quanti = new Map<number | undefined, number>();
  for (const p of pokemon) {
    const posto = quanti.get(p.box) ?? 0;
    quanti.set(p.box, posto + 1);
    if (p.box === undefined) squadra.set(pokemonFinto(p, generazione, peso), 4 + posto * peso);
    else box.set(pokemonFinto(p, generazione, 136), primo + p.box * passo + posto * 136);
  }
  squadra[0] = quanti.get(undefined) ?? 0;
}
const QUARTA: Record<string, [lungo: number, chiusura: number, allenatore: number, versione: number]> = {
  ADA: [0xc100, 0x14, 0x64, 0], APA: [0xc100, 0x14, 0x64, 0], CPU: [0xcf2c, 0x14, 0x68, 0], IPK: [0xf628, 0x10, 0x64, 7], IPG: [0xf628, 0x10, 0x64, 8],
};
const QUINTA: Record<string, [lungo: number, indice: number, medaglie: number, pesoMedaglie: number, pesoAllenatore: number, versione: number]> = {
  IRB: [0x24000, 0x8c, 0x21200, 0xec, 0x68, 21], IRA: [0x24000, 0x8c, 0x21200, 0xec, 0x68, 20],
  IRE: [0x26000, 0x94, 0x21100, 0xf0, 0xb0, 23], IRD: [0x26000, 0x94, 0x21100, 0xf0, 0xb0, 22],
};

/** Scrive una delle due copie; nella quarta generazione vale quella con il contatore più alto. */
export function scriviCopia(dati: Byte, gioco: string, quale: 0 | 1, contatore: number, { medaglie = 0, kanto = 0, ore = 0, minuti = 0, finita = false, allenatore: numero = 0, nome = "", pokemon = [] }: Finto) {
  const quarta = QUARTA[gioco];
  if (quarta) {
    const [lungo, chiusura, allenatore, versione] = quarta;
    const copia = dati.subarray(quale * 0x40000, quale * 0x40000 + lungo);
    copia.fill(0);
    copia.set([medaglie, 0, versione, finita ? 1 : 0, 0, kanto], allenatore + 0x1a);
    scriviU16(copia, allenatore + 0x22, ore);
    copia[allenatore + 0x24] = minuti;
    scriviU32(copia, allenatore + 0x10, numero);
    codificaQuarta(nome, [], 1).forEach((c, i) => scriviU16(copia, allenatore + i * 2, c));
    const [squadra, inizio, lungoBox, primo, passo] = BOX_QUARTA[gioco]!;
    const box = dati.subarray(quale * 0x40000 + inizio, quale * 0x40000 + inizio + lungoBox);
    box.fill(0);
    sistema(pokemon, 4, copia.subarray(squadra - 4), box, primo, passo);
    for (const [pezzo, peso] of [[copia, lungo], [box, lungoBox]] as const) {
      scriviU32(pezzo, peso - 0x10, contatore);
      if (chiusura === 0x14) scriviU32(pezzo, peso - 0x14, contatore);
      scriviU32(pezzo, peso - 0xc, peso);
      scriviU32(pezzo, peso - 8, 0x20060623);
      scriviU16(pezzo, peso - 2, crcSalvataggio(pezzo.subarray(0, -chiusura)));
    }
    return;
  }
  const [lungo, indice, blocco, pesoMedaglie, pesoAllenatore, versione] = QUINTA[gioco]!;
  const copia = dati.subarray(quale * lungo, (quale + 1) * lungo);
  copia.fill(0);
  copia[0x1941f] = versione;
  scriviU32(copia, 0x19414, numero);
  [...nome].forEach((c, i) => scriviU16(copia, 0x19404 + i * 2, c.charCodeAt(0)));
  scriviU16(copia, 0x19404 + nome.length * 2, 0xffff);
  sistema(pokemon, 5, copia.subarray(0x18e04), copia, 0x400, 0x1000);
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
