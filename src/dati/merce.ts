// Che cosa vendono i negozi riforniti dai codici della versione 4: tutti i banchi pieni, qualcuno di sole MT, prezzi
// legati a quanto si guadagna in quel punto del viaggio. Qui ci sono solo gli elenchi: li mettono nel gioco
// `negozi.ts` (quinta generazione) e `negozi-quarta.ts`.
import { casuale } from "../random/rng.ts";

/** Prezzi dei negozi riforniti fino alla versione 3: non devono cambiare più. */
export const PREZZI: Readonly<Record<number, number>> = {
  50: 800, // Caramella Rara
  149: 100, 150: 100, 151: 100, 152: 100, 153: 100, // bacche contro un solo stato
  155: 100, 157: 600, 158: 400, // Baccarancia, Baccaprugna, Baccacedro
  237: 1500, 238: 1500, 239: 1500, 241: 1500, 242: 1500, 243: 1500, 244: 1500, 249: 1500, 251: 1500,
  275: 2000, 538: 4000, 268: 5000, 234: 8000, 270: 8000, 220: 9000, 287: 9000, 297: 9000,
  221: 2100, 226: 2100, 227: 2100, 233: 2100, 252: 2100,
};

export const tra = (da: number, a: number) => Array.from({ length: a - da + 1 }, (_, i) => da + i);
export const tutti = (id: readonly number[], prezzo: number) => Object.fromEntries(id.map((x) => [x, prezzo]));

/** Baccaliegia, Baccastagna, Baccapesca, Baccafrago, Baccaperina e Baccaki: una cura l'una. */
export const STATI = [...tra(149, 153), 156];
/** Bacche che dimezzano un colpo superefficace, una per tipo. */
export const RESISTENZE = tra(184, 200);
/** Bacche che danno una spinta quando restano pochi PS. */
export const SPINTE = tra(201, 205);
/** Tolgono punti base e rendono più affezionati. */
export const DOLCI = tra(169, 174);
/** Un tipo di attacco l'uno. Manca Metalcoperta, che serve per evolvere. */
export const RINFORZI = [251, 249, 243, 239, 242, 246, 241, 245, 237, 244, 248, 222, 238, 247, 250, 240];
export const BIJOU = tra(548, 564);
export const SCELTA = [220, 287, 297];
export const ROCCE_DEL_CLIMA = tra(282, 285);
export const PIETRE = [82, 83, 84, 85, 80, 81];
export const PIETRE_TARDE = [107, 108, 109];
const BALL = [14, 6, 8, 13, 15, 10, 9, 11, 7];

/** Prezzi in tutti i negozi. Chi non è qui costa quanto prima. Rivendendo si prende la metà: nessuno fa guadagnare. */
export const PREZZI_PIENI: Readonly<Record<number, number>> = {
  ...PREZZI,
  ...tutti(STATI, 100), 154: 500, ...tutti(RESISTENZE, 300), ...tutti(DOLCI, 500),
  ...tutti(SPINTE, 2500), 206: 2500, 207: 3000, 209: 2000, 210: 3000, 211: 800, 212: 800,
  ...tutti(RINFORZI, 1500), ...tutti(PIETRE, 2100), ...tutti(PIETRE_TARDE, 2100), 110: 2100, 326: 2100, 327: 2100,
  // Strumenti che si consumano, o che servono a pochi.
  214: 1000, 219: 1000, 271: 1000, 218: 1000, 228: 1000, 278: 1000, 286: 1000, 288: 1000, 295: 1000, 276: 1500, 277: 1500, 296: 1500,
  539: 1000, 541: 1000, 542: 1000, 543: 500, 544: 1000, 545: 1000, 546: 1000, 547: 1000, ...tutti(BIJOU, 400),
  // Strumenti da tenere per tutta la partita.
  217: 2500, 265: 2500, 230: 3000, 232: 3000, 253: 3000, 266: 3000, 267: 3000, 213: 4000, 281: 4000, 540: 5000,
  272: 2000, 273: 2000, 269: 2000, ...tutti(ROCCE_DEL_CLIMA, 2000),
};

