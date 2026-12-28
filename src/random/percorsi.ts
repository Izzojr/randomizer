import { scriviU16, u16 } from "../core/binario.ts";
import type { Narc } from "../core/narc.ts";
import { inAcqua, mosso, posti, raro, type Posto } from "../dati/incontri.ts";
import { BABY, LEGGENDARI, nuota, SOLO_ACQUA, tipiVeri, type Specie } from "../dati/specie.ts";
import { efficacia } from "../dati/tipi.ts";
import { studiaAmbiente, type Ambiente } from "./ambiente.ts";
import { analizzaFamiglie, tettoForza, type Famiglie } from "./famiglie.ts";
import { curvaSelvatici, scala } from "./livelli.ts";
import type { Opzioni } from "./opzioni.ts";
import { casuale, type Casuale } from "./rng.ts";
import type { DatiMosse } from "../dati/mosse.ts";
import { tradisce } from "./traditrici.ts";
import { preparaRitmo, quantiDelTipo, type Ritmo } from "./un-tipo.ts";

export interface ZonaCambiata {
  zona: number;
  cambi: { da: number; a: number; acqua: boolean }[];
}

const MINIMO_CANDIDATI = 10;
/** Finestre di forza provate in ordine, finché ci sono abbastanza candidati. */
const TOLLERANZE = [0.1, 0.15, 0.2, 0.3, 0.5, Infinity];
/** Numero di zone oltre il quale una specie si evita, se c'è un'alternativa. */
export const MASSIMO_ZONE = 4;
/** Livello da cui possono comparire, come incontri rari, le specie speciali. */
export const LIVELLO_SPECIALI = 10;
/** Percorsi "Ragionati": si tolgono le famiglie davvero scarse e quelle che spezzano il gioco. */
const FINALE_SCARSO = 390;
const FINALE_ESAGERATO = 590;
/** Sfida "un solo tipo": sotto questo numero di famiglie anche i Percorsi "Ragionati" le tengono tutte. */
const POCHE_FAMIGLIE = 8;
/** Nella sfida "un solo tipo": in quante zone una famiglia può tornare prima di passare a quelle difficili da catturare. */
const POCO_VISTA = 4;
/** Probabilità che un incontro raro diventi una specie ambita. */
const PROBABILITA_GEMMA = 0.35;

export function poolSpecie(specie: readonly Specie[], leggendari: boolean): Specie[] {
  return specie.filter((s) => s.id > 0 && s.forza > 0 && (leggendari || !LEGGENDARI.has(s.id)));
}

export const leggendariAmmessi = (o: Opzioni) =>
  o.leggendari === "si" || (o.leggendari === "auto" && o.percorsi === 5);

/** Una parte del viaggio: le zone che si aprono prima di una palestra e il tipo che usa. `luoghi`: le stesse zone, raggruppate. */
export interface TrattoDiViaggio { zone: readonly number[]; tipo: number | null; luoghi?: readonly (readonly number[])[] }
/** In ogni tratto, quante famiglie buone contro la palestra ci devono essere, e quanto spesso si cercano. */
const UTILI_VOLUTI = 4;
const PROBABILITA_UTILE = 0.5;
/** Dalla versione 6: quante famiglie utili deve offrire la zona per sceglierne una lì. */
const UTILI_IN_ZONA = 4;

/** Colpisce forte la palestra con un attacco del suo tipo, oppure la regge bene senza esserne debole. */
export const utileContro = (s: Specie, tipo: number) =>
  s.tipi.some((t) => efficacia(t, [tipo]) > 1) || efficacia(tipo, s.tipi) < 1;

interface Contesto {
  opzioni: Opzioni;
  pool: Specie[];
  famiglie: Famiglie;
  /** In quante zone compare già ogni specie. */
  usi: Map<number, number>;
  /** Tipo della prossima palestra e famiglie utili già messe in questo tratto. */
  palestra: { tipo: number; utili: Set<number> } | null;
  /** Sfida "un solo tipo"; null se spenta o se i selvatici restano quelli originali. */
  ritmo: Ritmo | null;
  /** Dalla versione 3 dei codici: che cosa si è già visto lungo il viaggio. */
  viste: Viste | null;
}

