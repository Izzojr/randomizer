// Diamante, Perla e Platino. Percorsi dei file, numeri dei testi e posizioni nel codice ricavati da
// Universal Pokémon Randomizer FVX (GPL-3.0), romentries/gen4_offsets.ini e Gen4Constants.java:
// https://github.com/upr-fvx/universal-pokemon-randomizer-fvx
import type { LimitiSquadre, ProfiloSinnoh, Tappa } from "./profili.ts";

const tra = (da: number, a: number) => Array.from({ length: a - da + 1 }, (_, i) => da + i);
/** Tipi, con i numeri usati dal randomizer. */
const [LOTTA, TERRA, ROCCIA, COLEOTTERO, SPETTRO, ACCIAIO, FUOCO, ACQUA, ERBA, ELETTRO, PSICO, GHIACCIO] = [1, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];

// Gli stessi numeri valgono nei tre giochi; quelli dall'850 in poi esistono solo nel Platino.
const [PEDRO, FERRUCCIO, GARDENIA, OMAR, MARZIA, FANNIE, BIANCA, CORRADO] = [246, 250, 315, 316, 317, 318, 319, 320];
const [AARON, TERRIE, VULCANO, LUCIANO, CAMILLA] = [261, 262, 263, 264, 267];
/** Capi del Team Galassia, nell'ordine della storia. */
const GALASSIA = {
  martes: 295, giovia: 406, cyrusMemoride: 913, martesLago: 405, saturnoLago: 408, cyrusBase: 403, saturnoBase: 409,
  gioviaVetta: 407, martesVetta: 528, cyrusVetta: 404,
};
const TEMI: Readonly<Record<number, number>> = {
  [PEDRO]: ROCCIA, [GARDENIA]: ERBA, [FANNIE]: SPETTRO, [MARZIA]: LOTTA, [OMAR]: ACQUA, [FERRUCCIO]: ACCIAIO, [BIANCA]: GHIACCIO, [CORRADO]: ELETTRO,
  [AARON]: COLEOTTERO, [TERRIE]: TERRA, [VULCANO]: FUOCO, [LUCIANO]: PSICO,
  // Rivincite del Platino.
  853: GHIACCIO, 854: LOTTA, 855: ELETTRO, 856: ACCIAIO, 857: ERBA, 858: ROCCIA, 859: ACQUA, 860: SPETTRO,
  866: COLEOTTERO, 867: TERRA, 868: FUOCO, 869: PSICO, 921: ELETTRO, 922: FUOCO,
};
/** Capopalestra, rivincita (solo nel Platino) e allievi. La palestra di Fannie ha meno allievi nel Platino, quella di Corrado di più. */
const palestre = (platino: boolean) => [[
  [PEDRO, 858, 244, 245], [GARDENIA, 857, 324, 259, 260, 348], [MARZIA, 854, ...tra(309, 312)],
  [OMAR, 859, 497, 498, 401, 339, 293, 483], [FANNIE, 860, 357, 325, 340, 343, 280, 284, ...(platino ? [] : [266, 330])],
  [FERRUCCIO, 856, 314, 256, 257, 279, 367, 232, 283], [BIANCA, 853, ...tra(268, 271), 827, 828],
  [CORRADO, 855, 344, 341, 301, 302, 303, 285, 281, ...(platino ? [331] : [])],
]];
const LIMITI: LimitiSquadre = {
  primeLotte: [850, 851, 852], // Percorso 201, solo nel Platino
  insieme: [
    // Sempre in coppia, alleati compresi.
    407, 414, 415, 419, 420, 426, 427, 521, 527, 528, 561, 590, 835, 836, 848, 849, 921, 922,
    607, 619, 620, ...tra(608, 618), ...tra(621, 626), ...tra(861, 865),
    // Due allenatori vicini, che possono sfidare insieme.
    34, 35, ...tra(82, 85), 95, 96, 104, 106, 160, 186, 191, ...tra(201, 206), 278, 287, 337, ...tra(358, 360), 372, 373, 379, 383,
    386, 388, 389, 390, ...tra(392, 400), 443, 445, 446, 447, 450, ...tra(452, 455), 459, 494, 496, 499, 500, 505, 506, 554, 555,
    556, 560, 562, 566, ...tra(569, 572), 575, ...tra(579, 582), 584, 585, 586, 589, 591, 594, 596, 599, 602, 606,
  ],
  boss: [
    PEDRO, GARDENIA, FANNIE, MARZIA, OMAR, FERRUCCIO, BIANCA, CORRADO, AARON, TERRIE, VULCANO, LUCIANO, CAMILLA,
    ...Object.values(GALASSIA), 926, 927, ...tra(853, 860), ...tra(866, 870), 921, 922,
  ],
  fissi: [],
  temi: TEMI,
  // Barry, poi Lucas e Lucinda: chi altro usa uno starter non è il rivale.
  rivali: [
    ...tra(247, 249), ...tra(470, 481), 607, 619, 620, ...tra(613, 618), ...tra(621, 626), ...tra(837, 842),
    ...tra(850, 852), ...tra(871, 873), ...tra(923, 925),
  ],
};

