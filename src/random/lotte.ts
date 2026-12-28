import { scriviU16, u16, type Byte } from "../core/binario.ts";
import type { Narc } from "../core/narc.ts";
import { CON_MOSSE, CON_STRUMENTO, passo, postiSquadra } from "../dati/allenatori.ts";
import type { DatiMosse } from "../dati/mosse.ts";
import { BABY, LEGGENDARI, tipiVeri, type Specie } from "../dati/specie.ts";
import { QUINTA, type Generazione } from "../giochi/generazioni.ts";
import type { LimitiSquadre } from "../giochi/profili.ts";
import {
  analizzaFamiglie, evolvi, pisoForza, pisoPotenza, tettoForza, tettoPotenza, type Famiglie,
} from "./famiglie.ts";
import type { Sfidanti } from "./giocatore.ts";
import { mosseStudiate } from "./mosse-studiate.ts";
import { scala } from "./livelli.ts";
import { poolSpecie } from "./percorsi.ts";
import type { Opzioni } from "./opzioni.ts";
import { casuale, type Casuale } from "./rng.ts";
import { regolePer } from "./strategia.ts";
import type { NomeStruttura } from "./strutture.ts";
import { tradisce, traditrice } from "./traditrici.ts";
import {
  IN_COPPIA, INTELLIGENZA_PIENA, squadraStudiata, type Appuntamento, type MemoriaRivale, type Mondo,
} from "./studiate.ts";

export interface RiepilogoLotte {
  allenatori: number;
  livelliCambiati: number;
  sostituiti: number;
  /** Pokémon in più rispetto alle squadre originali. */
  aggiunti: number;
  /** Squadre finali degli allenatori in cui è cambiato qualcosa. */
  squadre: { allenatore: number; pokemon: { specie: number; livello: number }[]; stima?: number; strategia?: NomeStruttura }[];
}

const NESSUN_LIMITE: LimitiSquadre = { primeLotte: [], insieme: [], boss: [], fissi: [] };
const NESSUNA_MOSSA: DatiMosse = {
  mossa: () => ({ tipo: 0, categoria: 0, potenza: 0, precisione: 0, priorita: 0, colpi: 1 }), note: () => [], potenza: () => 50, mt: [], cuordileone: null,
};

export interface Contesto {
  mosse?: DatiMosse;
  limiti?: LimitiSquadre;
  /** I tre starter proposti: il rivale usa uno dei due che restano. */
  starter?: readonly number[];
  /** Le squadre che chi gioca può avere, per dare ai boss la forza giusta. */
  sfidanti?: Sfidanti | null;
  /** Punto della storia in cui si incontra ogni boss. */
  appuntamenti?: ReadonlyMap<number, Appuntamento>;
  /** Vero se gli script del gioco sono stati corretti e gli avversari sanno preparare il campo. */
  aperture?: boolean;
  /** Vero se i Pokémon degli avversari avranno punti allenamento. */
  allenati?: boolean;
  generazione?: Generazione;
  /** Riceve quante squadre sono pronte, da 0 a 1. */
  avanza?: (parte: number) => void;
}

/** I boss sono più forti degli altri, e il loro ultimo Pokémon ancora di più. */
const FATTORE_BOSS: Record<number, number> = { 1: 1, 2: 1.1 };
const FATTORE_ASSO = 1.1;
/** Con la Normale, i capi della storia e il Campione: nel gioco originale sono le lotte più dure di tutte. */
const FATTORE_FINALE = 1.2;
/** Quanto la forza può allontanarsi da quella voluta; nel finale poco, così non capitano compagni deboli. */
const [DISTANZA, DISTANZA_FINALE] = [0.15, 0.06];
/** I Pokémon dei boss possono evolversi qualche livello prima, come spesso nel gioco originale. */
const ANTICIPO_BOSS = 3;

/** Forza dei Pokémon casuali rispetto a quelli originali, per livello di lotta. */
const FATTORE_FORZA: Record<number, number> = { 1: 0.85, 2: 1 };