/** Memoria del viaggio: serve a non ritrovare la stessa famiglia poco dopo e a non riempire una zona di un solo tipo. */
interface Viste {
  /** In quante zone compare già ogni famiglia, qualunque sia lo stadio. */
  famiglie: Map<number, number>;
  /** Famiglie delle ultime zone visitate, dalla più recente. */
  recenti: Set<number>[];
  /** Quanti Pokémon di ogni tipo ci sono già in questa zona. */
  tipi: Map<number, number>;
  /** Famiglie tenute da parte: da quale tratto del viaggio cominciano a comparire. */
  attese: Map<number, number>;
  tratto: number;
  /** Chi è di casa in ogni zona, e la zona che si sta riempiendo. */
  ambiente: Ambiente;
  zona: number;
}
/** Oltre questo scarto dalla forza originale una specie stona: troppo debole o troppo forte per la zona. */
const SCARTO_AMMESSO = 0.2;
/** Dalla versione 6, all'inizio, dove sono tutti deboli e la differenza si sente poco: così c'è più scelta. */
const SCARTO_INIZIO = 0.3;
/** Nei Percorsi con un tema: quanto si può essere estranei a una zona, e quante famiglie servono per avere scelta. */
const ESTRANEO = 0.4;
const FAMIGLIE_A_TEMA = 4;
/** Quante famiglie si tengono da parte, così anche verso la fine c'è qualcosa di mai visto. */
const DA_PARTE = 0.2;
/**
 * Dalla versione 6: quante famiglie, diverse a ogni partita, restano in panchina fino alla prima palestra. Senza, nelle
 * prime zone vincevano quasi sempre quelle che calzano a pennello, e due partite cominciavano allo stesso modo.
 */
const IN_PANCHINA = 0.5;
/** Quante zone passano prima di rivedere volentieri una famiglia. */
const ZONE_RECENTI = 5;
/**
 * Quanto pesa ogni difetto di una specie in quel posto: vince la somma più bassa. La forza conta in proporzione, quindi
 * uno scarto del 15% vale quasi quanto una zona in più.
 */
const DIFETTI = { ripetuta: 1, recente: 6, stessoTipo: 0.8, forza: 4, caso: 5.5, presto: 6, inPanchina: 12, appenaArrivata: -2, estranea: 5, diversa: 1, ambitaComune: 7, lontana: 10 } as const;

/**
 * Modifica `narc.file`: un file per zona. Con `viaggio` le zone si riempiono nell'ordine in cui si visitano.
 * `premi`: zone con un incontro difficile da trovare, che quindi è sempre una specie ambita.
 */
