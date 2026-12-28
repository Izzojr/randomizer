// I negozi riforniti dalla versione 7 dei codici: seguono il viaggio. Prima solo bacche, poi strumenti che potenziano un
// tipo, poi quelli per tutti, e verso la fine i più forti. Le MT stanno in un negozio tutto loro, a metà del viaggio.
// Il banco principale tiene ciò che si consuma, gli altri ciò che si fa tenere ai Pokémon.
import { casuale } from "../random/rng.ts";
import {
  BIJOU, DOLCI, fasciaDi, messaggio, numeroDiMt, PIETRE, PIETRE_TARDE, PREZZI_MT, PREZZI_PIENI, REGALATE, RESISTENZE, RINFORZI,
  ROCCE_DEL_CLIMA, SCELTA, SPINTE, STATI, strumentoMt, tra, tutti, type BancoNelCodice, type Mondo, type Richiesta, type Uso,
} from "./merce.ts";

/**
 * Merce di base. Prima costava poco solo ciò che non serviva: ora una cura costa quanto rende, ogni cura di un solo stato
 * costa uguale, e un Etere non costa più del doppio di una Baccamela che fa lo stesso.
 */
export const PREZZI_BASE: Readonly<Record<number, number>> = {
  4: 200, 3: 500, 2: 1000, // Poké Ball, Mega Ball, Ultra Ball
  17: 200, 26: 500, 25: 1200, 24: 2000, 23: 3000, 28: 1500, 29: 4000, // Pozioni, Ricarica Totale, Revitalizzanti
  18: 100, 22: 100, 21: 100, 19: 100, 20: 100, 27: 400, // un solo stato, Cura Totale
  78: 300, 79: 300, 76: 500, 77: 700, // Fune di Fuga e Repellenti
};
/** Oggetti che servono a una specie sola: Elettropalla, Ossospesso, Gambo, Fortunpugno, Metalpolvere, Velopolvere. */
const DI_UNA_SPECIE = [236, 258, 259, 256, 257, 274];
const VIGOR = tra(289, 294);
export const PREZZI_A_TAPPE: Readonly<Record<number, number>> = {
  ...PREZZI_PIENI, ...PREZZI_BASE,
  14: 300, 6: 800, 8: 800, 7: 800, 11: 1000, ...tutti([13, 15, 10, 9], 1200),
  38: 500, 39: 1200, 40: 1500, 41: 3000, 157: 500, ...tutti(DOLCI, 300), ...tutti(SPINTE, 2000), 206: 2000, 207: 2500,
  // I punti allenamento non sono più un lusso: in Hardcore li hanno anche gli avversari.
  ...tutti([...tra(45, 49), 52], 2500), 51: 4000,
  ...tutti(RINFORZI, 2000), 217: 2000, 538: 5000, 275: 2500, 234: 9000, 270: 9000, ...tutti(SCELTA, 9800), 269: 3000,
  ...tutti(DI_UNA_SPECIE, 3000), 279: 1000, 280: 1000, 215: 2000, ...tutti(VIGOR, 2000),
  // Gli aromi costavano 9.600 l'uno: qui valgono come gli strumenti che fanno la stessa cosa. Fortunaroma raddoppia i soldi, e resta caro.
  ...tutti([254, 314, 315, 317, 318], 2000), 255: 4000, 316: 1000, 320: 1000,
};
const MT_A_TAPPE: Readonly<Record<Uso, readonly number[]>> = { ...PREZZI_MT, "una volta": [1000, 2000, 3500, 5500, 8000] };
/** Come `prezzoPieno`, con i prezzi della versione 7. */
export function prezzoATappe(id: number, prima: number, { mosse, uso, giaVendute }: { mosse: readonly number[]; uso: Uso; giaVendute: ReadonlySet<number> }): number {
  const n = numeroDiMt(id);
  if (n === 0) return PREZZI_A_TAPPE[id] ?? prima;
  const nuovo = MT_A_TAPPE[uso][fasciaDi(mosse[n - 1]!)] ?? prima;
  return giaVendute.has(id) ? Math.min(prima, nuovo) : nuovo;
}