/** Con la Normale, valori individuali minimi (0-255). Nel gioco originale i più sono a 0. */
const VALORI_MINIMI = 60;
const VALORI_MINIMI_BOSS = 150;
const VALORI_FINALE = 250;
/** Nel finale una cura in più, nel primo dei quattro posti liberi della scheda. */
const [POSTI_CURE, RICARICA_TOTALE] = [[4, 6, 8, 10], 23] as const;
/** Sotto questo livello chi gioca ha solo lo starter: gli allenatori restano semplici. */
const LIVELLO_STUDIATE = 6;
/** Da questo livello niente baby, nemmeno con la Facile. */
const LIVELLO_ADULTI = 20;
/** Da questo livello l'ultimo Pokémon ha una bacca che cura. */
const LIVELLO_BACCHE = 10;
const BACCARANCIA = 155;
const BACCACEDRO = 158;

/** Il tipo comune a tutta la squadra, per chi è specializzato (es. i capipalestra). */
export function tipoDiSquadra(squadra: readonly Specie[]): number | null {
  if (squadra.length < 2) return null;
  return tipiVeri(squadra[0]!).find((t) => squadra.every((s) => tipiVeri(s).includes(t))) ?? null;
}

interface Memoria extends MemoriaRivale {
  /** Linea dello starter: 0 Erba, 1 Fuoco, 2 Acqua. */
  linea: number;
}

/** Da questo livello originale rivali e lotte di storia si preparano come i boss: prima chi gioca ha troppo poco. */
const LIVELLO_IMPORTANTE = 14;
/** Aggiunge rivali e lotte di storia agli appuntamenti: valgono quanto la prima palestra che ha almeno il loro livello. */
function conImportanti(
  appuntamenti: ReadonlyMap<number, Appuntamento>, chi: readonly number[], limiti: LimitiSquadre, record: Narc, squadre: Narc,
): Map<number, Appuntamento> {
  const livello = (id: number) => {
    const [scheda, squadra] = [record.file[id], squadre.file[id]];
    return scheda && squadra ? Math.max(0, ...postiSquadra(scheda, squadra).map((pos) => squadra[pos + 2]!)) : 0;
  };
  const tappe = [...appuntamenti].filter(([, a]) => !a.altro && a.comeTappa === undefined && !(a.finale === "compagno" && !a.lega))
    .map(([id, a]) => ({ ...a, livello: livello(id) })).sort((a, b) => a.tappa - b.tappa);
  const nuovi = new Map(appuntamenti);
  for (const id of chi) {
    const suo = livello(id);
    if (nuovi.has(id) || limiti.insieme.includes(id) || suo < LIVELLO_IMPORTANTE) continue;
    const vicina = tappe.find((a) => a.livello >= suo) ?? tappe.at(-1);
    if (vicina) nuovi.set(id, { tappa: vicina.tappa, altro: true, ...(vicina.hardcore !== undefined ? { hardcore: vicina.hardcore } : {}) });
  }
  return nuovi;
}

/**
 * Il rivale si riconosce dallo starter: stessa classe di allenatore e stessa linea
 * sono la stessa persona nella stessa partita. Restituisce gli allenatori in ordine
 * di livello, ognuno con la memoria condivisa delle scelte.
 */
function trovaRivali(record: Narc, squadre: Narc, seme: string, primo: number, soloQuesti?: readonly number[]): [number, Memoria][] {
  const memorie = new Map<string, Memoria>();
  const rivali: [number, Memoria, number][] = [];
  for (let id = 1; id < record.file.length && id < squadre.file.length; id++) {
    if (soloQuesti && !soloQuesti.includes(id)) continue;
    const squadra = squadre.file[id]!;
    const posizioni = postiSquadra(record.file[id]!, squadra);
    const starter = posizioni.map((pos) => u16(squadra, pos + 4))
      .find((s) => s >= primo && s < primo + 9); // tre linee da tre specie
    if (starter === undefined) continue;
    const linea = Math.floor((starter - primo) / 3);
    const chiave = `${record.file[id]![1]}/${linea}`;
    const memoria = memorie.get(chiave) ?? { linea, caso: casuale(seme, `rivale/${chiave}`), scelte: new Map() };
    memorie.set(chiave, memoria);
    rivali.push([id, memoria, Math.max(...posizioni.map((pos) => squadra[pos + 2]!))]);
  }
  return rivali.sort((a, b) => a[2] - b[2] || a[0] - b[0]).map(([id, memoria]) => [id, memoria]);
}

/** Grandezza minima della squadra con "crescente": [sotto questo livello, quanti Pokémon]. */
const CRESCENTE = [[10, 2], [20, 3], [35, 4], [50, 5], [Infinity, 6]] as const;

