import { scriviU16, u16 } from "../core/binario.ts";
import type { Narc } from "../core/narc.ts";
import { inAcqua, mosso, posti, raro, type Posto } from "../dati/incontri.ts";
import { BABY, LEGGENDARI, nuota, SOLO_ACQUA, tipiVeri, type Specie } from "../dati/specie.ts";
import { efficacia } from "../dati/tipi.ts";
import { analizzaFamiglie, tettoForza, type Famiglie } from "./famiglie.ts";
import { curvaSelvatici, scala } from "./livelli.ts";
import type { Opzioni } from "./opzioni.ts";
import { casuale, type Casuale } from "./rng.ts";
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
}

/**
 * Modifica `narc.file`: un file per zona. Con `viaggio` le zone si riempiono nell'ordine in cui si visitano.
 * `premi`: zone con un incontro difficile da trovare, che quindi è sempre una specie ambita.
 */
export function generaPercorsi(
  narc: Narc, specie: readonly Specie[], o: Opzioni, viaggio: readonly TrattoDiViaggio[] = [], premi: ReadonlySet<number> = new Set(),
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
  };
  if (o.tema !== null && o.percorsi >= 3) {
    const conAcqua = (zona: number) => posti(narc.file[zona] ?? new Uint8Array()).some((p) => inAcqua(p) && (u16(narc.file[zona]!, p.pos) & 0x7ff) !== 0);
    contesto.ritmo = preparaRitmo(o.tema, viaggio, contesto.pool, famiglie, conAcqua, casuale(o.seme, "un-tipo"));
  }
  const zone: ZonaCambiata[] = [];

  const inViaggio = new Set(viaggio.flatMap((t) => t.zone));
  const altre = { zone: narc.file.map((_, zona) => zona).filter((zona) => !inViaggio.has(zona)), tipo: null };
  const ordine = [...viaggio, altre].flatMap((tratto) => {
    const palestra = tratto.tipo === null ? null : { tipo: tratto.tipo, utili: new Set<number>() };
    return [...new Set(tratto.zone)].map((zona) => ({ zona, palestra }));
  });

  ordine.forEach(({ zona, palestra }) => {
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
        { originale: specie[id], livello: 100, rara: true, insolita: true, acqua: inAcqua(p), premio: premi.has(zona) };
      voce.livello = Math.min(voce.livello, dati[p.pos + 2]!);
      voce.rara &&= raro(p);
      voce.insolita &&= raro(p) || mosso(p);
      daCambiare.set(chiaveDi(p), voce);
    }

    const famiglieQui = new Set<number>();
    const scelte = new Map<number, number>();
    const { ritmo } = contesto;
    if (daCambiare.size > 0) ritmo?.entra(zona, Math.min(...[...daCambiare.values()].map((i) => i.livello)));
    const delTipo = ritmo && !ritmo.vuote.has(zona) ? postiDelTipo(daCambiare, contesto, ritmo) : new Set<number>();
    const sfida = (chiave: number) => (delTipo.has(chiave) ? "si" : ritmo?.vuote.has(zona) ? "no" : null);
    for (const [chiave, incontro] of daCambiare) {
      const nuovo = sostituto(incontro, famiglieQui, contesto, caso, sfida(chiave));
      scelte.set(chiave, nuovo);
      famiglieQui.add(contesto.famiglie.famiglia[nuovo]!);
      contesto.usi.set(nuovo, (contesto.usi.get(nuovo) ?? 0) + 1);
      if (palestra && !incontro.acqua && utileContro(specie[nuovo]!, palestra.tipo)) {
        palestra.utili.add(contesto.famiglie.famiglia[nuovo]!);
      }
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
  livello: number;
  /** Solo in posti con probabilità del 5% o meno. */
  rara: boolean;
  /** Solo in posti rari o "mossi". */
  insolita: boolean;
  acqua: boolean;
  premio: boolean;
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

/** `sfida`, con "un solo tipo": deve essere di quel tipo, non deve esserlo, oppure è uguale. */
function sostituto(
  incontro: Incontro, famiglieQui: ReadonlySet<number>, contesto: Contesto, caso: Casuale, sfida: "si" | "no" | null,
): number {
  const { originale, livello, rara, acqua, premio } = incontro;
  const { opzioni, pool, famiglie, usi, palestra, ritmo } = contesto;
  const usata = (s: Specie) => usi.get(s.id) ?? 0;
  const voluto = sfida === "si";
  const normali = possibiliPer(incontro, contesto, voluto && ritmo!.raro);
  const delTipo = (s: Specie) => s.tipi.includes(ritmo!.tipo);
  // Negli altri posti le famiglie di quel tipo non ancora arrivate restano una sorpresa per dopo.
  const adatte = !ritmo ? normali : sePossibile(normali, voluto ? (s) => delTipo(s) && ritmo.arrivata(s)
    : (s) => !delTipo(s) || (sfida === null && ritmo.arrivata(s)));
  // Nei livelli 2 e 3 la zona mantiene il suo tema. In acqua il tema è l'acqua stessa.
  const aTema = (s: Specie) => voluto || opzioni.percorsi === 4 || opzioni.percorsi === 5 || acqua || s.tipi.some((t) => tipiVeri(originale).includes(t));
  const nuovaFamiglia = (s: Specie) => !famiglieQui.has(famiglie.famiglia[s.id]!);

  if (premio) {
    const gemme = adatte.filter((s) => famiglie.gemme.has(s.id));
    const meno = Math.min(...gemme.map(usata));
    if (gemme.length > 0) return caso.scegli(gemme.filter((s) => usata(s) === meno)).id;
  }
  if (rara && !voluto && opzioni.percorsi >= 3 && livello >= 8 && livello <= 40 && caso.numero() < PROBABILITA_GEMMA) {
    const gemme = adatte.filter(
      (s) => famiglie.gemme.has(s.id) && aTema(s) && nuovaFamiglia(s) && usata(s) === 0,
    );
    if (gemme.length > 0) return caso.scegli(gemme).id;
  }

  const tema = adatte.filter(aTema);
  const base = tema.length > 0 ? tema : adatte.length > 0 ? adatte : pool;
  const diverse = base.filter(nuovaFamiglia);
  const candidate = diverse.length > 0 ? diverse : base;

  const tolleranze = opzioni.percorsi === 5 ? [Infinity] : TOLLERANZE;
  let scelte: Specie[] = [];
  for (const tolleranza of tolleranze) {
    scelte = candidate.filter((s) => usata(s) < MASSIMO_ZONE &&
      Math.abs(s.forza - originale.forza) <= originale.forza * tolleranza);
    if (scelte.length >= MINIMO_CANDIDATI) break;
  }
  if (scelte.length === 0) scelte = candidate;
  // Prima di ogni palestra si deve poter trovare qualcuno adatto ad affrontarla.
  if (palestra && !acqua && palestra.utili.size < UTILI_VOLUTI && caso.numero() < PROBABILITA_UTILE) {
    scelte = sePossibile(scelte, (s) => utileContro(s, palestra.tipo) && !palestra.utili.has(famiglie.famiglia[s.id]!));
  }
  // Tra quelle adatte vince chi è comparsa meno: così se ne vedono il più possibile.
  const meno = Math.min(...scelte.map(usata));
  return caso.scegli(scelte.filter((s) => usata(s) === meno)).id;
}