export function generaPercorsi(
  narc: Narc, specie: readonly Specie[], o: Opzioni, viaggio: readonly TrattoDiViaggio[] = [], premi: ReadonlySet<number> = new Set(),
  mosse: DatiMosse | null = null,
): ZonaCambiata[] {
  if (o.percorsi === 1 && o.livelli === 0) return [];
  const famiglie = analizzaFamiglie(specie);
  const ragionata = (s: Specie) => !BABY.has(s.id) && famiglie.forzaFinale[s.id]! >= FINALE_SCARSO &&
    famiglie.forzaFinale[s.id]! < FINALE_ESAGERATO;
  const tutte = poolSpecie(specie, leggendariAmmessi(o));
  // Con un tipo che ha poche famiglie (Drago) restano anche quelle molto forti: altrimenti la sfida sarebbe quasi vuota.
  const delTipo = tutte.filter((s) => o.tema !== null && s.tipi.includes(o.tema) && famiglie.forzaFinale[s.id]! >= FINALE_SCARSO);
  const pochi = new Set(delTipo.filter(ragionata).map((s) => famiglie.famiglia[s.id])).size < POCHE_FAMIGLIE;
  const contesto: Contesto = {
    opzioni: o,
    pool: o.percorsi !== 6 ? tutte : tutte.filter((s) => ragionata(s) || (pochi && delTipo.includes(s))),
    famiglie,
    usi: new Map(),
    palestra: null,
    ritmo: null,
    viste: null,
  };
  if (o.versione >= 3) {
    const attese = tieniDaParte(contesto.pool, famiglie, viaggio.length, casuale(o.seme, "sorprese"));
    // Senza un viaggio non c'è un "dopo la prima palestra": nessuno tornerebbe in campo.
    if (o.versione >= 6 && o.tema === null && viaggio.length > 1) mettiInPanchina(contesto.pool, famiglie, attese, casuale(o.seme, "panchina"));
    contesto.viste = { famiglie: new Map(), recenti: [], tipi: new Map(), attese, tratto: 0, ambiente: studiaAmbiente(narc.file, specie, famiglie), zona: 0 };
  }
  if (o.tema !== null && o.percorsi >= 3) {
    const conAcqua = (zona: number) => posti(narc.file[zona] ?? new Uint8Array()).some((p) => inAcqua(p) && (u16(narc.file[zona]!, p.pos) & 0x7ff) !== 0);
    contesto.ritmo = preparaRitmo(o.tema, viaggio, contesto.pool, famiglie, conAcqua, casuale(o.seme, "un-tipo"), o.versione >= 7);
  }
  const rimpiazzi = o.versione >= 5 && mosse ? preparaRimpiazzi(contesto, mosse, o.seme) : null;
  const zone: ZonaCambiata[] = [];

  const inViaggio = new Set(viaggio.flatMap((t) => t.zone));
  const altre = { zone: narc.file.map((_, zona) => zona).filter((zona) => !inViaggio.has(zona)), tipo: null };
  const ordine = [...viaggio, altre].flatMap((tratto, numero) => {
    const palestra = tratto.tipo === null ? null : { tipo: tratto.tipo, utili: new Set<number>() };
    return [...new Set(tratto.zone)].map((zona) => ({ zona, palestra, numero }));
  });

  ordine.forEach(({ zona, palestra, numero }) => {
    const originale = narc.file[zona];
    if (!originale || originale.length === 0) return;
    contesto.palestra = palestra;
    const dati = originale.slice();
    const caso = casuale(o.seme, `percorsi/${zona}`);
    const occupati = posti(dati).filter((p) => (u16(dati, p.pos) & 0x7ff) !== 0);

    const hardcore = o.lotte === 4 && o.percorsi === 6;
    if (o.livelli !== 0 || hardcore) {
      for (const p of occupati) {
        for (const pos of [p.pos + 2, p.pos + 3]) {
          const livello = scala(dati[pos]!, o.livelli);
          dati[pos] = hardcore ? curvaSelvatici(livello) : livello;
        }
      }
    }

    // Per ogni specie da sostituire: il livello più basso a cui compare e se è solo rara.
    // Chi vive sia nell'erba sia in acqua (es. Psyduck) riceve due sostituti diversi.
    const chiaveDi = (p: Posto) => (u16(dati, p.pos) & 0x7ff) * 2 + (inAcqua(p) ? 1 : 0);
    const daCambiare = new Map<number, Incontro>();
    for (const p of occupati) {
      const id = u16(dati, p.pos) & 0x7ff;
      if (!specie[id] || o.percorsi === 1 || (o.percorsi === 2 && !raro(p))) continue;
      const voce = daCambiare.get(chiaveDi(p)) ??
        { originale: specie[id], livello: 100, massimo: 0, rara: true, insolita: true, acqua: inAcqua(p), premio: premi.has(zona) };
      voce.livello = Math.min(voce.livello, dati[p.pos + 2]!);
      voce.massimo = Math.max(voce.massimo, voce.livello, dati[p.pos + 3]!);
      voce.rara &&= raro(p);
      voce.insolita &&= raro(p) || mosso(p);
      daCambiare.set(chiaveDi(p), voce);
    }

    const famiglieQui = new Set<number>();
    const scelte = new Map<number, number>();
    const { viste } = contesto;
    if (viste) {
      viste.tipi.clear();
      viste.tratto = numero;
      viste.zona = zona;
    }
    const { ritmo } = contesto;
    if (daCambiare.size > 0) ritmo?.entra(zona, Math.min(...[...daCambiare.values()].map((i) => i.livello)));
    const delTipo = ritmo && !ritmo.vuote.has(zona) ? postiDelTipo(daCambiare, contesto, ritmo) : new Set<number>();
    const sfida = (chiave: number) => (delTipo.has(chiave) ? "si" : ritmo?.vuote.has(zona) ? "no" : null);
    for (const [chiave, incontro] of daCambiare) {
      const nuovo = sostituto(incontro, famiglieQui, contesto, caso, sfida(chiave));
      scelte.set(chiave, nuovo);
      famiglieQui.add(contesto.famiglie.famiglia[nuovo]!);
      contesto.usi.set(nuovo, (contesto.usi.get(nuovo) ?? 0) + 1);
      for (const t of new Set(specie[nuovo]!.tipi)) viste?.tipi.set(t, (viste.tipi.get(t) ?? 0) + 1);
      if (palestra && !incontro.acqua && utileContro(specie[nuovo]!, palestra.tipo)) {
        palestra.utili.add(contesto.famiglie.famiglia[nuovo]!);
      }
    }

    // Chi ha una mossa traditrice cede il posto. Il resto del viaggio si sceglie come se fosse rimasto: cambia solo lui.
    rimpiazzi?.(zona, daCambiare, scelte, famiglieQui, sfida);

    if (viste) {
      for (const f of famiglieQui) viste.famiglie.set(f, (viste.famiglie.get(f) ?? 0) + 1);
      viste.recenti = [famiglieQui, ...viste.recenti].slice(0, ZONE_RECENTI);
    }

    for (const p of occupati) {
      const nuovo = scelte.get(chiaveDi(p));
      if (nuovo !== undefined && (o.percorsi > 2 || raro(p))) scriviU16(dati, p.pos, nuovo); // forma base
    }
    narc.file[zona] = dati;
    zone.push({ zona, cambi: [...scelte].map(([k, a]) => ({ da: k >> 1, a, acqua: k % 2 === 1 })) });
  });
  return zone.sort((a, b) => a.zona - b.zona);
}

