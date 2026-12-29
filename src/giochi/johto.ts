// HeartGold e SoulSilver. Percorsi dei file, numeri dei testi e posizioni nel codice ricavati da
// Universal Pokémon Randomizer FVX (GPL-3.0), romentries/gen4_offsets.ini e Gen4Constants.java:
// https://github.com/upr-fvx/universal-pokemon-randomizer-fvx
// Numeri di zone, script e allenatori controllati anche sulla decompilazione https://github.com/pret/pokeheartgold
import type { LimitiSquadre, ProfiloQuarta, Tappa } from "./profili.ts";

const tra = (da: number, a: number) => Array.from({ length: a - da + 1 }, (_, i) => da + i);
/** Tipi, con i numeri usati dal randomizer. */
const [NORMALE, LOTTA, VOLANTE, VELENO, ROCCIA, COLEOTTERO, SPETTRO, ACCIAIO, FUOCO, ACQUA, ERBA, ELETTRO, PSICO, GHIACCIO, DRAGO, BUIO] = [
  0, 1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16];

// Palestre di Johto, Superquattro e Campione, palestre di Kanto.
const [VALERIO, RAFFAELLO, CHIARA, ANGELO, FURIO, JASMINE, ALFREDO, SANDRA] = [20, 21, 30, 31, 34, 33, 32, 35];
const [PINO, KOGA, BRUNO, KAREN, LANCE] = [245, 247, 418, 246, 244];
const [BROCK, MISTY, SURGE, ERIKA, NINA, SABRINA, BLAINE, BLU, ROSSO] = [253, 254, 255, 256, 257, 258, 259, 261, 260];
/** Capi del Team Rocket: Pozzo Slowpoke, base di Mogania, Torre Radio. */
const ROCKET = { protonPozzo: 486, petrelBase: 488, arianaBase: 479, protonTorre: 706, petrelTorre: 487, arianaTorre: 478, archer: 485 };
/** Rivincite: capipalestra (712-727) e Lega (701-705), poi Lance e Sandra nella Tana del Drago. */
const RIVINCITE = [...tra(701, 705), ...tra(712, 727), 733, 734];

const TEMI: Readonly<Record<number, number>> = {
  [VALERIO]: VOLANTE, [RAFFAELLO]: COLEOTTERO, [CHIARA]: NORMALE, [ANGELO]: SPETTRO, [FURIO]: LOTTA, [JASMINE]: ACCIAIO, [ALFREDO]: GHIACCIO,
  [SANDRA]: DRAGO, [PINO]: PSICO, [KOGA]: VELENO, [BRUNO]: LOTTA, [KAREN]: BUIO, [LANCE]: DRAGO,
  [BROCK]: ROCCIA, [MISTY]: ACQUA, [SURGE]: ELETTRO, [ERIKA]: ERBA, [NINA]: VELENO, [SABRINA]: PSICO, [BLAINE]: FUOCO,
  701: DRAGO, 702: PSICO, 703: VELENO, 704: LOTTA, 705: BUIO,
  712: VOLANTE, 713: COLEOTTERO, 714: NORMALE, 715: SPETTRO, 716: GHIACCIO, 717: ACCIAIO, 718: LOTTA, 719: DRAGO,
  720: ROCCIA, 721: ACQUA, 722: ELETTRO, 723: ERBA, 724: VELENO, 725: PSICO, 726: FUOCO, 733: DRAGO, 734: DRAGO,
};
const LIMITI: LimitiSquadre = {
  primeLotte: [495, 496, 497], // Fiorpescopoli
  insieme: [
    // Sempre in coppia, alleati compresi.
    120, 354, 355, 417, 479, 499, ...tra(667, 671), 675, 679, 680, ...tra(733, 737),
    // Due allenatori vicini, che possono sfidare insieme.
    147, 151, 423, 564, 567, 575, 576, 577, 579,
  ],
  boss: [
    VALERIO, RAFFAELLO, CHIARA, ANGELO, FURIO, JASMINE, ALFREDO, SANDRA, PINO, KOGA, BRUNO, KAREN, LANCE,
    BROCK, MISTY, SURGE, ERIKA, NINA, SABRINA, BLAINE, BLU, ROSSO, ...Object.values(ROCKET), 700, ...RIVINCITE,
  ],
  fissi: [],
  temi: TEMI,
  // Capopalestra, rivincita e allievi: prima Johto, poi Kanto. La palestra di Jasmine non ha allievi; quella di Blu è mista.
  palestre: [
    [
      [VALERIO, 712, 50, 29], [RAFFAELLO, 713, 67, 68, 69, 10], [CHIARA, 714, 5, 70, 71, 22], [ANGELO, 715, 493, 494, 89, 46],
      [FURIO, 718, 156, 157, 159, 251], [JASMINE, 717], [ALFREDO, 716, ...tra(480, 484)], [SANDRA, 719, 110, 111, 112, 117, 119],
    ],
    [
      [BROCK, 720, 308, 685], [MISTY, 721, 676, 677, 678, 297, 298], [SURGE, 722, 396, 232, 337], [ERIKA, 723, 336, 326, 356, 346],
      [NINA, 724, 83, 84, 183, 136], [SABRINA, 725, 368, 369, 230, 415], [BLAINE, 726, ...tra(689, 694)],
    ],
  ],
  rivali: [1, 2, 3, ...tra(263, 272), ...tra(285, 289), ...tra(489, 491), ...tra(495, 497), ...tra(735, 737)],
};