/** Mosse delle MT dalla più modesta alla più ambita: ogni fascia ha il suo prezzo e il suo momento del viaggio. */
const FASCE: readonly (readonly number[])[] = [
  // Boato, clima, Turno, Echeggiavoce, Attrazione, Furto, Sbalzo, Bruciatutto…
  [468, 46, 241, 240, 258, 201, 496, 497, 213, 168, 374, 510, 219, 373, 259, 148, 477, 511, 502, 218, 244, 249, 526, 203, 278, 445, 290, 214, 522, 363],
  // Rocciotomba, Aeroassalto, Nitrocarica, Fossa, Protezione, Sostituto, Tuononda…
  [317, 332, 490, 488, 91, 474, 371, 269, 86, 113, 115, 207, 164, 216, 206, 263, 182, 237, 156, 365, 479, 451, 352, 331, 211, 351, 318, 289, 285, 138],
  // Breccia, Ombrartigli, Frana, Forbice X, Velenpuntura, Tossina, Fuocofatuo, Retromarcia…
  [280, 421, 157, 404, 398, 397, 360, 92, 261, 104, 555, 507, 433, 369, 525, 524, 514, 447, 523, 512, 521, 202, 231, 362, 409, 419, 355, 446, 264],
  // Dragartigli, Psicoshock, Energipalla, Palla Ombra, Fulmine, Lanciafiamme, Geloraggio, Danzaspada…
  [337, 473, 412, 247, 94, 430, 188, 482, 528, 85, 53, 58, 347, 339, 14, 503, 406, 399],
  // Terremoto, Pietrataglio, Focalcolpo, Bora, Fuocobomba, Tuono, Solarraggio, Iper Raggio…
  [89, 444, 411, 59, 126, 87, 76, 315, 63, 416, 153],
];
export type Fascia = 0 | 1 | 2 | 3 | 4;
export const fasciaDi = (mossa: number) => FASCE.findIndex((f) => f.includes(mossa));
/**
 * Nella quinta generazione una MT si usa sempre; nella quarta si consuma, quindi costa meno, a meno che chi gioca
 * non abbia acceso le MT infinite. Lì il negozio mostra solo quattro cifre.
 */
export type Uso = "sempre" | "una volta" | "infinite";
export const PREZZI_MT: Readonly<Record<Uso, readonly number[]>> = {
  sempre: [2000, 4000, 7000, 10000, 15000], "una volta": [1000, 2000, 3000, 5000, 6000], infinite: [2000, 4000, 6000, 8000, 9800],
};

export type Mondo = "unima" | "sinnoh" | "johto";
/**
 * MT che non si vendono: quelle dei capipalestra, che perderebbero il gusto, e a Unima quelle che si ricevono parlando
 * con qualcuno, perché nella borsa ne entra una sola per tipo. Da `res/field/scripts` di pokebw2 e dai testi dei giochi.
 */
export const REGALATE: Readonly<Record<Mondo, readonly number[]>> = {
  unima: [83, 9, 67, 76, 72, 78, 62, 79, 82, 55, 8, 18, 19, 21, 24, 27, 40, 54, 57, 59, 70, 86, 89, 95],
  sinnoh: [76, 86, 60, 55, 65, 91, 72, 57],
  johto: [51, 89, 45, 30, 1, 23, 7, 59, 80, 3, 34, 19, 84, 48, 50, 92],
};
const [PRIMA_MT, MT_FINALI] = [328, [618, 619, 620]];
/** Strumento di una MT, contando da uno. */
export const strumentoMt = (n: number) => (n <= 92 ? PRIMA_MT + n - 1 : MT_FINALI[n - 93]!);
export const numeroDiMt = (id: number) => (MT_FINALI.includes(id) ? 93 + MT_FINALI.indexOf(id) : id >= PRIMA_MT && id < PRIMA_MT + 92 ? id - PRIMA_MT + 1 : 0);

export interface BancoMt {
  negozio: number;
  fascia: Fascia;
  /** MT che ci si vendevano già. */
  sue: readonly number[];
}
/**
 * Sceglie le MT di ogni banco: quasi tutte della sua fascia, qualcuna più semplice e un paio più ambite, da sognare.
 * Cambiano con il seme e nessuna si ripete. `mosse`: mossa di ogni MT.
 */