/**
 * Trova un sostituto a chi, a quei livelli, conosce una mossa traditrice. Usa numeri casuali suoi e una memoria sua: così
 * tutti gli altri incontri della partita restano quelli che sarebbero stati.
 */
function preparaRimpiazzi(contesto: Contesto, mosse: DatiMosse, seme: string) {
  const { famiglia } = contesto.famiglie;
  const messi = new Map<number, number>();
  let recenti: Set<number>[] = [];
  return (
    zona: number, incontri: ReadonlyMap<number, Incontro>, scelte: Map<number, number>, famiglieQui: ReadonlySet<number>,
    sfida: (chiave: number) => "si" | "no" | null,
  ) => {
    const nuove = new Set<number>();
    const caso = casuale(seme, `rimpiazzi/${zona}`);
    for (const [chiave, incontro] of incontri) {
      const via = scelte.get(chiave)!;
      if (!tradisce(via, incontro.livello, incontro.massimo, mosse)) continue;
      const { viste, palestra } = contesto;
      const nuovo = sostituto(incontro, new Set([...famiglieQui, ...nuove]), {
        ...contesto,
        pool: contesto.pool.filter((s) => !tradisce(s.id, incontro.livello, incontro.massimo, mosse)),
        // Se serviva contro la prossima palestra, serve anche chi prende il suo posto.
        palestra: palestra?.utili.has(famiglia[via]!) ? { tipo: palestra.tipo, utili: new Set() } : null,
        viste: viste && {
          ...viste,
          famiglie: new Map([...viste.famiglie, ...[...messi].map(([f, n]) => [f, n + (viste.famiglie.get(f) ?? 0)] as const)]),
          recenti: Array.from({ length: ZONE_RECENTI }, (_, i) => new Set([...viste.recenti[i] ?? [], ...recenti[i] ?? []])),
        },
      }, caso, sfida(chiave), true);
      scelte.set(chiave, nuovo);
      nuove.add(famiglia[nuovo]!);
      messi.set(famiglia[nuovo]!, (messi.get(famiglia[nuovo]!) ?? 0) + 1);
    }
    recenti = [nuove, ...recenti].slice(0, ZONE_RECENTI);
  };
}