/**
 * Come sopra con "Squadre piene": sei per tutti dalla terza palestra circa. I boss ne hanno cinque già dalla prima: con sei,
 * in Hardcore, le prime due palestre diventavano un muro (un esperto le vinceva meno di una volta su dieci).
 */
const PIENE = [[6, 2], [10, 3], [14, 4], [20, 5], [Infinity, 6]] as const;
const PIENE_BOSS = [[6, 2], [10, 3], [20, 5], [Infinity, 6]] as const;
/** "A sorpresa": metà degli allenatori non cambia, gli altri ne hanno uno o due in più, qualcuno la squadra piena. */
const SORPRESE = [[0.5, 0], [0.72, 1], [0.88, 2], [1, 6]] as const;

/**
 * Dalla versione 7 le scelte partono dalla squadra che la difficoltà dà già (`base`), mai da quella originale: prima "1 in
 * più" e "Sempre di più" toglievano Pokémon ai boss di Difficile e Hardcore, che ne hanno già di più.
 */
export function quantiDallaSette(
  id: number, livelli: readonly number[], o: Pick<Opzioni, "lotte" | "aggiunte" | "seme">, limiti: LimitiSquadre, base: number,
): number {
  const massimo = Math.max(...livelli);
  if (o.lotte === 0 || massimo <= 1 || o.aggiunte === "nessuno" || limiti.primeLotte.includes(id)) return 0;
  const piena = (limiti.boss.includes(id) ? PIENE_BOSS : PIENE).find(([sotto]) => massimo < sotto)![1];
  const dado = casuale(o.seme, `sorpresa/${id}`).numero();
  const voluti = {
    auto: base, uno: base + 1, due: base + 2, piene: piena,
    crescente: CRESCENTE.find(([sotto]) => massimo < sotto)![1],
    sorpresa: base + SORPRESE.find(([fino]) => dado < fino)![1],
  }[o.aggiunte];
  // Nei primi percorsi chi gioca ha due o tre Pokémon: nessuna scelta va oltre "Squadre piene".
  const tetto = limiti.insieme.includes(id) ? 3 : piena;
  return Math.max(base, Math.min(voluti, tetto)) - livelli.length;
}

/** Quanti Pokémon aggiungere: pochi all'inizio, quando anche chi gioca ne ha uno o due. Fino alla versione 6. */
export function quantiInPiu(
  id: number, livelli: readonly number[], o: Pick<Opzioni, "lotte" | "aggiunte">, limiti: LimitiSquadre,
): number {
  const massimo = Math.max(...livelli);
  // Lotte 0: squadre originali. Livello 1: voci segnaposto del gioco.
  if (o.lotte === 0 || massimo <= 1 || limiti.primeLotte.includes(id)) return 0;
  // Con la Normale nessuno resta con un solo Pokémon, e i boss ne hanno uno in più.
  const auto = o.lotte === 2 && (livelli.length === 1 || limiti.boss.includes(id)) ? 1 : 0;
  const inPiu = {
    auto, nessuno: 0, uno: 1, due: 2,
    crescente: CRESCENTE.find(([sotto]) => massimo < sotto)![1] - livelli.length, sorpresa: 0, piene: 0,
  }[o.aggiunte];
  const tetto = Math.min(
    limiti.insieme.includes(id) ? 3 : 6,
    massimo < 6 ? 2 : massimo < 10 && o.aggiunte !== "crescente" ? inPiu + 1 : 6,
  );
  return Math.max(0, Math.min(inPiu, tetto - livelli.length));
}

/**
 * Inserisce i Pokémon in più prima dell'ultimo, che di solito è il più forte. Partono come copie
 * di un compagno, senza strumento e sotto il livello più alto; la specie si sceglie dopo.
 */
function allarga(scheda: Byte, squadra: Byte, quanti: number, caso: Casuale): [Byte, Byte] {
  const lungo = passo(scheda[0]!);
  const pezzi = postiSquadra(scheda, squadra).map((pos) => squadra.slice(pos, pos + lungo));
  const livelli = pezzi.map((p) => p[2]!);
  const alto = Math.max(1, Math.max(...livelli) - 1);
  const basso = Math.min(alto, ...livelli);
  const nuovi = Array.from({ length: quanti }, () => {
    const copia = caso.scegli(pezzi).slice();
    copia[2] = basso + Math.floor(caso.numero() * (alto - basso + 1));
    if (scheda[0]! & CON_STRUMENTO) scriviU16(copia, 8, 0);
    return copia;
  });
  pezzi.splice(-1, 0, ...nuovi);
  const risultato = new Uint8Array(lungo * pezzi.length);
  pezzi.forEach((p, i) => risultato.set(p, i * lungo));
  const nuovaScheda = scheda.slice();
  nuovaScheda[3] = pezzi.length;
  return [nuovaScheda, risultato];
}