/** Luoghi in ordine di viaggio: i numeri sono i file degli incontri, uguali nei due giochi. */
const LUOGHI = {
  // Borgo Foglianova, Percorsi 29, 46, 30 e 31, Grotta Scura, Torre Sprout.
  violapoli: [[0], [1], [68], [2], [3], [4], [69], [5], [6, 7]],
  // Percorso 32, Rovine d'Alfa, Grotta di Mezzo, Percorso 33, Pozzo Slowpoke.
  azalina: [[8], [9], [14, 15, 16], [17], [18, 19]],
  // Bosco di Lecci, Percorso 34.
  fiordoropoli: [[20], [21]],
  // Percorso 35, Parco Nazionale, Percorsi 36 e 37, Amarantopoli, Torre Bruciata.
  amarantopoli: [[22], [23], [25], [26], [27], [28, 29]],
  // Percorsi 38-41, Fiorlisopoli.
  fiorlisopoli: [[38], [39], [40], [41], [42], [51]],
  // Percorsi 47 e 48, grotta della scogliera, Zona Safari.
  olivinopoli: [[82, 83], [71], [102], [91]],
  // Percorso 42, Monte Scodella, Percorso 43, Lago d'Ira.
  mogania: [[52], tra(53, 56), [57], [58]],
  // Percorso 44, Via Gelata, Ebanopoli, Tana del Drago.
  ebanopoli: [[59], tra(60, 63), [65], [66]],
  // Percorso 45, uscita della Grotta Scura, Isole Vorticose, Torre Campana, Percorsi 27 e 26, Cascate Tohjo, Via Vittoria.
  lega: [[67], [70], [43, 44, 46, 48], [...tra(30, 37), 84], [104], [132], [103], [110, 134, 135]],
};
const JOHTO: readonly Tappa[] = [
  { nome: "Valerio", boss: [[VALERIO]], luoghi: LUOGHI.violapoli, hardcore: [-0.7, -1.6] },
  { nome: "Raffaello", boss: [[RAFFAELLO]], altri: [ROCKET.protonPozzo], luoghi: LUOGHI.azalina, hardcore: [-2.1, -3.1] },
  { nome: "Chiara", boss: [[CHIARA]], luoghi: LUOGHI.fiordoropoli, hardcore: [-1.2, -1.5] },
  { nome: "Angelo", boss: [[ANGELO]], luoghi: LUOGHI.amarantopoli, hardcore: [-1.8, -2.7] },
  { nome: "Furio", boss: [[FURIO]], luoghi: LUOGHI.fiorlisopoli, hardcore: [-3.5, -5.5] },
  { nome: "Jasmine", boss: [[JASMINE]], luoghi: LUOGHI.olivinopoli, hardcore: [-2.4, -4.5] },
  { nome: "Alfredo", boss: [[ALFREDO]], altri: [ROCKET.petrelBase, ROCKET.arianaBase], luoghi: LUOGHI.mogania, hardcore: [-2.7, -4.7] },
  { nome: "Sandra", boss: [[SANDRA]], altri: [ROCKET.protonTorre, ROCKET.petrelTorre, ROCKET.arianaTorre, ROCKET.archer], luoghi: LUOGHI.ebanopoli, hardcore: [-3.4, -6] },
  { nome: "Superquattro", boss: [[PINO], [KOGA], [BRUNO], [KAREN]], luoghi: LUOGHI.lega, finale: "compagno", lega: true },
  { nome: "Lance", boss: [[LANCE]], luoghi: [], finale: "asso", culmine: true, lega: true },
];
// A Kanto si arriva da Campioni e le palestre sono in ordine quasi libero: sono dure quanto l'ultima di Johto, Blu un po' di più.
const KANTO: readonly Tappa[] = [
  // Aranciopoli, Percorso 6.
  { nome: "Lt. Surge", boss: [[SURGE]], luoghi: [[98], [116]], comeTappa: 7 },
  // Percorsi 7, 5 e 8.
  { nome: "Sabrina", boss: [[SABRINA]], luoghi: [[117], [115], [118]], comeTappa: 7 },
  // Tunnel Roccioso, Percorsi 10, 9, 24 e 25, Celestopoli.
  { nome: "Misty", boss: [[MISTY]], luoghi: [[108, 109], [120], [119], [97], [130], [131]], comeTappa: 7 },
  // Azzurropoli, Percorsi 16-18.
  { nome: "Erika", boss: [[ERIKA]], luoghi: [[99], [125], [126], [127]], comeTappa: 7 },
  // Fucsiapoli, Percorsi 15-11.
  { nome: "Nina", boss: [[NINA]], luoghi: [[100], [124], [123], [122], [92], [121]], comeTappa: 7 },
  // Grotta Diglett, Percorsi 2 e 3, Bosco Smeraldo, Monte Luna, Percorso 4.
  { nome: "Brock", boss: [[BROCK]], luoghi: [[133], [112, 136], [137], [113], [72, 73, 106, 107], [114]], comeTappa: 7 },
  // Smeraldopoli, Percorso 1, Biancavilla, Percorsi 21-19, Isola Cannella, Isole Spumarine.
  { nome: "Blaine", boss: [[BLAINE]], luoghi: [[96], [111], [95], [128], [101], [94], tra(74, 78), [93]], comeTappa: 7 },
  // Percorso 22.
  { nome: "Blu", boss: [[BLU]], luoghi: [[129]], comeTappa: 8 },
  // Percorso 28, Monte Argento, Grotta Celeste.
  { nome: "Rosso", boss: [[ROSSO]], luoghi: [[105], [85], [...tra(79, 81), ...tra(86, 89)], tra(139, 141)], finale: "asso", culmine: true },
];