/** Ogni famiglia tenuta da parte comincia a comparire in un tratto a caso, dal secondo in poi. */
function tieniDaParte(pool: readonly Specie[], famiglie: Famiglie, tratti: number, caso: Casuale): Map<number, number> {
  const attese = new Map<number, number>();
  if (tratti < 3) return attese;
  for (const f of [...new Set(pool.map((s) => famiglie.famiglia[s.id]!))].sort((a, b) => a - b)) {
    if (caso.numero() < DA_PARTE) attese.set(f, 1 + Math.floor(caso.numero() * (tratti - 1)));
  }
  return attese;
}

/** Le famiglie in panchina entrano dopo la prima palestra. Modifica `attese`. */
function mettiInPanchina(pool: readonly Specie[], famiglie: Famiglie, attese: Map<number, number>, caso: Casuale) {
  for (const f of [...new Set(pool.map((s) => famiglie.famiglia[s.id]!))].sort((a, b) => a - b)) {
    if (caso.numero() < IN_PANCHINA && !attese.has(f)) attese.set(f, 1);
  }
}

/** Sfida "un solo tipo": gli incontri della zona che avranno quel tipo, a partire dai più facili da trovare. */
function postiDelTipo(incontri: ReadonlyMap<number, Incontro>, contesto: Contesto, ritmo: Ritmo): Set<number> {
  const voto = (i: Incontro) => (i.premio ? 4 : 0) + (i.insolita ? 2 : 0) + (i.rara ? 1 : 0);
  return new Set([false, true].flatMap((acqua) => {
    const suoi = [...incontri].filter(([, i]) => i.acqua === acqua).sort(([, a], [, b]) => voto(a) - voto(b) || a.livello - b.livello);
    if (suoi.length === 0) return [];
    // Le famiglie si contano al livello più basso: lì sono di meno.
    const primo = suoi.reduce((a, b) => (b[1].livello < a[1].livello ? b : a))[1];
    const adatte = possibiliPer(primo, contesto, ritmo.raro).filter((s) => s.tipi.includes(ritmo.tipo) && ritmo.arrivata(s));
    const quante = new Set(adatte.map((s) => contesto.famiglie.famiglia[s.id])).size;
    return suoi.slice(0, quantiDelTipo(suoi.length, quante)).map(([chiave]) => chiave);
  }));
}

interface Incontro {
  originale: Specie;
  /** Il livello più basso e il più alto a cui compare. */
  livello: number;
  massimo: number;
  /** Solo in posti con probabilità del 5% o meno. */
  rara: boolean;
  /** Solo in posti rari o "mossi". */
  insolita: boolean;
  acqua: boolean;
  premio: boolean;
}

/**
 * Chi sta bene in quella zona: nessun tipo che lì non c'entra e un tipo in comune con chi sostituisce o con chi vive da
 * quelle parti. Solo se non c'è scelta si accetta qualcuno più lontano dal tema.
 */
function delPosto(adatte: Specie[], simile: (s: Specie) => boolean, { ambiente, zona }: Viste, famiglie: Famiglie): Specie[] {
  const intonate = adatte.filter((s) => ambiente.estraneo(s, zona) <= ESTRANEO && (simile(s) || ambiente.diCasa(s, zona)));
  const quante = new Set(intonate.map((s) => famiglie.famiglia[s.id])).size;
  return quante >= FAMIGLIE_A_TEMA ? intonate : [...new Set([...intonate, ...adatte.filter(simile)])];
}

/** Applica un criterio, ma solo se resta almeno una specie. */
function sePossibile(elenco: Specie[], criterio: (s: Specie) => boolean): Specie[] {
  const filtrate = elenco.filter(criterio);
  return filtrate.length > 0 ? filtrate : elenco;
}

