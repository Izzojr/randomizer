// Strategie di squadra, come nel gioco competitivo: uno prepara il campo e gli altri ne approfittano.
// Si usano solo quando i Pokémon disponibili a quel livello (e di quel tipo) le sanno sfruttare davvero.
import type { DatiMosse } from "../dati/mosse.ts";
import type { Specie } from "../dati/specie.ts";
import type { Famiglie } from "./famiglie.ts";
import type { Casuale } from "./rng.ts";
import { CLIMA, LIBERO, RIPRESE, STRUMENTI, type Campo } from "./stima.ts";
import { abilitaDaClima, possibiliIn, repertorio, siPotenzia, usaMt, type Grado, type Ruolo } from "./strategia.ts";

export const NOMI_STRUTTURE = [
  "pioggia", "sole", "sabbia", "grandine", "distortozona", "schermi", "trappole", "logoramento", "potenziamento",
] as const;
export type NomeStruttura = (typeof NOMI_STRUTTURE)[number];

interface Candidato { s: Specie; livello: number; note: readonly number[]; dati: DatiMosse }
export interface Struttura {
  nome: NomeStruttura;
  campo: Campo;
  /** Abilità che prepara il campo entrando in lotta. */
  abilita?: number;
  /** Mosse che preparano il campo, dalla più utile. */
  apre: readonly number[];
  /** Contro quanti avversari dura, se si usa una mossa. */
  dura: number;
  /** Strumento di chi prepara il campo con una mossa. */
  strumento?: number;
  /** Vero per chi può guidare la squadra, oltre a conoscere le mosse. */
  guida?: (c: Candidato) => boolean;
  /** Vero per chi rende di più con questa strategia. */
  sfrutta: (c: Candidato) => boolean;
  ruolo: (i: number, ultimo: number) => Ruolo;
  /** Tipi di squadra a cui sta particolarmente bene. */
  tipi: readonly number[];
  /** Quanto è più facile (o più dura, se negativa) di come risulta dalla stima: ricavata da lotte simulate. */
  correzione: number;
}

/** Il primo dà fastidio, l'ultimo si potenzia; in mezzo soprattutto attaccanti. */
const ruoloComune = (i: number, ultimo: number): Ruolo =>
  (i === ultimo && ultimo > 0 ? "potenziamento" : i === 0 || i % 3 === 0 ? "disturbo" : "attacco");
/** Modi di giocare di chi non ha una strategia: così gli allenatori non si somigliano. */
const STILI: readonly Struttura["ruolo"][] = [
  ruoloComune,
  () => "attacco",
  (i) => (i === 0 ? "potenziamento" : "attacco"),
  (i, ultimo) => (i === ultimo ? "attacco" : i % 2 === 0 ? "disturbo" : "attacco"),
  (i, ultimo) => (i === ultimo ? "resistenza" : i % 3 === 1 ? "potenziamento" : "attacco"),
];
export const scegliStile = (caso: Casuale) => caso.scegli(STILI);
const conApertura = (i: number, ultimo: number): Ruolo => (i === 0 ? "apertura" : ruoloComune(i, ultimo));

const LENTO = 60;
const FORTE = 80;
const [TERRA, ROCCIA, ACCIAIO, FUOCO, ACQUA, ERBA, ELETTRO, GHIACCIO] = [4, 5, 8, 9, 10, 11, 12, 14];
/** Ha un attacco del suo tipo, tra quelli che il clima rafforza o rende sempre precisi. */
const colpisceCon = ({ s, note, dati }: Candidato, tipi: readonly number[], mosse: readonly number[] = []) =>
  note.some((m) => {
    const x = dati.mossa(m);
    return x.potenza >= 40 && s.tipi.includes(x.tipo) && (tipi.includes(x.tipo) || mosse.includes(m));
  });
const haAbilita = ({ s }: Candidato, clima: number) => s.abilita.some((n) => abilitaDaClima(n, clima));
const resiste = ({ s }: Candidato) => (s.ps + 40) * (s.difesa + s.difesaSpeciale) >= 22000;