export function mtInVendita(
  seme: string, banchi: readonly BancoMt[], quante: number, mosse: readonly number[], mondo: Mondo,
): Map<number, number[]> {
  const caso = casuale(seme, "negozi");
  const originali = new Set(banchi.flatMap((b) => b.sue));
  const libere: number[][] = FASCE.map(() => []);
  mosse.forEach((mossa, i) => {
    const id = strumentoMt(i + 1);
    if (!REGALATE[mondo].includes(i + 1) && !originali.has(id)) libere[fasciaDi(mossa)]?.push(id);
  });
  const pesca = (f: number) => {
    const elenco = libere[f] ?? [];
    return elenco.length > 0 ? elenco.splice(Math.floor(caso.numero() * elenco.length), 1)[0]! : null;
  };
  // Le MT di prima restano tutte: qualcuna si trova solo lì.
  const scelte = new Map(banchi.map((b) => [b.negozio, [...b.sue]]));
  // Un giro per volta tra tutti i banchi: se una fascia finisce, nessuno resta a mani vuote.
  for (let giro = 0; giro < quante; giro++) {
    for (const { negozio, fascia, sue } of banchi) {
      const mie = scelte.get(negozio)!;
      if (mie.length >= Math.max(quante, sue.length + 2)) continue;
      const voluta = giro % 4 === 1 ? fascia + 1 : giro % 4 === 3 ? fascia - 1 : fascia;
      const ordine = [voluta, fascia, fascia - 1, fascia + 1, fascia - 2, fascia + 2, fascia - 3, fascia + 3, 0, 1, 2, 3, 4];
      for (const f of ordine) {
        const id = pesca(f);
        if (id === null) continue;
        mie.push(id);
        break;
      }
    }
  }
  for (const elenco of scelte.values()) elenco.sort((a, b) => numeroDiMt(a) - numeroDiMt(b));
  return scelte;
}
/** Prezzo di uno strumento o di una MT. `prima`: quanto costa nel gioco. Una MT già in vendita non rincara mai. */
export function prezzoPieno(id: number, prima: number, { mosse, uso, giaVendute }: { mosse: readonly number[]; uso: Uso; giaVendute: ReadonlySet<number> }): number {
  const n = numeroDiMt(id);
  if (n === 0) return PREZZI_PIENI[id] ?? prima;
  const nuovo = PREZZI_MT[uso][fasciaDi(mosse[n - 1]!)] ?? prima;
  return giaVendute.has(id) ? Math.min(prima, nuovo) : nuovo;
}

/** Nero 2 e Bianco 2: qui gli elenchi si possono allungare, quindi ogni negozio ha il suo carattere. */
export type BancoPieno = { vende: readonly number[] } | { aggiunge: readonly number[] } | { fascia: Fascia };
const SEMPRE = [158, 157, 50];
/**
 * Ciò che serve sempre, in aggiunta sul banco principale: 0 medaglie, 1-2, 3-4, 5-6, 7, 8. Ogni gradino tiene anche
 * quello che c'era prima.
 */