/** Le specie che possono stare in quell'incontro, prima di guardare temi e ripetizioni. */
function possibiliPer(
  { originale, livello, insolita, acqua }: Incontro, { opzioni, pool, famiglie }: Contesto, ancheSpeciali = false,
): Specie[] {
  // Regole irrinunciabili: stadio evolutivo e forza adatti al livello.
  const possibili = pool.filter((s) => s.id !== originale.id &&
    famiglie.livelloMinimo[s.id]! <= livello && s.forza <= tettoForza(livello));
  // In acqua solo chi nuota, fuori dall'acqua niente pesci: vale a ogni livello.
  const nelPosto = sePossibile(possibili, (s) => (acqua ? nuota(s) : !SOLO_ACQUA.has(s.id)));
  // Ditto, Eevee, gli starter… solo come sorprese, e non nei primissimi percorsi.
  const specialiAmmessi = ancheSpeciali || opzioni.percorsi === 5 || (insolita && livello >= LIVELLO_SPECIALI);
  return sePossibile(nelPosto, (s) => specialiAmmessi || !famiglie.speciali.has(s.id));
}

/**
 * `sfida`, con "un solo tipo": deve essere di quel tipo, non deve esserlo, oppure è uguale. `utileSubito`: se c'è una
 * palestra da preparare, chi serve contro di lei si cerca sempre e non solo ogni tanto.
 */