/** Zone in cui ogni giorno compare un Pokémon diverso. */
const [GIARDINO, PALUDE] = [[117], tra(23, 28)];
/** Luoghi in ordine di viaggio: i numeri sono i file degli incontri, uguali nei tre giochi. */
const LUOGHI = {
  // Lago Verità, Percorsi 201-203 e 204 sud, Varco Mineropoli, miniera, Percorso 207.
  mineropoli: [[134, 135], [140], [141], [142], [143], [54], [5, 6], [148]],
  // Sentiero Desolato, Percorso 204 nord, Impianto Eolico, Percorso 205, Bosco Evopoli, Percorso 211 ovest.
  evopoli: [[53], [144], [7], [145, 146], [8], [158]],
  // Vecchio Chateau, Percorso 206, Grotta Labirinto, Monte Corona, Percorso 208.
  cuoripoli: [tra(125, 133), [147], [112, 113], [10, 21], [149]],
  // Percorso 209 e Torre Memoria, Rovine Flemminia, Percorsi 210 sud, 215 e 212 nord, Giardino Trofeo.
  rupepoli: [[150], tra(151, 155), tra(29, 46), [156], [164], [160], GIARDINO],
  // Percorso 214, tunnel e grotta delle rovine, lungolago, Percorso 213, Gran Palude, Percorso 212 sud.
  pratopoli: [[163], [114, 115, 116], [138], [162], PALUDE, [161]],
  // Percorso 210 nord, Memoride, Percorso 211 est.
  memoride: [[157], [177], [159]],
  // Percorsi 218-221, Isola Ferrosa, Fucine Fuego.
  canalipoli: [[167], [168], [179], [169], tra(118, 124), [9]],
  // Monte Corona interno, Percorsi 216 e 217, lungolago.
  nevepoli: [[20, 22], [165], [166], [139]],
  // Monte Corona fino in cima.
  vetta: [tra(11, 19)],
  // Laghi Valore e Arguzia, Percorso 222, Arenipoli.
  arenipoli: [[136], [137], [170], [3]],
  // Percorso 223, Lega, Via Vittoria.
  lega: [[180], [4], [47, 48, 49]],
};
const FINALE: readonly Tappa[] = [
  { nome: "Cyrus", boss: [[GALASSIA.cyrusVetta]], altri: [GALASSIA.saturnoBase, GALASSIA.cyrusBase, GALASSIA.martesVetta, GALASSIA.gioviaVetta], luoghi: LUOGHI.vetta, finale: "asso", hardcore: [-0.6, -2.2] },
  { nome: "Corrado", boss: [[CORRADO]], luoghi: LUOGHI.arenipoli, hardcore: [-2.1, -5] },
  { nome: "Superquattro", boss: [[AARON], [TERRIE], [VULCANO], [LUCIANO]], luoghi: LUOGHI.lega, finale: "compagno", lega: true },
  { nome: "Camilla", boss: [[CAMILLA]], luoghi: [], finale: "asso", culmine: true, lega: true },
];
const INIZIO: readonly Tappa[] = [
  { nome: "Pedro", boss: [[PEDRO]], luoghi: LUOGHI.mineropoli, hardcore: [-0.8, -1.4] },
  { nome: "Gardenia", boss: [[GARDENIA]], altri: [GALASSIA.martes], luoghi: LUOGHI.evopoli, hardcore: [0.8, 0.2] },
];
const TAPPE_PLATINO: readonly Tappa[] = [
  ...INIZIO,
  { nome: "Fannie", boss: [[FANNIE]], altri: [GALASSIA.giovia], luoghi: LUOGHI.cuoripoli, hardcore: [0.4, -0.5] },
  { nome: "Marzia", boss: [[MARZIA]], luoghi: LUOGHI.rupepoli, hardcore: [-2.4, -3.0] },
  { nome: "Omar", boss: [[OMAR]], luoghi: LUOGHI.pratopoli, hardcore: [-2.0, -3.9] },
  { nome: "Ferruccio", boss: [[FERRUCCIO]], altri: [GALASSIA.cyrusMemoride], luoghi: [...LUOGHI.memoride, ...LUOGHI.canalipoli], hardcore: [-2.4, -5.3] },
  { nome: "Bianca", boss: [[BIANCA]], altri: [GALASSIA.saturnoLago, GALASSIA.martesLago], luoghi: LUOGHI.nevepoli, hardcore: [-2.8, -3.8] },
  ...FINALE,
];
/** In Diamante e Perla Fannie si affronta dopo Omar. */
const TAPPE_DIAMANTE_PERLA: readonly Tappa[] = [
  ...INIZIO,
  { nome: "Marzia", boss: [[MARZIA]], altri: [GALASSIA.giovia], luoghi: [...LUOGHI.cuoripoli, ...LUOGHI.rupepoli], hardcore: [-1.1, -2.4] },
  { nome: "Omar", boss: [[OMAR]], luoghi: LUOGHI.pratopoli, hardcore: [-2.5, -3.7] },
  { nome: "Fannie", boss: [[FANNIE]], luoghi: LUOGHI.memoride, hardcore: [-0.5, -2.3] },
  { nome: "Ferruccio", boss: [[FERRUCCIO]], luoghi: LUOGHI.canalipoli, hardcore: [-1.5, -3.4] },
  { nome: "Bianca", boss: [[BIANCA]], altri: [GALASSIA.saturnoLago, GALASSIA.martesLago], luoghi: LUOGHI.nevepoli, hardcore: [-2.8, -3.5] },
  ...FINALE,
];