const BACCHE = [155, ...STATI, 154];
const PER_TUTTI = [266, 267, 232, 265, 276, 277, 230, 253, 217];
/** Si consumano in lotta: Falcespinosa, Erbachiara, Mentalerba; poi quelli nati da Nero in avanti. */
const UNA_VOLTA = [271, 214, 219];
const UNA_VOLTA_QUINTA = [541, 542, 547, 545, 546];
const I_PIU_FORTI = [234, 270, ...SCELTA, 268, 275, 538, 540, 281, 213];

/** Il banco principale di Nero, Bianco e seguiti: che cosa si aggiunge a 0 medaglie, 1-2, 3-4, 5-6, 7 e 8. */
const SUL_PRINCIPALE: readonly (readonly number[])[] = [[14, 50], [6, 8, 158, 38], [13, 15, 157, 40], [10, 9, 7, 39, 23], [11, 29], [41]];
/** Ball, cure, stati, bacche, Etere ed Elisir, Caramelle, viaggio: sempre in quest'ordine. */
const ORDINE = [4, 3, 2, 14, 6, 8, 7, 13, 15, 10, 9, 11, 17, 26, 25, 24, 23, 28, 29, 18, 22, 21, 19, 20, 27, 158, 157, 38, 39, 40, 41, 50, 78, 79, 76, 77];
const inOrdine = (merce: Iterable<number>) => {
  const posto = (id: number) => (ORDINE.includes(id) ? ORDINE.indexOf(id) : ORDINE.length);
  return [...new Set(merce)].sort((a, b) => posto(a) - posto(b));
};
/** `inFila`: ogni elenco è l'inizio del successivo, così nel codice ne basta uno; lì l'ordine vale dentro ogni gradino. */
export function principaliATappe(originali: readonly (readonly number[])[], inFila: boolean): number[][] {
  let fila: number[] = [];
  return originali.map((merce, i) => {
    const nuovi = SUL_PRINCIPALE.slice(0, i + 1).flat();
    if (!inFila) return inOrdine([...merce, ...nuovi]);
    return (fila = [...fila, ...inOrdine([...merce, ...nuovi]).filter((id) => !fila.includes(id))]);
  });
}