const SUL_PRINCIPALE: readonly (readonly number[])[] = [
  [14, 155, 50], // Cura Ball, Baccarancia, Caramella Rara
  [6, 8, 158, 38], // Rete Ball, Esca Ball, Baccacedro, Etere
  [13, 15, 157, 154, 40, 275], // Scuro Ball, Velox Ball, Baccaprugna, Baccamela, Elisir, Focalnastro
  [9, 10, 7, 39, 23, 234], // Bis Ball, Timer Ball, Sub Ball, Etere Max, Ricarica Totale, Avanzi
  [11, 29], // Chic Ball, Revitalizzante Max
  [41], // Elisir Max
];
/** Banco principale a ogni gradino. `inFila`: ogni elenco è l'inizio del successivo, così nel codice ne basta uno. */
export function principali(originali: readonly (readonly number[])[], inFila: boolean): number[][] {
  let fila: number[] = [];
  return originali.map((merce, i) => {
    const nuovi = SUL_PRINCIPALE[i] ?? [];
    if (inFila) return (fila = [...new Set([...fila, ...merce, ...nuovi])]);
    return [...new Set([...merce, ...SUL_PRINCIPALE.slice(0, i + 1).flat()])];
  });
}
export const PIENI_SEGUITI: readonly (readonly [number, BancoPieno])[] = [
  // Alisopoli, Venturia, Zondopoli.
  [27, { vende: [155, ...STATI, 154, 50, 14, 63, 64, 218, 228] }],
  [30, { vende: [155, 158, 50, ...RINFORZI] }],
  [28, { fascia: 0 }],
  // Austropoli, Sciroccopoli.
  [9, { vende: [...SEMPRE, 154, 275, 538, 217, 230, 232, 253, 265, 266, 267, 276, 277, 229, ...PIETRE, 14, 6, 8] }],
  [10, { fascia: 1 }],
  // Libecciopoli: Centro Pokémon, erbe e aromi del mercato.
  [11, { vende: [...SEMPRE, 154, 268, 540, 541, 542, 547, 545, 546, ...BIJOU, 6, 8, 13] }],
  [21, { aggiunge: RESISTENZE }],
  [22, { aggiunge: [...PIETRE_TARDE, 110, 326, 327] }],
  // Ponentopoli, Roteolia, Spiraria, Fortebrezza.
  [12, { fascia: 2 }],
  [31, { vende: [...SEMPRE, 154, 281, 272, 273, 271, 214, 219, 296, 278, 288, 286, 295, 539, 543, 544, 215, ...tra(289, 294), 14, 8, 13] }],
  [18, { vende: [...SEMPRE, 154, 234, 270, 268, 269, ...ROCCE_DEL_CLIMA, 275, 213, 11, 7, 6] }],
  [17, { fascia: 3 }],
  // Centro commerciale del Percorso 9.
  [20, { aggiunge: [271, 214, 219, 541, 542, 545, 546, 547, 63, 64] }],
  [23, { aggiunge: [38, 39, 40, 41, 29, 154, 157, 158] }],
  [24, { fascia: 4 }],
  [25, { aggiunge: BALL }],
  [26, { aggiunge: [51, 50, ...DOLCI] }],
  // Boreduopoli, Grecalopoli, Via Vittoria, Lega.
  [14, { vende: [...SEMPRE, 154, 29, ...SCELTA, 234, 270, 275, 268, 538, 540, 281, 13, 10, 15] }],
  [29, { vende: [...SEMPRE, 154, ...SPINTE, 206, 207, 209, 210, 211, 212, ...SCELTA, 11, 7, 6] }],
  [15, { vende: [...SEMPRE, 154, 23, 29, 39, 41, 234, 270, ...SCELTA, 275, 268, 13, 15, 10] }],
  [16, { vende: [...SEMPRE, 154, 23, 29, 39, 41, 234, 270, ...SCELTA, 275, 268, 538, 540, 541, 213, ...SPINTE, 13, 15, 10] }],
  // Dopo la storia: Quattroventi, Levantopoli, Zefiropoli, Mistralopoli, Città Nera e Foresta Bianca.
  [6, { vende: [155, ...SEMPRE, 154, ...STATI, ...DOLCI, 9, 8, 15] }],
  [7, { fascia: 4 }],
  [8, { vende: [...SEMPRE, 154, ...RINFORZI, 266, 267, 276, 277] }],
  [13, { vende: [...SEMPRE, 154, ...PIETRE, ...PIETRE_TARDE, 110, 326, 327, 221, 13, 10, 15] }],
  [19, { vende: [...SEMPRE, 154, 234, 270, ...SCELTA, 268, 538, 540, 275, 232, 253, 230, 217, 213, ...SPINTE] }],
];

/**
 * Negli altri giochi gli elenchi stanno nel codice, in uno spazio fisso. Le città si dividono un elenco solo: ognuna ne
 * mostra una parte, sempre più lunga andando avanti. Dal più utile: se lo spazio non basta si tagliano gli ultimi.
 * Il secondo numero è la tappa da cui lo si trova, da 0 a 7.
 */