function sostituto(
  incontro: Incontro, famiglieQui: ReadonlySet<number>, contesto: Contesto, caso: Casuale, sfida: "si" | "no" | null, utileSubito = false,
): number {
  const { originale, livello, rara, insolita, acqua, premio } = incontro;
  const { opzioni, pool, famiglie, usi, palestra, ritmo, viste } = contesto;
  const usata = (s: Specie) => (viste ? viste.famiglie.get(famiglie.famiglia[s.id]!) : usi.get(s.id)) ?? 0;
  const voluto = sfida === "si";
  const normali = possibiliPer(incontro, contesto, voluto && ritmo!.raro);
  const delTipo = (s: Specie) => s.tipi.includes(ritmo!.tipo);
  // Negli altri posti le famiglie di quel tipo non ancora arrivate restano una sorpresa per dopo.
  let adatte = !ritmo ? normali : sePossibile(normali, voluto ? (s) => delTipo(s) && ritmo.arrivata(s)
    : (s) => !delTipo(s) || (sfida === null && ritmo.arrivata(s)));
  // Nei livelli 2 e 3 la zona mantiene il suo tema. In acqua il tema è l'acqua stessa.
  const aTema = (s: Specie) => voluto || opzioni.percorsi === 4 || opzioni.percorsi === 5 || acqua || s.tipi.some((t) => tipiVeri(originale).includes(t));
  const nuovaFamiglia = (s: Specie) => !famiglieQui.has(famiglie.famiglia[s.id]!);
  if (voluto && opzioni.versione >= 7) {
    // Se di quel tipo non c'è nessuno, o nessuno di nuovo, meglio un altro Pokémon che due volte lo stesso nella zona.
    if (!adatte.some((s) => delTipo(s) && nuovaFamiglia(s))) return sostituto(incontro, famiglieQui, contesto, caso, "no", utileSubito);
    // Se il tipo è raro valgono anche gli starter, ma tra i comuni solo quando gli altri si sono già visti.
    if (ritmo!.raro && !insolita) adatte = sePossibile(adatte, (s) => nuovaFamiglia(s) && !famiglie.speciali.has(s.id) && usata(s) < POCO_VISTA);
  }
  // Dalla versione 3 un tipo in comune non basta: conta anche com'è fatta la zona.
  const aSoggetto = opzioni.percorsi !== 4 && opzioni.percorsi !== 5 && !voluto;
  const conTema = aSoggetto && !acqua;

  if (premio) {
    const gemme = adatte.filter((s) => famiglie.gemme.has(s.id));
    const meno = Math.min(...gemme.map(usata));
    if (gemme.length > 0) return caso.scegli(gemme.filter((s) => usata(s) === meno)).id;
  }
  if (rara && !voluto && opzioni.percorsi >= 3 && livello >= 8 && livello <= 40 && caso.numero() < PROBABILITA_GEMMA) {
    const gemme = adatte.filter(
      (s) => famiglie.gemme.has(s.id) && aTema(s) && nuovaFamiglia(s) && usata(s) === 0 &&
        !(viste && conTema && viste.ambiente.estraneo(s, viste.zona) > ESTRANEO),
    );
    if (gemme.length > 0) return caso.scegli(gemme).id;
  }

  const tema = viste && conTema ? delPosto(adatte, aTema, viste, famiglie) : adatte.filter(aTema);
  const base = tema.length > 0 ? tema : adatte.length > 0 ? adatte : pool;
  const diverse = base.filter(nuovaFamiglia);
  const candidate = diverse.length > 0 ? diverse : base;
  // Prima di ogni palestra si deve poter trovare qualcuno adatto ad affrontarla.
  const serveUtile = () => palestra !== null && !acqua && palestra.utili.size < UTILI_VOLUTI && (utileSubito || caso.numero() < PROBABILITA_UTILE);
  const utile = (s: Specie) => utileContro(s, palestra!.tipo) && !palestra!.utili.has(famiglie.famiglia[s.id]!);

  if (viste) {
    let quali = candidate;
    if (serveUtile()) {
      const utili = candidate.filter(utile);
      // Se qui l'unico utile è sempre lo stesso, si aspetta una zona con più scelta: altrimenti tornerebbe in ogni partita.
      const quante = new Set(utili.map((s) => famiglie.famiglia[s.id]!).filter((f) => (viste.attese.get(f) ?? 0) <= viste.tratto)).size;
      if (utili.length > 0 && (opzioni.versione < 6 || utileSubito || quante >= UTILI_IN_ZONA)) quali = utili;
    }
    const difetto = (s: Specie) => {
      const quando = viste.recenti.findIndex((zona) => zona.has(famiglie.famiglia[s.id]!));
      const tipi = [...new Set(s.tipi)].filter((t) => !voluto || t !== ritmo!.tipo);
      const scarto = Math.abs(s.forza - originale.forza) / originale.forza;
      const arrivo = viste.attese.get(famiglie.famiglia[s.id]!) ?? 0;
      return DIFETTI.ripetuta * usata(s) +
        (arrivo > viste.tratto ? (opzioni.versione >= 6 ? DIFETTI.inPanchina : DIFETTI.presto) : arrivo > 0 && usata(s) === 0 ? DIFETTI.appenaArrivata : 0) +
        (quando < 0 ? 0 : DIFETTI.recente * (1 - quando / ZONE_RECENTI)) +
        DIFETTI.stessoTipo * Math.max(0, ...tipi.map((t) => viste.tipi.get(t) ?? 0)) * (acqua ? 0 : 1) +
        (opzioni.percorsi === 5 ? 0 : DIFETTI.forza * scarto + DIFETTI.lontana * Math.max(0, scarto - (opzioni.versione >= 6 && livello < LIVELLO_SPECIALI ? SCARTO_INIZIO : SCARTO_AMMESSO))) +
        (aSoggetto && !insolita && famiglie.gemme.has(s.id) ? DIFETTI.ambitaComune : 0) +
        (conTema ? DIFETTI.estranea * viste.ambiente.estraneo(s, viste.zona) + (aTema(s) ? 0 : DIFETTI.diversa) : 0) +
        DIFETTI.caso * caso.numero();
    };
    let [migliore, minimo] = [quali[0]!, Infinity];
    for (const s of quali) {
      const d = difetto(s);
      if (d < minimo) [migliore, minimo] = [s, d];
    }
    return migliore.id;
  }

  const tolleranze = opzioni.percorsi === 5 ? [Infinity] : TOLLERANZE;
  let scelte: Specie[] = [];
  for (const tolleranza of tolleranze) {
    scelte = candidate.filter((s) => usata(s) < MASSIMO_ZONE &&
      Math.abs(s.forza - originale.forza) <= originale.forza * tolleranza);
    if (scelte.length >= MINIMO_CANDIDATI) break;
  }
  if (scelte.length === 0) scelte = candidate;
  if (serveUtile()) scelte = sePossibile(scelte, utile);
  // Tra quelle adatte vince chi è comparsa meno: così se ne vedono il più possibile.
  const meno = Math.min(...scelte.map(usata));
  return caso.scegli(scelte.filter((s) => usata(s) === meno)).id;
}