/** Nero 2 e Bianco 2: ogni banco con il suo carattere, nell'ordine in cui lo si incontra. */
export type BancoATappe = { vende: readonly number[] } | { aggiunge: readonly number[] } | { mt: "principale" | "finale" | "resto" };
export const SEGUITI_A_TAPPE: readonly (readonly [number, BancoATappe])[] = [
  // Alisopoli e Venturia, prima della prima palestra: solo bacche.
  [27, { vende: BACCHE }],
  [30, { vende: [...BACCHE, 158] }],
  // Zondopoli: le bacche che dimezzano un colpo superefficace.
  [28, { vende: [155, 158, 157, 154, ...RESISTENZE] }],
  // Austropoli: un potenziamento per ogni tipo di attacco. Sciroccopoli: strumenti buoni per tutti, e pietre.
  [9, { vende: [...RINFORZI, 217, 229, 218, 228] }],
  [10, { vende: [538, ...PER_TUTTI, ...DI_UNA_SPECIE, ...PIETRE] }],
  // Libecciopoli, a metà viaggio: il negozio delle MT, e il mercato.
  [11, { mt: "principale" }],
  [21, { aggiunge: RESISTENZE }],
  [22, { aggiunge: [233, ...PIETRE_TARDE, 110, 326, 327] }],
  // Ponentopoli: strumenti che decidono una lotta sola.
  [12, { vende: [275, 268, ...UNA_VOLTA, ...UNA_VOLTA_QUINTA, ...BIJOU] }],
  // Roteolia: strategie e allenamento. Fortebrezza: bacche rare. Spiraria e Boreduopoli: i più forti.
  [31, { vende: [272, 273, 281, 269, ...ROCCE_DEL_CLIMA, 296, 286, 544, 278, 279, 280, 288, 295, 539, 543, 215, ...VIGOR] }],
  [17, { vende: [...SPINTE, 206, 207, 209, 210, 211, 212, ...RESISTENZE] }],
  [18, { vende: [234, 270, 540, 213, 268, 275, 253, 538] }],
  [14, { vende: [...SCELTA, 234, 270, 268, 275, 538, 540, 281, 213] }],
  // Centro commerciale del Percorso 9: un reparto per ogni cosa, e le MT più potenti.
  [20, { aggiunge: [...UNA_VOLTA, ...UNA_VOLTA_QUINTA, 63, 64] }],
  [23, { aggiunge: [38, 39, 40, 41, 29, 23, 154, 157, 158] }],
  [24, { mt: "finale" }],
  [25, { aggiunge: [14, 6, 8, 7, 13, 15, 10, 9, 11] }],
  [26, { aggiunge: [51, 50, 215, ...VIGOR, ...DOLCI] }],
  // Grecalopoli, Via Vittoria e Lega: tutto quello che serve per l'ultimo tratto.
  [29, { vende: [...I_PIU_FORTI, ...PER_TUTTI, ...SPINTE] }],
  [15, { vende: [...I_PIU_FORTI, 272, 273, 269, ...ROCCE_DEL_CLIMA, ...UNA_VOLTA, 541] }],
  [16, { vende: [...I_PIU_FORTI, ...PER_TUTTI, ...RINFORZI, 272, 273, 269, 541] }],
  // Dopo la storia: Quattroventi, Levantopoli, Zefiropoli, Mistralopoli, Città Nera e Foresta Bianca.
  [6, { vende: [...BACCHE, 158, 157, ...DOLCI, ...SPINTE, 206, 207, 209, 210, 211, 212] }],
  [7, { mt: "resto" }],
  [8, { vende: [...RINFORZI, ...PER_TUTTI, ...DI_UNA_SPECIE] }],
  [13, { vende: [...PIETRE, ...PIETRE_TARDE, 110, 326, 327, 221] }],
  [19, { vende: [...I_PIU_FORTI, ...PER_TUTTI, ...SPINTE, ...ROCCE_DEL_CLIMA, 269, 272, 273] }],
];

export interface NegoziMt {
  /** Il negozio di sole MT. A Rupepoli e a Fiordoropoli è un reparto, che può avere due banchi: supporto e attacchi. */
  principale: readonly number[];
  /** Un secondo negozio verso la fine, con le più potenti. */
  finale?: number;
  /** Dove finisce ciò che non sta altrove. */
  resto?: number;
}
/** Le MT del clima: poche, ma ci si costruisce una squadra intorno. */
const CLIMA = [241, 240, 201, 258];
/** Da quale fascia si pesca, a giro: così anche un negozio piccolo ha qualcosa per ogni portafoglio. */
const GIRO = [3, 2, 1, 4, 3, 2, 3, 1, 3, 0] as const;
export const MASSIMO_MT = 40;
/**
 * Divide le MT tra i negozi. `sue`: quelle che il gioco vendeva già, dovunque fossero: restano tutte in vendita.
 * Le altre cambiano con il seme, ma prima di tutto entrano le più utili. `mosse`: mossa di ogni MT.
 */
