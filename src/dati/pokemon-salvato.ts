// Un Pokémon dentro un salvataggio: chi è, come si chiama e dove è stato preso. Cifratura e posizioni da PKHeX di
// kwsch (GPL-3.0), PokeCrypto.cs, PK4.cs e PK5.cs: https://github.com/kwsch/PKHeX
import { u16, u32 } from "../core/binario.ts";
import { nomeQuarta } from "./testo-quarta.ts";
import { ULTIMA_SPECIE } from "./specie.ts";

export interface Posseduto {
  /** Numero che il Pokémon tiene per sempre, anche se evolve o cambia nome. */
  id: number;
  specie: number;
  /** "" se non ha un soprannome. */
  soprannome: string;
  /** Solo per chi è in squadra: nel Box il gioco non lo scrive. */
  livello: number;
  /** Numero del luogo in cui è stato preso e livello di allora. */
  luogo: number;
  livelloPreso: number;
  daUovo: boolean;
  inSquadra: boolean;
}

/** Nel Box un Pokémon occupa 136 byte; in squadra ne ha altri, con il livello e i PS. */
export const NEL_BOX = 136;
export const IN_SQUADRA = "squadra";
const [TESTA, PARTE] = [8, 32];
/**
 * Dove stanno le quattro parti in cui è diviso, per ognuno dei 24 ordini possibili; gli ultimi otto numeri ripetono i primi.
 * Gli ordini seguono l'elenco del gioco, che non è quello alfabetico.
 */
const ORDINI = [
  "0123", "0132", "0213", "0312", "0231", "0321", "1023", "1032", "2013", "3012", "2031", "3021",
  "1203", "1302", "2103", "3102", "2301", "3201", "1230", "1320", "2130", "3120", "2310", "3210",
];
export const ordineDi = (id: number): string => ORDINI[((id >>> 13) & 31) % ORDINI.length]!;

/** Cifra o decifra: è la stessa operazione. */
export function cifraPokemon(dati: Uint8Array, seme: number): Uint8Array<ArrayBuffer> {
  const chiari = new Uint8Array(dati.length);
  let chiave = seme >>> 0;
  for (let i = 0; i + 1 < dati.length; i += 2) {
    chiave = (Math.imul(chiave, 0x41c64e6d) + 0x6073) >>> 0;
    const v = u16(dati, i) ^ (chiave >>> 16);
    chiari[i] = v & 0xff;
    chiari[i + 1] = v >> 8;
  }
  return chiari;
}
export const controlloPokemon = (parti: Uint8Array): number => {
  let somma = 0;
  for (let i = 0; i < parti.length; i += 2) somma += u16(parti, i);
  return somma & 0xffff;
};

/** Un nome di quinta generazione: lettere normali, chiuse da 0xffff. */
export function nomeQuinta(dati: Uint8Array): string {
  let nome = "";
  for (let i = 0; i + 1 < dati.length && u16(dati, i) !== 0xffff && u16(dati, i) !== 0; i += 2) nome += String.fromCharCode(u16(dati, i));
  return nome.trim();
}

/** Null se il posto è vuoto, se il controllo non torna o se è un uovo. */
export function apriPokemon(dati: Uint8Array, generazione: 4 | 5, dove: typeof IN_SQUADRA | typeof NEL_BOX): Posseduto | null {
  if (dati.length < NEL_BOX) return null;
  const [id, controllo] = [u32(dati, 0), u16(dati, 6)];
  const mischiate = cifraPokemon(dati.subarray(TESTA, NEL_BOX), controllo);
  if (controlloPokemon(mischiate) !== controllo) return null;
  const parti = new Uint8Array(mischiate.length);
  [...ordineDi(id)].forEach((da, a) => parti.set(mischiate.subarray(Number(da) * PARTE, (Number(da) + 1) * PARTE), a * PARTE));
  // Le posizioni di PKHeX contano anche gli otto byte iniziali.
  const campo = (pos: number) => u16(parti, pos - TESTA);
  const specie = campo(0x08);
  const bandiere = u32(parti, 0x38 - TESTA);
  if (specie < 1 || specie > ULTIMA_SPECIE || (bandiere >>> 30) & 1) return null;
  const nome = parti.subarray(0x48 - TESTA, 0x48 - TESTA + 22);
  const inSquadra = dove === IN_SQUADRA;
  // Platino, HeartGold e SoulSilver scrivono il luogo due volte: quello nuovo, se c'è, è più preciso.
  const esteso = generazione === 4 ? campo(0x46) : 0;
  return {
    id, specie, soprannome: bandiere >>> 31 ? (generazione === 4 ? nomeQuarta(nome) : nomeQuinta(nome)) : "",
    livello: inSquadra ? cifraPokemon(dati.subarray(NEL_BOX), id)[0x8c - NEL_BOX] ?? 0 : 0,
    luogo: esteso || campo(0x80), livelloPreso: parti[0x84 - TESTA]! & 0x7f,
    daUovo: campo(0x7e) !== 0 || (generazione === 4 && campo(0x44) !== 0), inSquadra,
  };
}