const ARCHIVI = {
  mosseApprese: "poketool/personal/wotbl.narc", evoluzioni: "poketool/personal/evo.narc",
  allenatori: "poketool/trainer/trdata.narc", squadre: "poketool/trainer/trpoke.narc",
};
const diamantePerla = (selvatici: string, cartella: string) => ({
  ...ARCHIVI, testi: "msgdata/msg.narc", statistiche: `poketool/${cartella}/personal.narc`, esperienza: "poketool/personal/growtbl.narc",
  mosse: "poketool/waza/waza_tbl.narc", selvatici: `fielddata/encountdata/${selvatici}_enc_data.narc`,
});
const PLATINO = {
  ...ARCHIVI, testi: "msgdata/pl_msg.narc", statistiche: "poketool/personal/pl_personal.narc", esperienza: "poketool/personal/pl_growtbl.narc",
  mosse: "poketool/waza/pl_waza_tbl.narc", selvatici: "fielddata/encountdata/pl_enc_data.narc",
};
/** Numeri dei file di testo: specie, allenatori, classi, mosse, strumenti, luoghi, abilità. */
type Testi = readonly [number, number, number, number, number, number, number];
const TESTI_DP: Record<string, Testi> = { J: [356, 550, 551, 575, 341, 374, 544], K: [357, 552, 553, 577, 342, 376, 546], altre: [362, 559, 560, 588, 344, 382, 552] };
const TESTI_PT: Record<string, Testi> = { J: [408, 611, 612, 636, 390, 427, 604], K: [408, 612, 613, 637, 390, 428, 605], altre: [412, 618, 619, 647, 392, 433, 610] };
/** Testo della scelta iniziale e categorie del Pokédex ("Pokémon Fogliolina"). */
const SCELTA_DP: Record<string, readonly [number, number]> = { J: [318, 607], K: [319, 609], altre: [320, 621] };
const SCELTA_PT: Record<string, readonly [number, number]> = { J: [359, 698], K: [359, 701], altre: [360, 711] };
/** Nel codice principale: tabella delle mappe e indirizzo dell'elenco dei negozi, per lingua. */
type Posizioni = Record<string, readonly [mappe: number, negozi: number]>;
const EUROPA_DP = 0x3fe4c;
const CODICE_DP: Posizioni = {
  E: [0xeedbc, 0x3fe04], I: [0xeed70, EUROPA_DP], D: [0xeedcc, EUROPA_DP], F: [0xeedfc, EUROPA_DP], S: [0xeee08, EUROPA_DP],
  J: [0xf0c28, 0x4262c], K: [0xea408, 0x40270],
};
const CODICE_PERLA: Posizioni = { ...CODICE_DP, J: [0xf0c2c, 0x4262c] };
const EUROPA_PT = 0x46c94;
const CODICE_PT: Posizioni = {
  E: [0xe601c, 0x46bf0], I: [0xe6038, EUROPA_PT], D: [0xe6074, EUROPA_PT], F: [0xe60a4, EUROPA_PT], S: [0xe60b0, EUROPA_PT],
  J: [0xe56f0, 0x4675c], K: [0xe6aa4, 0x470e4],
};