export function mtATappe(
  seme: string, { principale, finale, resto }: NegoziMt, sue: ReadonlyMap<number, readonly number[]>, quante: number, mosse: readonly number[], mondo: Mondo,
): Map<number, number[]> {
  const caso = casuale(seme, "negozi/mt");
  const fascia = (id: number) => fasciaDi(mosse[numeroDiMt(id) - 1]!);
  const originali = [...new Set([...sue.values()].flat())];
  // Ciò che qualcuno regala non si vende, a meno che il gioco non lo vendesse già.
  const regalata = (id: number) => REGALATE[mondo].includes(numeroDiMt(id));
  const libere: number[][] = [[], [], [], [], []];
  mosse.forEach((mossa, i) => {
    const id = strumentoMt(i + 1);
    if (!regalata(id) && !originali.includes(id)) libere[fasciaDi(mossa)]?.push(id);
  });
  for (const elenco of libere) {
    for (let i = elenco.length - 1; i > 0; i--) {
      const j = Math.floor(caso.numero() * (i + 1));
      [elenco[i], elenco[j]] = [elenco[j]!, elenco[i]!];
    }
  }
  const prendi = (voluta: number) => {
    // Vicino alla fascia voluta; le più potenti, se c'è un negozio per loro, aspettano lì.
    const ordine = [voluta, voluta - 1, voluta + 1, voluta - 2, voluta + 2, voluta - 3, voluta + 3, voluta - 4];
    return ordine.filter((f) => finale === undefined || f !== 4).map((f) => libere[f]).find((x) => x && x.length > 0)?.shift();
  };
  // Quelle vendute solo a storia finita, se le regala qualcuno, restano lì: prima toglierebbero il gusto al regalo.
  const dopo = resto === undefined ? [] : (sue.get(resto) ?? []).filter(regalata);
  // Le più potenti aspettano il secondo negozio, a meno che il gioco non le vendesse già qui.
  const qui = principale.flatMap((n) => sue.get(n) ?? []);
  const tardi = (id: number) => finale !== undefined && fascia(id) === 4 && !dopo.includes(id) && !qui.includes(id);
  const centro = originali.filter((id) => !tardi(id) && !dopo.includes(id));
  if (quante >= 30) {
    for (const id of libere[0]!.filter((x) => CLIMA.includes(mosse[numeroDiMt(x) - 1]!))) {
      centro.push(id);
      libere[0]!.splice(libere[0]!.indexOf(id), 1);
    }
  }
  for (let giro = 0; centro.length < quante; giro++) {
    const id = prendi(GIRO[giro % GIRO.length]!);
    if (id === undefined) break;
    centro.push(id);
  }
  const scelte = new Map<number, number[]>();
  if (principale.length === 1) scelte.set(principale[0]!, centro);
  else principale.forEach((n, i) => scelte.set(n, centro.filter((id) => Number(fascia(id) >= 3) === i)));
  if (finale !== undefined) scelte.set(finale, [...originali.filter(tardi), ...libere[4]!.splice(0)]);
  if (resto !== undefined) scelte.set(resto, [...dopo, ...libere.flat()].slice(0, 45));
  for (const elenco of scelte.values()) elenco.sort((a, b) => numeroDiMt(a) - numeroDiMt(b));
  return scelte;
}

/**
 * Negli altri giochi gli elenchi stanno nel codice, in uno spazio fisso: le città si dividono un elenco solo e ognuna ne
 * mostra una parte, sempre più lunga. Qui va dal più utile, perché se lo spazio non basta si tagliano gli ultimi.
 * Il secondo numero dice con quante medaglie si arriva dove lo si trova.
 */
type Voce = readonly [number, number];
const da = (medaglie: number, id: readonly number[]): Voce[] => id.map((x) => [x, medaglie]);
/** Rinforzi dei tipi più usati, poi gli altri. */
const [RINFORZI_COMUNI, RINFORZI_ALTRI] = [[249, 243, 239, 242, 246, 241, 251, 248], [247, 238, 250, 240, 237, 244, 222, 245]];
/** Nella quarta generazione il banco principale non si può allungare: qui ci sono anche Ball, Etere e il resto. */
const CITTA_QUARTA: readonly Voce[] = [
  ...da(0, [155, 50, 149, 151, 152, 150, 153, 154]), ...da(1, [158, 38]), ...da(2, [157]), ...da(6, [234, 270]), ...da(7, SCELTA),
  ...da(5, [275, 268]), ...da(3, [266, 267, 232]), ...da(2, RINFORZI_COMUNI), ...da(4, [40]), ...da(5, [273, 281, 272]), ...da(4, [13, 15]),
  ...da(6, [23, 29]), ...da(5, [269]), ...da(3, [217, 265]), ...da(1, [14, 6, 8]), ...da(2, RINFORZI_ALTRI), ...da(7, [41, 213]),
  ...da(4, [233, 253, 230]), ...da(5, [39, ...UNA_VOLTA]),
  ...da(6, ROCCE_DEL_CLIMA), ...da(3, [258, 236]),
];
/** In Nero e Bianco ciò che si consuma sta tutto sul banco principale. */
const CITTA_PRIMI: readonly Voce[] = [
  ...da(0, BACCHE), ...da(1, [158, 157]), ...da(6, [234, 270]), ...da(7, SCELTA), ...da(5, [275, 268]), ...da(3, [538, 266, 267, 232]), ...da(2, RINFORZI_COMUNI),
  ...da(6, [540]), ...da(5, [281, 541, 269, 273, 272]), ...da(3, [217, 265]), ...da(2, RINFORZI_ALTRI), ...da(7, [213]),
  ...da(6, ROCCE_DEL_CLIMA), ...da(3, [253, 230, 258, 236]),
];
const MASSIMO_CITTA: Record<Mondo, number> = { unima: 45, sinnoh: 48, johto: 48 };