export const STRUTTURE: readonly Struttura[] = [
  {
    nome: "pioggia", campo: { clima: CLIMA.pioggia }, abilita: 2, apre: [240], dura: 4, strumento: STRUMENTI.rocciaumida,
    sfrutta: (c) => haAbilita(c, CLIMA.pioggia) || colpisceCon(c, [ACQUA], [87, 542]), ruolo: conApertura, tipi: [ACQUA, ELETTRO, 2], correzione: -0.3,
  },
  {
    nome: "sole", campo: { clima: CLIMA.sole }, abilita: 70, apre: [241], dura: 4, strumento: STRUMENTI.rocciacalda,
    sfrutta: (c) => haAbilita(c, CLIMA.sole) || colpisceCon(c, [FUOCO]), ruolo: conApertura, tipi: [FUOCO, ERBA], correzione: -0.3,
  },
  {
    nome: "sabbia", campo: { clima: CLIMA.sabbia }, abilita: 45, apre: [201], dura: 4, strumento: STRUMENTI.rocciaporosa,
    sfrutta: (c) => haAbilita(c, CLIMA.sabbia) || c.s.tipi.includes(ROCCIA), ruolo: conApertura, tipi: [TERRA, ROCCIA, ACCIAIO], correzione: -0.3,
  },
  {
    nome: "grandine", campo: { clima: CLIMA.grandine }, abilita: 117, apre: [258], dura: 4, strumento: STRUMENTI.rocciagelata,
    sfrutta: (c) => c.s.tipi.includes(GHIACCIO) && (haAbilita(c, CLIMA.grandine) || c.note.includes(59)), ruolo: conApertura, tipi: [GHIACCIO, ACQUA], correzione: 0,
  },
  {
    // Dura solo cinque turni: a metà squadra c'è un secondo Pokémon che la prepara.
    nome: "distortozona", campo: { clima: 0, distorta: true }, apre: [433], dura: 3,
    guida: ({ s }) => s.velocita <= LENTO,
    sfrutta: ({ s }) => s.velocita <= LENTO && Math.max(s.attacco, s.attaccoSpeciale) >= FORTE,
    ruolo: (i) => (i === 0 || i === SECONDA_GUIDA ? "apertura" : "attacco"), tipi: [13, 7, ACCIAIO, ROCCIA], correzione: 0.6,
  },
  {
    nome: "schermi", campo: { clima: 0, schermi: true }, apre: [115, 113], dura: 3, strumento: STRUMENTI.creta,
    guida: ({ note }) => note.includes(115) && note.includes(113),
    sfrutta: (c) => siPotenzia(c.s, c.livello, c.dati, c.note),
    ruolo: (i) => (i === 0 ? "apertura" : "potenziamento"), tipi: [13, 15, 1], correzione: 1,
  },
  {
    nome: "trappole", campo: { clima: 0, trappole: true }, apre: [446, 191, 390], dura: 6, strumento: STRUMENTI.focalnastro,
    // Chi scaccia o addormenta costringe a entrare di nuovo sulle trappole.
    sfrutta: ({ note }) => [46, 18, 525, 509, 147, 79, 47].some((m) => note.includes(m)),
    ruolo: conApertura, tipi: [3, 6, TERRA, ROCCIA, ACCIAIO], correzione: 0.3,
  },
  {
    nome: "logoramento", campo: LIBERO, apre: [], dura: 0,
    sfrutta: (c) => resiste(c) && RIPRESE.some((m) => c.note.includes(m)) && [92, 73, 261].some((m) => c.note.includes(m)),
    ruolo: (i, ultimo) => (i === ultimo ? "potenziamento" : i % 2 === 0 ? "resistenza" : "attacco"), tipi: [3, 7, 11, 13], correzione: 0.2,
  },
  {
    nome: "potenziamento", campo: LIBERO, apre: [], dura: 0,
    sfrutta: (c) => siPotenzia(c.s, c.livello, c.dati, c.note),
    ruolo: (i) => (i === 0 ? "disturbo" : "potenziamento"), tipi: [0, 1, 6, 15, 16], correzione: 0.8,
  },
];
/** Posto del secondo Pokémon che prepara la Distortozona. */
const SECONDA_GUIDA = 3;