const DELLE_CITTA: readonly (readonly [number, number])[] = [
  // Quello che serve sempre: cure, Ball, etere ed elisir.
  [155, 0], [50, 0], [158, 1], [14, 0], [157, 2], [38, 0], [6, 1], [8, 1], [275, 2], [40, 3], [13, 3], [234, 5], [270, 5], [23, 5], [29, 5],
  [154, 1], [15, 4], [39, 5], [41, 7], [268, 4], [149, 0], [152, 0], [153, 0], [150, 0], [151, 0],
  // Poi ciò che rende diversa una squadra dall'altra.
  [251, 1], [249, 1], [243, 1], [239, 1], [242, 2], [241, 2], [217, 2], [220, 7], [287, 7], [297, 7], [82, 2], [84, 2], [83, 3], [85, 3],
  [10, 5], [9, 5], [232, 3], [253, 4], [266, 4], [267, 4],
];
const SOLO_QUINTA: readonly (readonly [number, number])[] = [[538, 2], [540, 4], [541, 3]];
/** Quanti oggetti al massimo in un elenco nel codice: è lo spazio che gli riserva il gioco. */
const MASSIMO_CITTA = 45;

export type Ripiano = "citta" | "medicine" | "ball" | "lotta" | "vitamine" | "erbe" | "aromi" | "bacche" | "mt" | "altro";
/** Un banco secondario: che cosa vende e, per città e MT, a che punto del viaggio si arriva lì. */
export interface BancoNelCodice {
  negozio: number;
  ripiano: Ripiano;
  tappa: number;
  /** Che cosa ci si vendeva prima, se dalla versione 7 il ripiano è un altro. */
  era?: Ripiano;
}

export const messaggio = (id: number) => id >= 137 && id <= 148;
const speciale = (id: number) => id >= 1 && id <= 16;
/** Che cosa ci deve essere in origine su quel ripiano: se non torna, il negozio non è quello previsto e non si tocca. */
const RICONOSCI: Record<Ripiano, (merce: readonly number[]) => boolean> = {
  citta: (m) => m.every((id) => messaggio(id) || speciale(id)),
  medicine: (m) => m.includes(17) && m.includes(26),
  ball: (m) => m.includes(4) && !m.includes(17),
  lotta: (m) => m.includes(57) && m.includes(59),
  vitamine: (m) => m.includes(45) && m.includes(46),
  erbe: (m) => m.includes(34) && m.includes(36),
  aromi: (m) => m.includes(254) || m.includes(314),
  bacche: (m) => m.every((id) => id >= 149 && id <= 212),
  mt: (m) => m.every((id) => numeroDiMt(id) > 0),
  altro: () => true,
};
/** Il ripiano giusto per quella merce: "altro", cioè merce di sempre, se non è quella prevista. */
export const ripianoDi = ({ ripiano, era }: BancoNelCodice, merce: readonly number[]): Ripiano => (
  // Un banco di MT può nascere anche dove prima c'erano messaggi e Ball.
  RICONOSCI[era ?? ripiano](merce) || (ripiano === "mt" && RICONOSCI.citta(merce)) ? ripiano : "altro");

export interface Richiesta {
  banchi: readonly (BancoNelCodice & { merce: readonly number[] })[];
  /** Negozio in cui vanno gli strumenti per evolvere, che ci devono stare tutti. */
  evoluzioni: { negozio: number; strumenti: readonly number[] };
  seme: string;
  mosse: readonly number[];
  mondo: Mondo;
  /** Banco principale a ogni gradino di medaglie, se anche lui sta tra questi elenchi: sono i negozi da 0 in su. */
  principali?: readonly (readonly number[])[];
}
/** Merce di ogni negozio. `quota`: da 1, tutto, verso 0, solo il più utile. */
export function merceDi({ banchi, evoluzioni, seme, mosse, mondo, principali: base }: Richiesta, quota: number): Map<number, number[]> {
  // Se lo spazio è poco, il primo taglio tocca alle aggiunte dei banchi che erano già pieni.
  const parte = (elenco: readonly number[]) => elenco.slice(0, Math.max(0, Math.round(elenco.length * (quota * 2 - 1))));
  const quinta = mondo === "unima";
  const citta = [...(quinta ? SOLO_QUINTA : []), ...DELLE_CITTA].slice(0, Math.ceil(MASSIMO_CITTA * quota))
    .sort((a, b) => b[1] - a[1]);
  const mt = mtInVendita(seme, banchi.filter((b) => b.ripiano === "mt").map(({ negozio, tappa, merce }) => (
    { negozio, fascia: tappa as Fascia, sue: merce.filter((id) => numeroDiMt(id) > 0) })), Math.max(5, Math.round(11 * quota)), mosse, mondo);
  // Prima le aggiunte e in fondo la merce di sempre: due negozi con la stessa coda occupano lo spazio di uno.
  const vende = ({ negozio, ripiano, tappa, merce }: Richiesta["banchi"][number]): number[] => {
    const prima = merce.filter((id) => !messaggio(id));
    switch (ripiano) {
      case "citta": return citta.filter(([, da]) => da <= tappa).map(([id]) => id);
      case "mt": return mt.get(negozio)!;
      case "medicine": return [...prima, ...parte([39, 41, 29, 38, 40, 154, 157, 158])];
      case "ball": return [...prima.filter((id) => !BALL.includes(id)), ...parte(BALL)];
      case "vitamine": return [...prima, ...parte([51, 50])];
      case "erbe": return [...prima, ...parte(RESISTENZE)];
      case "bacche": return [...prima, ...parte(SPINTE)];
      case "altro": return prima.length > 0 ? prima : [...merce];
      case "aromi": return [...parte([...PIETRE_TARDE, 326, 327]), ...prima];
      case "lotta": return [...parte([271, 214, 219, ...(quinta ? [541, 542, 547, 545, 546] : [])]), ...prima];
    }
  };
  return new Map<number, number[]>([
    ...(base ? principali(base, true).map((elenco, n): [number, number[]] => [n, elenco]) : []),
    ...banchi.map((b) => {
      const strumenti = b.negozio === evoluzioni.negozio ? evoluzioni.strumenti : [];
      return [b.negozio, [...new Set([...strumenti, ...vende(b)])]] as [number, number[]];
    }),
  ]);
}