/** Dove stanno le MT e quanto spazio prendono, a parità del resto, nei giochi con gli elenchi nel codice. */
export const MT_DEL_GIOCO: Record<Mondo, NegoziMt> = {
  unima: { principale: [11], finale: 23 }, sinnoh: { principale: [12, 13] }, johto: { principale: [7], finale: 20 },
};
/** Banchi degli altri giochi: `tappa` sono le medaglie, `era` che cosa ci si vendeva prima se il ripiano cambia. */
const banchi = (ripiano: BancoNelCodice["ripiano"], ...quali: readonly (readonly [number, number, BancoNelCodice["ripiano"]?])[]): BancoNelCodice[] => (
  quali.map(([negozio, tappa, era]) => ({ negozio, ripiano, tappa, ...(era ? { era } : {}) })));
/** Nell'ordine del viaggio: le istruzioni li elencano così. */
const inViaggio = (elenco: readonly BancoNelCodice[]) => [...elenco].sort((a, b) => a.tappa - b.tappa);
export const BANCHI_A_TAPPE: Record<Mondo, readonly BancoNelCodice[]> = {
  unima: inViaggio([
    // Quattroventi, Levantopoli, Zefiropoli, Austropoli, Sciroccopoli, Ponentopoli, Mistralopoli, Boreduopoli, Lega e dopo la storia.
    ...banchi("citta", [6, 0], [7, 0], [8, 1], [9, 2], [10, 3, "mt"], [12, 5, "mt"], [13, 6, "mt"], [14, 7], [15, 8], [16, 8], [17, 8], [18, 8]),
    ...banchi("mt", [11, 4], [23, 7]), ...banchi("erbe", [20, 4]), ...banchi("aromi", [21, 4]),
    ...banchi("lotta", [19, 7]), ...banchi("medicine", [22, 7]), ...banchi("ball", [24, 7]), ...banchi("vitamine", [25, 7]),
  ]),
  sinnoh: inViaggio([
    // Giubilopoli, Mineropoli, Giardinfiorito, Evopoli, Cuoripoli, Flemminia, Pratopoli, Memoride, Canalipoli, Nevepoli, Arenipoli, Lega.
    ...banchi("citta", [0, 0], [1, 0], [2, 1], [3, 1], [5, 2], [6, 3], [7, 4], [14, 5], [16, 5], [15, 6], [17, 7], [18, 8]),
    // Grande magazzino di Rupepoli: le MT al terzo piano, e nel sotterraneo le stesse bacche e gli stessi strumenti di Flemminia.
    ...banchi("mt", [12, 3], [13, 3]), ...banchi("citta", [19, 3, "bacche"]), ...banchi("erbe", [4, 1]), ...banchi("medicine", [8, 3]),
    ...banchi("ball", [9, 3]), ...banchi("lotta", [10, 3]), ...banchi("vitamine", [11, 3]),
  ]),
  johto: inViaggio([
    // Fiorpescopoli, Violapoli, Azalina, Amarantopoli, Olivinopoli, Zona Safari, Ebanopoli; poi Kanto, e un banco che nessuno usa.
    ...banchi("citta", [0, 0], [1, 0], [2, 1], [9, 3], [10, 4], [14, 5], [12, 7], [15, 8], [16, 8], [17, 8], [24, 8], [25, 8], [26, 8], [21, 8], [13, 8, "altro"]),
    // Centri commerciali di Fiordoropoli e, a Kanto, di Azzurropoli.
    ...banchi("mt", [7, 2], [20, 8]), ...banchi("medicine", [3, 2], [11, 4], [18, 8]), ...banchi("ball", [4, 2], [19, 8]),
    ...banchi("lotta", [5, 2], [22, 8]), ...banchi("vitamine", [6, 2], [23, 8]), ...banchi("erbe", [8, 2]),
    // Merce di sempre: Monte Luna e Mogania, prima e dopo il Team Rocket.
    ...banchi("altro", [27, 8], [28, 5], [29, 5]),
  ]),
};