const candidato = (s: Specie, livello: number, dati: DatiMosse): Candidato =>
  ({ s, livello, dati, note: repertorio(s, livello, dati, usaMt(livello)) });

/** Come questo Pokémon può preparare il campo; null se non può. */
export function comeApre(t: Struttura, s: Specie, livello: number, dati: DatiMosse): "abilita" | "mossa" | null {
  if (t.abilita && s.abilita.includes(t.abilita)) return "abilita";
  const c = candidato(s, livello, dati);
  return t.apre.some((m) => c.note.includes(m)) && (t.guida?.(c) ?? true) ? "mossa" : null;
}
export const sfrutta = (t: Struttura, s: Specie, livello: number, dati: DatiMosse) => t.sfrutta(candidato(s, livello, dati));

/** Quanti Pokémon, dall'ultimo in su, devono approfittare della strategia. */
export const quantiSfruttano = (quanti: number) => (quanti >= 6 ? 3 : quanti >= 3 ? 2 : 1);
/** Vero se quel posto spetta a chi guida la squadra. */
export const postoDiGuida = (t: Struttura, i: number) => t.apre.length > 0 && t.ruolo(i, -1) === "apertura";

/** Nella prima palestra chi gioca ha poche risposte: clima e simili arrivano dalla seconda. */
const LIVELLO_CAMPO = 20;
const MINIMO_GUIDE = 2;
const MINIMO_SFRUTTANO = 5;
/** Da qui un Pokémon di un altro tipo può guidare una squadra a tema senza snaturarla. */
const SQUADRA_AMPIA = 5;

/**
 * Sceglie una strategia che questa squadra può usare; null se nessuna va bene o se tocca a una squadra equilibrata.
 * `usate`: quante volte è già uscita nella partita, per non ripeterla.
 */
export function scegliStruttura(
  r: { grado: Grado; livello: number; tipo: number | null; quanti: number; esclusa: Struttura | null; evolcondensa: boolean }, pool: readonly Specie[], famiglie: Famiglie,
  dati: DatiMosse, caso: Casuale, usate: ReadonlyMap<NomeStruttura, number>, aperture: boolean,
): Struttura | null {
  if (r.quanti < 3 || (caso.numero() < SENZA_STRATEGIA[r.grado] && !r.esclusa)) return null;
  const delTipo = (s: Specie) => r.tipo === null || s.tipi.includes(r.tipo);
  const adatte = STRUTTURE.flatMap((t) => {
    if (t === r.esclusa || (t.apre.length > 0 && r.livello < LIVELLO_CAMPO)) return [];
    const possibili = possibiliIn({ grado: r.grado, livello: r.livello, campo: t.campo, evolcondensa: r.evolcondensa }, pool, famiglie);
    if (t.apre.length > 0) {
      const guide = possibili.filter((s) => (delTipo(s) || r.quanti >= SQUADRA_AMPIA) &&
        (aperture ? comeApre(t, s, r.livello, dati) !== null : comeApre(t, s, r.livello, dati) === "abilita"));
      if (guide.length < MINIMO_GUIDE) return [];
    }
    if (possibili.filter((s) => delTipo(s) && sfrutta(t, s, r.livello, dati)).length < MINIMO_SFRUTTANO) return [];
    const adatta = r.tipo !== null && t.tipi.includes(r.tipo) ? 2 : 1;
    return [{ t, peso: adatta / (1 + (usate.get(t.nome) ?? 0) * 3) }];
  });
  let resto = caso.numero() * adatte.reduce((x, a) => x + a.peso, 0);
  return (adatte.find((a) => (resto -= a.peso) <= 0) ?? adatte[0])?.t ?? null;
}
/**
 * Quante squadre restano senza una strategia precisa. Le strategie devono essere una sorpresa ogni tanto, non la regola:
 * circa sei boss per partita e un allenatore ogni venti.
 */
const SENZA_STRATEGIA: Record<Grado, number> = { boss: 0.6, scelto: 0.8, rivale: 1, normale: 1 };