interface Ricerca {
  forza: number;
  livello: number;
  /** Livello con cui si controllano le evoluzioni. */
  livelloEvoluzioni: number;
  tipo: number | null;
  usati: ReadonlySet<number>;
  /** Tipi già in squadra: variandoli, una sola mossa non basta per tutti. */
  tipiUsati: ReadonlySet<number>;
  /** Con la Facile si accettano anche avversari deboli. */
  deboli: boolean;
  finale: boolean;
}

function scegliAvversario(
  r: Ricerca, pool: readonly Specie[], famiglie: Famiglie, caso: Casuale, mosse: DatiMosse,
): number {
  const { livello } = r;
  const possibili = pool.filter(
    (s) => famiglie.livelloMinimo[s.id]! <= r.livelloEvoluzioni && s.forza <= tettoForza(livello),
  );
  const leali = (s: Specie) => mosse.potenza(s.id, livello) <= tettoPotenza(livello);
  // Anche con la Facile chi sfida deve poter attaccare: una lotta contro Ruggito e basta non diverte nessuno.
  const attacca = (s: Specie) => mosse.potenza(s.id, livello) > 0;
  const minacciosi = (s: Specie) => (r.deboli ? livello < LIVELLO_ADULTI || !BABY.has(s.id) : !BABY.has(s.id) && s.forza >= pisoForza(livello) &&
    mosse.potenza(s.id, livello) >= pisoPotenza(livello) && Math.max(s.attacco, s.attaccoSpeciale) >= 45);
  const delTipo = (s: Specie) => r.tipo === null || s.tipi.includes(r.tipo);
  const varia = (s: Specie) => r.tipo !== null || !s.tipi.some((t) => r.tipiUsati.has(t));
  const nuovi = (s: Specie) => !r.usati.has(s.id);
  // Dai criteri completi a quelli minimi: il tipo degli specialisti è l'ultimo a cadere.
  const gradini: ((s: Specie) => boolean)[][] = [
    [delTipo, nuovi, leali, attacca, minacciosi, varia], [delTipo, nuovi, leali, attacca, minacciosi], [delTipo, nuovi, leali, attacca],
    [delTipo, leali, attacca], [delTipo, attacca], [leali, attacca], [delTipo], [],
  ];
  let candidate: readonly Specie[] = [];
  for (const g of gradini) if (candidate.length === 0) candidate = possibili.filter((s) => g.every((f) => f(s)));
  if (candidate.length === 0) candidate = pool;
  // Tutte quelle vicine alla forza voluta, con un minimo per la varietà.
  const distanza = (s: Specie) => Math.abs(s.forza - r.forza);
  const ordinate = [...candidate].sort((a, b) => distanza(a) - distanza(b));
  const entro = ordinate.filter((s) => distanza(s) <= r.forza * (r.finale ? DISTANZA_FINALE : DISTANZA)).length;
  return caso.scegli(ordinate.slice(0, Math.max(r.tipo === null ? 20 : 5, entro))).id;
}

/**
 * Lotte 0: squadre originali (cambiano solo i livelli, se richiesto). 1 Facile e 2 Normale: squadre casuali, dalla
 * Normale con mosse scelte e una bacca sull'ultimo. 3 Difficile e 4 Hardcore: squadre studiate, in `studiate.ts`.
 * Il rivale tiene e fa evolvere i suoi Pokémon. Con le Lotte 0 cambia solo il suo starter, se gli starter sono nuovi.
 * `o.aggiunte` decide quanti Pokémon in più. Modifica `squadre.file` e `record.file`.
 */