/** Merce di ogni negozio nei giochi con gli elenchi nel codice. `quota`: da 1, tutto, verso 0, solo il più utile. */
export function merceATappe({ banchi: quali, evoluzioni, seme, mosse, mondo, principali: base }: Richiesta, quota: number): Map<number, number[]> {
  const parte = (elenco: readonly number[]) => elenco.slice(0, Math.max(0, Math.round(elenco.length * (quota * 2 - 1))));
  const citta = [...(mondo === "unima" ? CITTA_PRIMI : CITTA_QUARTA)].slice(0, Math.ceil(MASSIMO_CITTA[mondo] * quota)).sort((a, b) => b[1] - a[1]);
  const inMt = new Set([...MT_DEL_GIOCO[mondo].principale, MT_DEL_GIOCO[mondo].finale]);
  const sue = new Map(quali.map((b) => [b.negozio, b.merce.filter((id) => numeroDiMt(id) > 0)]));
  // Se il reparto delle MT non è quello previsto, le MT restano dov'erano.
  const mt = quali.filter((b) => b.ripiano === "mt" && inMt.has(b.negozio)).length >= MT_DEL_GIOCO[mondo].principale.length
    ? mtATappe(seme, MT_DEL_GIOCO[mondo], sue, Math.round(MASSIMO_MT * quota), mosse, mondo) : null;
  // Prima le aggiunte e in fondo la merce di sempre: due negozi con la stessa coda occupano lo spazio di uno.
  const vende = ({ negozio, ripiano, tappa, merce }: Richiesta["banchi"][number]): number[] => {
    const prima = merce.filter((id) => !messaggio(id));
    switch (ripiano) {
      case "citta": return mt || !merce.some((id) => numeroDiMt(id) > 0) ? citta.filter(([, dopo]) => dopo <= tappa).map(([id]) => id) : prima;
      case "mt": return mt?.get(negozio) ?? prima;
      case "medicine": return [...parte([29, 41, 39, 40, 38]), ...prima];
      case "ball": return [...parte([14, 6, 8, 13, 15, 10, 9, 7, 11].filter((id) => !prima.includes(id))), ...prima];
      case "vitamine": return [...parte([51, 50, ...VIGOR]).filter((id) => !prima.includes(id)), ...prima];
      case "erbe": return [...parte(RESISTENZE), ...prima];
      case "aromi": return [...parte([...PIETRE, 233, ...PIETRE_TARDE, 326, 327]), ...prima];
      case "lotta": return [...parte([...UNA_VOLTA, ...(mondo === "unima" ? UNA_VOLTA_QUINTA : [])]), ...prima];
      default: return prima.length > 0 ? prima : [...merce];
    }
  };
  return new Map<number, number[]>([
    ...(base ? principaliATappe(base, true).map((elenco, n): [number, number[]] => [n, elenco]) : []),
    ...quali.map((b) => {
      const strumenti = b.negozio === evoluzioni.negozio ? evoluzioni.strumenti : [];
      return [b.negozio, [...new Set([...strumenti, ...vende(b)])]] as [number, number[]];
    }),
  ]);
}