const ARCHIVI = {
  statistiche: "a/0/0/2", esperienza: "a/0/0/3", mosse: "a/0/1/1", testi: "a/0/2/7", mosseApprese: "a/0/3/3", evoluzioni: "a/0/3/4",
  allenatori: "a/0/5/5", squadre: "a/0/5/6",
};
/** Numeri dei file di testo: specie, allenatori, classi, mosse, strumenti, luoghi, scelta iniziale, abilità. */
type Testi = readonly [number, number, number, number, number, number, number, number];
const TESTI: Record<string, Testi> = {
  J: [232, 719, 720, 739, 219, 272, 188, 711], K: [233, 723, 724, 743, 220, 274, 189, 715], altre: [237, 729, 730, 750, 222, 279, 190, 720],
};
/** Nel codice principale, decompresso: tabella delle mappe e indirizzo dell'elenco dei negozi. */
const CODICE: Record<string, readonly [mappe: number, negozi: number]> = {
  E: [0xf6be0, 0x48190], I: [0xf6b58, 0x48190], D: [0xf6b94, 0x48190], F: [0xf6bc4, 0x48190], S: [0xf6bc8, 0x48188],
  J: [0xf6390, 0x47e48], K: [0xf728c, 0x48428],
};
/** Dove SoulSilver è diverso da HeartGold. */
const CODICE_ARGENTO: typeof CODICE = { ...CODICE, S: [0xf6bd0, 0x48190], K: [0xf7284, 0x48420] };

// Zone rimaste nei dati ma mai usate, la copia del Parco Nazionale per la gara e le sale degli Unown: quelli
// compaiono solo quando si risolvono gli enigmi, e il Pokédex li vuole tutti.
const INUTILI = [...tra(10, 13), 24, 45, 47, 49, 50, 64, 90, 138];

const GIOCHI = [
  { prefisso: "IPK", nome: "Oro HeartGold", selvatici: "a/0/3/7", codice: CODICE },
  { prefisso: "IPG", nome: "Argento SoulSilver", selvatici: "a/1/3/6", codice: CODICE_ARGENTO },
];
const LINGUE = [
  ["I", "italiano"], ["E", "inglese"], ["F", "francese"], ["D", "tedesco"], ["S", "spagnolo"], ["J", "giapponese"], ["K", "coreano"],
] as const;

export const PROFILI_JOHTO: ProfiloQuarta[] = GIOCHI.flatMap((gioco) => LINGUE.map(([lettera, lingua]) => {
  const [specie, allenatori, classi, mosse, strumenti, luoghi, scelta, abilita] = TESTI[lettera] ?? TESTI["altre"]!;
  const [tabella, puntatore] = gioco.codice[lettera]!;
  return {
    generazione: 4 as const, regione: "johto" as const, codice: gioco.prefisso + lettera, nome: `Pokémon Versione ${gioco.nome} (${lingua})`,
    lingua, stato: "sperimentale" as const,
    archivi: { ...ARCHIVI, selvatici: gioco.selvatici }, script: "a/0/1/2",
    starter: { overlay: 61, testo: scelta },
    testi: { specie, strumenti, mosse, luoghi, allenatori, classi, abilita },
    limiti: LIMITI, tappe: [...JOHTO, ...KANTO],
    bolli: true,
    mappe: { tabella, elenco: "fielddata/maptable/mapname.bin", byteNome: 1 as const },
    zone: {
      quante: 142,
      // Percorsi 29 e 31, Via Vittoria, Grotta Celeste: se i livelli non sono questi, l'ordine è un altro.
      riscontri: [[1, 2, 5], [4, 2, 6], [110, 30, 40], [141, 40, 55]],
      inutili: INUTILI,
    },
    speciali: { alberi: "a/2/5/2", safari: "a/2/3/0", gara: "data/mushi/mushi_encount.bin" },
    negozi: { puntatore, strumenti: "a/0/1/7", primoVuoto: 113 },
  };
}));