export function generaLotte(
  record: Narc, squadre: Narc, specie: readonly Specie[], o: Opzioni,
  {
    mosse = NESSUNA_MOSSA, limiti = NESSUN_LIMITE, generazione = QUINTA, starter = generazione.starter, sfidanti = null,
    appuntamenti = new Map(), aperture = false, allenati = false, avanza = () => {},
  }: Contesto = {},
): RiepilogoLotte {
  const { potenza } = mosse;
  const riepilogo: RiepilogoLotte = {
    allenatori: 0, livelliCambiati: 0, sostituiti: 0, aggiunti: 0, squadre: [],
  };
  const starterNuovi = starter.some((s, i) => s !== generazione.starter[i]);
  if (o.lotte === 0 && o.livelli === 0 && !starterNuovi) return riepilogo;
  const casuali = o.lotte > 0;
  const pool = poolSpecie(specie, o.leggendari === "si");
  const famiglie = analizzaFamiglie(specie);
  const regole = regolePer(o);
  const mondo: Mondo | null = regole ? {
    iniziali: generazione.starter[0],
    o, regole, specie, pool, leggendari: poolSpecie(specie, true).filter((s) => LEGGENDARI.has(s.id)),
    famiglie, mosse, limiti, sfidanti, appuntamenti, usate: new Map(), aperture, allenati, generazione,
  } : null;

  // Prima i rivali, dalla lotta più facile alla più difficile: ogni squadra parte dalla precedente.
  const rivali = new Map(casuali || starterNuovi ? trovaRivali(record, squadre, o.seme, generazione.starter[0], limiti.rivali) : []);
  if (mondo && regole!.importanti !== undefined) mondo.appuntamenti = conImportanti(appuntamenti, [...rivali.keys(), ...(limiti.importanti ?? [])], limiti, record, squadre);
  for (const { linea, scelte } of rivali.values()) {
    scelte.set(famiglie.famiglia[generazione.starter[linea]!]!, starter[linea]!);
  }
  const tutti = Array.from({ length: Math.min(record.file.length, squadre.file.length) }, (_, id) => id);
  const ordine = [...rivali.keys(), ...tutti.filter((id) => id > 0 && !rivali.has(id))];

  /** Forza a fine crescita. Combee, per esempio, si evolve solo se femmina: resta debole. */
  const primaScelta: Casuale = { numero: () => 0, scegli: (elenco) => elenco[0]! };
  const forzaRaggiungibile = (s: number) => specie[evolvi(s, 100, specie, primaScelta)]!.forza;
  /** Il rivale si tiene il Pokémon: contano anche le mosse che imparerà nelle prossime lotte. */
  const onestoFinoA15 = (s: number, da: number) => {
    for (let l = da; l < 16; l++) if (potenza(s, l) > tettoPotenza(l)) return false;
    return o.lotte === 1 ? potenza(s, da) > 0 : !BABY.has(s) && potenza(s, da) >= pisoPotenza(da);
  };

  for (const [fatte, id] of ordine.entries()) {
    avanza(fatte / ordine.length);
    let scheda = record.file[id]!;
    let squadra = squadre.file[id]!.slice();
    let posizioni = postiSquadra(scheda, squadra);
    if (posizioni.length === 0) continue;
    const memoria = rivali.get(id);
    const boss = limiti.boss.includes(id);
    const fisso = limiti.fissi.includes(id);
    const primaLotta = limiti.primeLotte.includes(id);
    const finale = o.lotte === 2 && appuntamenti.get(id)?.culmine === true;
    const livelliPrima = posizioni.map((pos) => squadra[pos + 2]!);
    const massimo = Math.max(...livelliPrima);
    // Il tipo si legge prima delle aggiunte: due copie dello stesso Pokémon non fanno uno specialista.
    const tipo = limiti.temi?.[id] ?? tipoDiSquadra(posizioni.flatMap((pos) => specie[u16(squadra, pos + 4)] ?? []));
    if (massimo <= 1) continue; // voci segnaposto del gioco
    if (mondo && !fisso && !primaLotta) {
      const fatta = squadraStudiata(
        mondo, id, scheda, squadra, tipo, memoria,
        o.aggiunte === "auto" ? null
          : (base) => (o.versione >= 7 ? quantiDallaSette(id, livelliPrima, o, limiti, base) : quantiInPiu(id, livelliPrima, o, limiti)),
      );
      record.file[id] = fatta.scheda;
      squadre.file[id] = fatta.squadra;
      const nuovi = postiSquadra(fatta.scheda, fatta.squadra);
      riepilogo.allenatori++;
      riepilogo.aggiunti += fatta.aggiunti;
      riepilogo.livelliCambiati += fatta.livelliCambiati;
      riepilogo.sostituiti += nuovi.length;
      riepilogo.squadre.push({
        allenatore: id,
        pokemon: nuovi.map((pos) => ({ specie: u16(fatta.squadra, pos + 4), livello: fatta.squadra[pos + 2]! })),
        ...(fatta.stima === undefined ? {} : { stima: fatta.stima }),
        ...(fatta.strategia ? { strategia: fatta.strategia } : {}),
      });
      continue;
    }
    // Le primissime lotte restano semplici: niente mosse studiate.
    const studiate = o.lotte === 2 && !fisso && !primaLotta && massimo >= LIVELLO_STUDIATE;
    const caso = memoria?.caso ?? casuale(o.seme, `lotte/${id}`);
    const daSola = fisso ? 0 : quantiInPiu(id, livelliPrima, o.versione >= 7 ? { ...o, aggiunte: "auto" } : o, limiti);
    const inPiu = fisso || o.versione < 7 ? daSola : quantiDallaSette(id, livelliPrima, o, limiti, livelliPrima.length + daSola);
    if (inPiu > 0) {
      [scheda, squadra] = allarga(scheda, squadra, inPiu, caso);
      record.file[id] = scheda;
      posizioni = postiSquadra(scheda, squadra);
      riepilogo.aggiunti += inPiu;
    }
    const originali = posizioni.map((pos) => u16(squadra, pos + 4));
    /** Posto tra quelli in più (1, 2…), oppure 0 per i Pokémon originali. */
    const aggiunta = (i: number) => {
      const primo = posizioni.length - 1 - inPiu;
      return i >= primo && i < primo + inPiu ? i - primo + 1 : 0;
    };
    // Se qui non c'è posto per un Pokémon in più del rivale, sostituisce il primo compagno nuovo.
    const inAttesa = memoria
      ? [...memoria.scelte.keys()].filter((chiave) => chiave < 0 && -chiave > inPiu) : [];
    const usati = new Set<number>();
    const tipiUsati = new Set<number>();
    let cambiata = false;

    posizioni.forEach((pos, i) => {
      const livello = squadra[pos + 2]!;
      // Hardcore, prima lotta: uno contro uno alla pari, altrimenti deciderebbe solo la fortuna.
      const aggiornato = o.lotte === 4 && primaLotta ? livello : scala(livello, o.livelli);
      if (aggiornato !== livello) {
        riepilogo.livelliCambiati++;
        cambiata = true;
      }
      squadra[pos + 2] = aggiornato;

      const originale = originali[i]!;
      if (!casuali || fisso) {
        const suo = memoria?.scelte.get(famiglie.famiglia[originale]!);
        if (!starterNuovi || suo === undefined) return;
        const nuovo = evolvi(suo, aggiornato, specie, caso);
        memoria!.scelte.set(famiglie.famiglia[originale]!, nuovo);
        scriviU16(squadra, pos + 4, nuovo);
        scriviU16(squadra, pos + 6, 0);
        if (scheda[0]! & CON_MOSSE) {
          const note = mosse.note(nuovo, aggiornato).slice(-4);
          const inizio = pos + passo(scheda[0]!) - 8;
          for (let k = 0; k < 4; k++) scriviU16(squadra, inizio + k * 2, note[k] ?? 0);
        }
        riepilogo.sostituiti++;
        cambiata = true;
        return;
      }
      if (originale === 0 || !specie[originale]) return;
      const asso = boss && i === posizioni.length - 1;
      // Le prime lotte di Difficile e Hardcore restano alla pari come nella Normale.
      const fattore = (finale ? FATTORE_FINALE : (boss ? FATTORE_BOSS : FATTORE_FORZA)[Math.min(2, o.lotte)]!) * (asso ? FATTORE_ASSO : 1);
      const voglia = specie[originale]!.forza * fattore;
      const scegli = (tra: readonly Specie[]) => scegliAvversario({
        forza: o.lotte === 1 ? voglia : Math.max(voglia, pisoForza(aggiornato) * fattore),
        livello: aggiornato, livelloEvoluzioni: aggiornato + (boss ? ANTICIPO_BOSS : 0),
        tipo, usati, tipiUsati, deboli: o.lotte === 1, finale,
      }, tra, famiglie, caso, mosse);
      const chiave = aggiunta(i) ? -aggiunta(i) : famiglie.famiglia[originale]!;
      if (memoria && !memoria.scelte.has(chiave) && inAttesa.length > 0) {
        const vecchia = inAttesa.shift()!;
        memoria.scelte.set(chiave, memoria.scelte.get(vecchia)!);
        memoria.scelte.delete(vecchia);
      }
      const tenuto = memoria?.scelte.get(chiave);
      let scelta: number;
      if (tenuto !== undefined) scelta = evolvi(tenuto, aggiornato, specie, caso);
      else if (memoria) {
        // Resterà con lui fino alla fine: deve poter diventare forte quanto l'originale.
        const prese = new Set([...memoria.scelte.values()].map((s) => famiglie.famiglia[s]));
        const voluta = famiglie.forzaFinale[originale]! * fattore;
        const libere = pool.filter((s) => !prese.has(famiglie.famiglia[s.id]));
        const durature = libere.filter(
          (s) => Math.abs(forzaRaggiungibile(s.id) - voluta) <= voluta * 0.15 &&
            famiglie.livelloMinimo[s.id]! <= aggiornato && s.forza <= tettoForza(aggiornato) &&
            onestoFinoA15(s.id, aggiornato),
        );
        scelta = scegli(durature.length > 0 ? durature : libere);
      } else scelta = scegli(pool);
      memoria?.scelte.set(chiave, scelta);
      usati.add(scelta);
      for (const t of specie[scelta]!.tipi) tipiUsati.add(t);
      riepilogo.sostituiti++;
      cambiata = true;
      scriviU16(squadra, pos + 4, scelta);
      scriviU16(squadra, pos + 6, 0); // forma base
    });

    if (cambiata) {
      riepilogo.allenatori++;
      riepilogo.squadre.push({
        allenatore: id,
        pokemon: posizioni.map((pos) => ({ specie: u16(squadra, pos + 4), livello: squadra[pos + 2]! })),
      });
    }

    // Chi gioca bene riceve mosse scelte. Per gli altri le mosse fisse non valgono più con una
    // specie nuova: si tolgono e il gioco assegna quelle che il Pokémon conosce a quel livello.
    if (studiate) {
      const minimo = finale ? VALORI_FINALE : boss ? VALORI_MINIMI_BOSS : VALORI_MINIMI;
      const quattro = posizioni.map((pos) => {
        // All'inizio crescono piano: 60 al livello 10, pieni dal 17 in poi.
        squadra[pos] = Math.max(squadra[pos]!, boss ? minimo : Math.min(minimo, squadra[pos + 2]! * 6));
        return mosseStudiate(specie[u16(squadra, pos + 4)]!, squadra[pos + 2]!, mosse, boss);
      });
      squadre.file[id] = conMosseEBacca(squadra, scheda[0]!, quattro, finale);
      const nuovaScheda = scheda.slice();
      nuovaScheda[0] = scheda[0]! | CON_MOSSE | CON_STRUMENTO;
      nuovaScheda[12] = (scheda[12]! & IN_COPPIA) | INTELLIGENZA_PIENA;
      const libero = finale ? POSTI_CURE.find((p) => u16(nuovaScheda, p) === 0) : undefined;
      if (libero !== undefined) scriviU16(nuovaScheda, libero, RICARICA_TOTALE);
      record.file[id] = nuovaScheda;
    } else if (o.lotte >= 2 && primaLotta) {
      // Prima lotta: solo attacchi, così il rivale non spreca turni con Fulmisguardo o Colpocoda.
      const quattro = posizioni.map((pos) => {
        const note = mosse.note(u16(squadra, pos + 4), squadra[pos + 2]!);
        const attacchi = note.filter((m) => mosse.mossa(m).potenza > 0);
        return (attacchi.length > 0 ? attacchi : note).slice(-4);
      });
      // Senza mosse note si lascia scegliere al gioco.
      const assegna = quattro.every((q) => q.length > 0);
      squadre.file[id] = assegna ? conMosse(squadra, scheda[0]!, quattro) : senzaMosse(squadra, scheda[0]!, posizioni.length);
      const nuovaScheda = scheda.slice();
      nuovaScheda[0] = assegna ? scheda[0]! | CON_MOSSE : scheda[0]! & ~CON_MOSSE;
      record.file[id] = nuovaScheda;
    } else if (casuali && !fisso && posizioni.some((pos) => !attaccaDaSolo(squadra, pos, mosse)
      || (o.versione >= 5 && tradisce(u16(squadra, pos + 4), squadra[pos + 2]!, squadra[pos + 2]!, mosse)))) {
      // Il rivale si tiene i suoi Pokémon: se uno resterebbe senza attacchi, le mosse si scrivono. Lo stesso per le mosse
      // che all'inizio manderebbero KO chiunque.
      squadre.file[id] = conMosse(squadra, scheda[0]!, posizioni.map((pos) => conUnAttacco(u16(squadra, pos + 4), squadra[pos + 2]!, mosse, o.versione >= 5)));
      const nuovaScheda = scheda.slice();
      nuovaScheda[0] = scheda[0]! | CON_MOSSE;
      record.file[id] = nuovaScheda;
    } else if (casuali && !fisso && scheda[0]! & CON_MOSSE) {
      squadre.file[id] = senzaMosse(squadra, scheda[0]!, posizioni.length);
      const nuovaScheda = scheda.slice();
      nuovaScheda[0] = scheda[0]! & ~CON_MOSSE;
      record.file[id] = nuovaScheda;
    } else {
      squadre.file[id] = squadra;
    }
  }
  riepilogo.squadre.sort((a, b) => a.allenatore - b.allenatore);
  return riepilogo;
}

