// Dove stanno gli oggetti a terra e gli scambi con i personaggi, gioco per gioco. Numeri da
// Universal Pokémon Randomizer FVX (GPL-3.0), romentries/gen4_offsets.ini e gen5_offsets.ini:
// https://github.com/upr-fvx/universal-pokemon-randomizer-fvx
// Ogni lettura controlla comunque che i dati abbiano la forma attesa.

/** Oggetti nelle Poké Ball a terra: un file di script, un comando "metti questo strumento in quella variabile" per oggetto. */
export interface OggettiATerra {
  file: number;
  /** Script da saltare: oggetti della storia o che non sono strumenti veri. */
  salta: readonly number[];
  /** Comando e variabile, e dove comincia dentro ogni script. */
  comando: number;
  variabile: number;
  rientro: number;
}
/** Oggetti nascosti della quarta generazione: una tabella nel codice principale, otto byte ciascuno. */
export interface OggettiNascosti { posizione: number; quanti: number }
export interface DatiOggetti { terra: readonly OggettiATerra[]; nascosti: OggettiNascosti | null }

const nellaBall = (file: number, comando: number, salta: readonly number[]): OggettiATerra => (
  { file, salta, comando, variabile: 0x8008, rientro: 0 });
const NASCOSTI_DP: Record<string, number> = { E: 0xf2db4, D: 0xf2dc4, S: 0xf2e00, I: 0xf2d68, F: 0xf2df4, K: 0xee400, J: 0xf4c10 };
const NASCOSTI_PT: Record<string, number> = { E: 0xea378, J: 0xe9a4c, D: 0xea3d0, F: 0xea400, S: 0xea40c, I: 0xea394, K: 0xeae00 };
const NASCOSTI_HG: Record<string, number> = { E: 0xfa558, J: 0xf9d08, K: 0xfac04, F: 0xfa53c, D: 0xfa50c, S: 0xfa540, I: 0xfa4d0 };
const DP = { terra: nellaBall(370, 0x28, [40, 196]), quanti: 229 };
const HG = { terra: nellaBall(141, 0x29, [58]), quanti: 231 };
const QUARTA: Record<string, { terra: OggettiATerra; quanti: number; posizioni: Record<string, number> }> = {
  ADA: { ...DP, posizioni: NASCOSTI_DP }, APA: { ...DP, posizioni: { ...NASCOSTI_DP, J: 0xf4c14 } },
  CPU: { terra: nellaBall(404, 0x28, [25, 238, 321, 325, 326]), quanti: 257, posizioni: NASCOSTI_PT },
  IPK: { ...HG, posizioni: NASCOSTI_HG }, IPG: { ...HG, posizioni: { ...NASCOSTI_HG, K: 0xfabfc, S: 0xfa548 } },
};
/** Nella quinta anche quelli nascosti sono script, nel file dopo. */
const quinta = (file: number): DatiOggetti => ({
  terra: [
    { file, salta: [], comando: 0x28, variabile: 0x800c, rientro: 2 },
    { file: file + 1, salta: [], comando: 0x2a, variabile: 0x8000, rientro: 2 },
  ],
  nascosti: null,
});
export function oggettiDi(codice: string): DatiOggetti {
  const quarta = QUARTA[codice.slice(0, 3)];
  if (!quarta) return quinta(/^IR[AB]/.test(codice) ? 864 : 1240);
  return { terra: [quarta.terra], nascosti: { posizione: quarta.posizioni[codice[3]!]!, quanti: quarta.quanti } };
}

export interface DatiScambi {
  archivio: string;
  /** Voci che non sono scambi con un personaggio. */
  salta: readonly number[];
  /** Posizioni dentro ogni voce: Pokémon dato, Pokémon chiesto e, se c'è, la sua forma e il suo sesso. */
  dato: number;
  chiesto: number;
  /** Da azzerare o rendere casuali quando cambia il Pokémon dato. */
  forma?: number;
  sesso?: number;
  /** Condizione sul sesso di quello chiesto. */
  sessoChiesto?: number;
  /** Voci rimaste nei dati, che nessun personaggio propone. */
  maiUsate?: readonly number[];
  /** Voci in cui il personaggio accetta qualsiasi Pokémon, senza dire quale vuole né quale dà. */
  qualsiasi?: readonly number[];
  /** File con ciò che dicono i personaggi. */
  dialoghi: readonly number[];
  /** Nero e Bianco: i due Pokémon stanno anche negli script. File -> coppie [chiesto, dato]. */
  script: readonly (readonly [file: number, chiesto: number, dato: number])[];
}
const CARTELLE: Record<string, string> = { D: "resource/ger", S: "resource/spa", I: "resource/ita", F: "resource/fra", K: "resource/kor" };
const SINNOH = { salta: [], dato: 0, chiesto: 0x4c, sessoChiesto: 0x50, script: [] };
const PRIMI = { archivio: "a/1/6/5", dato: 4, chiesto: 0x5c, forma: 8, sesso: 0x30, dialoghi: [] };
const SEGUITI = { archivio: "a/1/6/3", dato: 4, chiesto: 0x5c, forma: 8, sesso: 0x30, script: [] };
const SCRIPT_PRIMI = [
  [46, 0x81, 0x86], [46, 0x97, 0x9c], [202, 0x224, 0x21f], [686, 0x76, 0x71], [830, 0xb3, 0xae], [830, 0xea, 0xe5], [830, 0x114, 0x10f], [764, 0x43, 0x3e],
] as const;
/** Le prime 24 voci di Nero 2 e Bianco 2 sono gli scambi alla Ruota Panoramica dopo la storia: restano com'erano. */
const RUOTA = Array.from({ length: 24 }, (_, i) => i);

export function scambiDi(codice: string): DatiScambi {
  const [gioco, lettera] = [codice.slice(0, 3), codice[3]!];
  const cartella = CARTELLE[lettera] ?? "fielddata";
  switch (gioco) {
    case "ADA": case "APA": return {
      ...SINNOH, archivio: `${cartella}/pokemon_trade/fld_trade.narc`,
      dialoghi: lettera === "J" ? [66, 88, 170, 571] : lettera === "K" ? [66, 88, 170, 573] : [67, 89, 171, 584],
    };
    case "CPU": return {
      ...SINNOH, archivio: `${cartella}/pokemon_trade/fld_trade.narc`,
      dialoghi: lettera === "J" ? [73, 96, 179, 632] : lettera === "K" ? [73, 96, 179, 633] : [74, 97, 180, 643],
    };
    case "IPK": case "IPG": return {
      ...SINNOH, archivio: "a/1/1/2", salta: [6, 7], // la posta di Kenya e il Pokémon in prestito
      maiUsate: [4], qualsiasi: [5], // Gloom per Rapidash, e lo Steelix di Jasmine
      dialoghi: lettera === "J" ? [554, 588, 599, 625, 337, 338, 456, 527, 528, 45, 529]
        : lettera === "K" ? [557, 591, 603, 629, 339, 340, 458, 530, 531, 46, 532] : [562, 596, 608, 634, 344, 345, 463, 535, 536, 47, 537],
    };
    case "IRB": return { ...PRIMI, salta: [1, 3, 7, 8, 9, 10, 11, 12], script: SCRIPT_PRIMI };
    case "IRA": return { ...PRIMI, salta: [0, 2, 7, 8, 9, 10, 11, 12], script: SCRIPT_PRIMI };
    default: return { ...SEGUITI, salta: [...RUOTA, gioco === "IRE" ? 25 : 24], dialoghi: [529, 537, 555, 193, 594, 628] };
  }
}