const GIOCHI = [
  { prefisso: "ADA", nome: "Diamante", archivi: diamantePerla("d", "personal"), testi: TESTI_DP, scelta: SCELTA_DP, codice: CODICE_DP, platino: false },
  { prefisso: "APA", nome: "Perla", archivi: diamantePerla("p", "personal_pearl"), testi: TESTI_DP, scelta: SCELTA_DP, codice: CODICE_PERLA, platino: false },
  { prefisso: "CPU", nome: "Platino", archivi: PLATINO, testi: TESTI_PT, scelta: SCELTA_PT, codice: CODICE_PT, platino: true },
];
const LINGUE = [
  ["I", "italiano"], ["E", "inglese"], ["F", "francese"], ["D", "tedesco"], ["S", "spagnolo"], ["J", "giapponese"], ["K", "coreano"],
] as const;

export const PROFILI_QUARTA: ProfiloSinnoh[] = GIOCHI.flatMap((gioco) => LINGUE.map(([lettera, lingua]) => {
  const [specie, allenatori, classi, mosse, strumenti, luoghi, abilita] = gioco.testi[lettera] ?? gioco.testi["altre"]!;
  const [testo, categorie] = gioco.scelta[lettera] ?? gioco.scelta["altre"]!;
  const [tabella, puntatore] = gioco.codice[lettera]!;
  return {
    generazione: 4 as const, regione: "sinnoh" as const, codice: gioco.prefisso + lettera, nome: `Pokémon Versione ${gioco.nome} (${lingua})`, lingua,
    stato: "sperimentale" as const,
    archivi: gioco.archivi, script: `fielddata/script/scr_seq${gioco.platino || lettera === "J" ? "" : "_release"}.narc`,
    starter: { overlay: gioco.platino ? 78 : 64, testo, categorie },
    testi: { specie, strumenti, mosse, luoghi, allenatori, classi, abilita },
    limiti: { ...LIMITI, palestre: palestre(gioco.platino) }, tappe: gioco.platino ? TAPPE_PLATINO : TAPPE_DIAMANTE_PERLA,
    bolli: gioco.platino,
    mappe: { tabella, elenco: "fielddata/maptable/mapname.bin", byteNome: gioco.platino ? 1 as const : 2 as const },
    zone: {
      quante: 183,
      // Percorsi 201 e 202, Via Vittoria, Monte Ostile: se i livelli non sono questi, l'ordine è un altro.
      riscontri: [[140, 2, 5], [141, 2, 5], [47, 35, 50], [57, 45, 60]],
      inutili: tra(81, 105),
    },
    speciali: {
      percorso: "arc/encdata_ex.narc", miele: gioco.prefisso === "APA" ? [5, 6, 7] as const : [2, 3, 4] as const,
      giardino: GIARDINO, palude: PALUDE,
    },
    negozi: {
      puntatore, strumenti: `itemtool/itemdata/${gioco.platino ? "pl_" : ""}item_data.narc`, primoVuoto: gioco.platino ? 113 : 112,
    },
  };
}));