/** Vero se tra le mosse che il gioco gli darebbe c'è un attacco, o se non ne conosce nessuno. */
function attaccaDaSolo(squadra: Uint8Array, pos: number, mosse: DatiMosse): boolean {
  const [id, livello] = [u16(squadra, pos + 4), squadra[pos + 2]!];
  return mosse.potenza(id, livello) > 0 || !mosse.note(id, livello).some((m) => mosse.mossa(m).potenza > 0);
}
/** Le ultime quattro mosse, con almeno un attacco: l'ultimo che ha imparato. `leali`: senza quelle traditrici, se ne restano altre. */
function conUnAttacco(id: number, livello: number, mosse: DatiMosse, leali = false): number[] {
  const tutte = mosse.note(id, livello);
  const oneste = leali ? tutte.filter((m) => !traditrice(m, livello)) : tutte;
  const note = oneste.length > 0 ? oneste : tutte;
  const attacco = note.filter((m) => mosse.mossa(m).potenza > 0).at(-1);
  const ultime = note.slice(-4);
  return attacco === undefined || ultime.includes(attacco) ? ultime : [attacco, ...note.slice(-3)];
}

/** Aggiunge le mosse e una bacca che cura all'ultimo (nel finale a tutti), a chi non ha già uno strumento. */
function conMosseEBacca(squadra: Byte, tipo: number, mosse: readonly number[][], tutti: boolean): Byte {
  const vecchio = passo(tipo);
  const comuni = passo(tipo & CON_STRUMENTO);
  const nuovo = passo(CON_STRUMENTO | CON_MOSSE);
  const risultato = new Uint8Array(nuovo * mosse.length);
  mosse.forEach((quattro, i) => {
    risultato.set(squadra.subarray(i * vecchio, i * vecchio + comuni), i * nuovo);
    const inizio = i * nuovo;
    const livello = risultato[inizio + 2]!;
    if (u16(risultato, inizio + 8) === 0 && (tutti || i === mosse.length - 1) && livello >= LIVELLO_BACCHE) {
      scriviU16(risultato, inizio + 8, livello < 20 ? BACCARANCIA : BACCACEDRO);
    }
    quattro.forEach((m, k) => scriviU16(risultato, inizio + 10 + k * 2, m));
  });
  return risultato;
}

/** Assegna le mosse e lascia tutto il resto com'è. */
export function conMosse(squadra: Byte, tipo: number, mosse: readonly number[][]): Byte {
  const vecchio = passo(tipo);
  const comuni = passo(tipo & CON_STRUMENTO);
  const risultato = new Uint8Array((comuni + 8) * mosse.length);
  mosse.forEach((quattro, i) => {
    const inizio = i * (comuni + 8);
    risultato.set(squadra.subarray(i * vecchio, i * vecchio + comuni), inizio);
    quattro.forEach((m, k) => scriviU16(risultato, inizio + comuni + k * 2, m));
  });
  return risultato;
}

function senzaMosse(squadra: Byte, tipo: number, numero: number): Byte {
  const vecchio = passo(tipo);
  const nuovo = passo(tipo & CON_STRUMENTO);
  const risultato = new Uint8Array(nuovo * numero);
  for (let i = 0; i < numero; i++) {
    risultato.set(squadra.subarray(i * vecchio, i * vecchio + nuovo), i * nuovo);
  }
  return risultato;
}