/** Uno spazio nel codice in cui si possono scrivere elenchi di strumenti, in byte. */
export interface Spazio { inizio: number; fine: number }
/** Unisce gli spazi degli elenchi vecchi che si toccano; tra due può esserci una coppia di zeri. */
export function unisci(spazi: readonly Spazio[], vuoto: (pos: number) => boolean): Spazio[] {
  const uniti: Spazio[] = [];
  for (const s of [...spazi].sort((a, b) => a.inizio - b.inizio)) {
    const ultimo = uniti.at(-1);
    if (ultimo && (s.inizio <= ultimo.fine || (s.inizio === ultimo.fine + 2 && vuoto(ultimo.fine)))) ultimo.fine = Math.max(ultimo.fine, s.fine);
    else uniti.push({ ...s });
  }
  return uniti;
}
/**
 * Trova un posto a ogni elenco, dal più lungo. Un elenco che si trova già dentro un altro non occupa spazio.
 * Restituisce la posizione di ognuno; null se non ci stanno.
 */
export function sistema(elenchi: ReadonlyMap<number, readonly number[]>, spazi: readonly Spazio[]): Map<number, number> | null {
  const liberi = spazi.map((s) => ({ ...s }));
  const messi: { pos: number; voci: readonly number[] }[] = [];
  const posizioni = new Map<number, number>();
  for (const [negozio, voci] of [...elenchi].sort((a, b) => b[1].length - a[1].length)) {
    let pos = -1;
    for (const m of messi) {
      const da = m.voci.findIndex((_, i) => i + voci.length <= m.voci.length && voci.every((id, k) => m.voci[i + k] === id));
      if (da >= 0) pos = m.pos + da * 2;
      if (pos >= 0) break;
    }
    if (pos < 0) {
      const [dove] = liberi.filter((s) => s.fine - s.inizio >= voci.length * 2).sort((a, b) => (a.fine - a.inizio) - (b.fine - b.inizio));
      if (!dove) return null;
      pos = dove.inizio;
      dove.inizio += voci.length * 2;
      messi.push({ pos, voci });
    }
    posizioni.set(negozio, pos);
  }
  return posizioni;
}
/** Prova con tutta la merce, poi con sempre meno, finché ci sta. `chiusura`: quello che il gioco vuole in fondo a ogni elenco. */
export function riempiSpazi(richiesta: Richiesta, spazi: readonly Spazio[], chiusura: readonly number[] = [], componi: typeof merceDi = merceDi) {
  for (let quota = 1; quota > 0.1; quota -= 0.04) {
    const merce = componi(richiesta, quota);
    const posizioni = sistema(new Map([...merce].map(([n, voci]) => [n, [...voci, ...chiusura]])), spazi);
    if (posizioni) return { merce, posizioni };
  }
  return null;
}
