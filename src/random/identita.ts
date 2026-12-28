// Abilità e tipi casuali. Si cambiano per primi, nella forma originale del gioco: tutto il resto (squadre studiate, percorsi,
// palestre) si costruisce poi sui dati nuovi. Le famiglie restano coerenti: chi si evolve tiene ciò che aveva.
import { u16, type Byte } from "../core/binario.ts";
import type { Narc } from "../core/narc.ts";
import { leggiEvoluzioni } from "../dati/specie.ts";
import { efficacia } from "../dati/tipi.ts";
import { QUANTI_TIPI, type Opzioni } from "./opzioni.ts";
import { casuale, type Casuale } from "./rng.ts";

/** Dove stanno i dati nelle statistiche di una generazione. */
export interface FormaStatistiche {
  ultimaSpecie: number;
  /** Posizioni delle abilità: due, e nella quinta generazione anche quella nascosta. */
  abilita: readonly number[];
  /** Posizione dei cicli per schiudere l'uovo e valore più basso che il gioco accetta. */
  uova: readonly [posizione: number, minimo: number];
  /** Numero del tipo nel gioco -> numero nella quinta generazione, e il contrario. */
  tipo: (t: number) => number;
  tipoNelGioco: (t: number) => number;
  /** File delle altre forme di una specie, per esempio Deoxys. */
  forme: (id: number, dati: Uint8Array) => number[];
}
/** Le forme della quarta generazione stanno in fondo: Deoxys, Wormadam, Giratina, Shaymin, Rotom. */
const FORME_QUARTA: Readonly<Record<number, readonly number[]>> = {
  386: [496, 497, 498], 413: [499, 500], 487: [501], 492: [502], 479: [503, 504, 505, 506, 507],
};
export const STATISTICHE_QUARTA: FormaStatistiche = {
  ultimaSpecie: 493, abilita: [22, 23], uova: [17, 0],
  // Il tipo 9 ("???") nella quinta non c'è più: quelli dopo scalano di uno.
  tipo: (t) => (t > 9 ? t - 1 : t), tipoNelGioco: (t) => (t >= 9 ? t + 1 : t),
  forme: (id) => [...FORME_QUARTA[id] ?? []],
};
export const STATISTICHE_QUINTA: FormaStatistiche = {
  ultimaSpecie: 649, abilita: [24, 25, 26], uova: [19, 1], tipo: (t) => t, tipoNelGioco: (t) => t,
  forme: (id, dati) => {
    const [prima, quante] = [u16(dati, 28), dati[32]!];
    return prima > 649 && quante > 1 ? Array.from({ length: quante - 1 }, (_, i) => prima + i) : [];
  },
};

/** Chi ha una di queste abilità non cambia: da sola decide forma o resistenza. Previsioni, Magidifesa, Multitipo, Regalfiore, Stato Zen. */
const LEGATE = new Set([59, 25, 121, 122, 161]);
/** Non si danno a nessun altro: le precedenti, quelle che impediscono la fuga, quelle dannose e quelle che rompono l'equilibrio. */
const VIETATE = new Set([
  ...LEGATE, 23, 71, // Pedinombra, Trappoarena: dai selvatici non si scapperebbe
  54, 112, 129, 103, 100, // Pigrone, Lentoinizio, Sconforto, Impaccio, Rallentatore
  150, 141, // Sosia, Altalena
]);
/** Magidifesa: colpisce solo ciò che è superefficace. Con pochi punti deboli chi la possiede sarebbe imbattibile. */
const MAGIDIFESA = 25;
const DEBOLEZZE_MINIME = 4;
const debolezze = (tipi: readonly number[]) => Array.from({ length: QUANTI_TIPI }, (_, t) => t).filter((t) => efficacia(t, tipi) > 1).length;
/** Raddoppiano l'attacco: solo a chi ne ha poco. */
const FORZUTE = new Set([37, 74]);
const ATTACCO_BASSO = 60;
/** Arceus cambia tipo con le lastre: resta com'è. */
const ARCEUS = 493;

export interface Identita {
  /** Specie -> tipi nuovi, con i numeri della quinta generazione. */
  tipi: Map<number, number[]>;
  /** Specie -> abilità nuove, nell'ordine dei posti; 0 se il posto è vuoto. */
  abilita: Map<number, number[]>;
}

/** Specie in ordine di crescita: prima chi non nasce da nessuno, poi le evoluzioni. */
function* perFamiglie(evoluzioni: Narc, ultima: number): Generator<[id: number, padre: number | null]> {
  const padre = new Map<number, number>();
  for (let id = 1; id <= ultima; id++) for (const e of leggiEvoluzioni(evoluzioni.file[id]!)) if (!padre.has(e.specie)) padre.set(e.specie, id);
  const visti = new Set<number>();
  const coda: number[] = [];
  for (let id = 1; id <= ultima; id++) if (!padre.has(id)) coda.push(id);
  for (let id = 1; id <= ultima; id++) coda.push(id); // chi restasse fuori viene comunque visto una volta
  for (let i = 0; i < coda.length; i++) {
    const id = coda[i]!;
    if (visti.has(id)) continue;
    visti.add(id);
    yield [id, visti.has(padre.get(id)!) ? padre.get(id)! : null];
    coda.splice(i + 1, 0, ...leggiEvoluzioni(evoluzioni.file[id]!).map((e) => e.specie).filter((s) => s <= ultima && padre.get(s) === id));
  }
}

/** Un tipo per volta, senza ripetersi finché non sono usciti tutti: così nessun tipo resta raro. */
function sacchetto(caso: Casuale): (diverso: readonly number[]) => number {
  let pieno: number[] = [];
  return (diverso) => {
    if (!pieno.some((t) => !diverso.includes(t))) pieno.push(...Array.from({ length: QUANTI_TIPI }, (_, t) => t));
    const scelto = caso.scegli(pieno.filter((t) => !diverso.includes(t)));
    pieno.splice(pieno.indexOf(scelto), 1);
    return scelto;
  };
}

/** Tipi di chi si evolve: resta uguale ciò che nel gioco restava uguale, cambia ciò che cambiava. */
function tipiDi(prima: readonly number[], padrePrima: readonly number[] | null, padreDopo: readonly number[], pesca: (diverso: readonly number[]) => number) {
  const dopo: number[] = [];
  for (const [posto, t] of prima.entries()) {
    const comeIlPadre = padrePrima?.indexOf(t) ?? -1;
    const ereditato = padreDopo[comeIlPadre];
    dopo[posto] = ereditato !== undefined && !dopo.includes(ereditato) ? ereditato : -1;
  }
  return dopo.map((t, posto) => {
    if (t >= 0) return t;
    const nuovo = pesca([...dopo, ...(padrePrima ? padreDopo : [])]);
    dopo[posto] = nuovo;
    return nuovo;
  });
}

/** Modifica `statistiche.file`. */
export function mescolaIdentita(statistiche: Narc, evoluzioni: Narc, o: Opzioni, forma: FormaStatistiche): Identita {
  const nuova: Identita = { tipi: new Map(), abilita: new Map() };
  const [conTipi, conAbilita] = [o.extra.includes("tipi"), o.extra.includes("abilita")];
  if (!conTipi && !conAbilita) return nuova;
  const originali = statistiche.file.map((d) => d.slice());
  const tipiPrima = (id: number) => [...new Set([originali[id]![6]!, originali[id]![7]!])].map(forma.tipo);
  const abilitaPrima = (id: number) => forma.abilita.map((p) => originali[id]![p]!);
  const scrivi = (file: number, cambia: (d: Byte) => void) => {
    const d = statistiche.file[file]?.slice() as Byte | undefined;
    if (!d) return;
    cambia(d);
    statistiche.file[file] = d;
  };
  const specie = Array.from({ length: forma.ultimaSpecie }, (_, i) => i + 1);
  const pesca = sacchetto(casuale(o.seme, "tipi"));
  const caso = casuale(o.seme, "abilita");
  // Solo abilità che in questo gioco esistono davvero.
  const esistenti = [...new Set(specie.flatMap(abilitaPrima))].filter((a) => a > 0 && !VIETATE.has(a)).sort((a, b) => a - b);

  for (const [id, padre] of perFamiglie(evoluzioni, forma.ultimaSpecie)) {
    if (originali[id]!.every((b) => b === 0)) continue;
    if (conTipi && id !== ARCEUS) {
      const prima = tipiPrima(id);
      const tipi = tipiDi(prima, padre === null ? null : tipiPrima(padre), padre === null ? [] : nuova.tipi.get(padre) ?? tipiPrima(padre), pesca);
      if (o.versione >= 5 && abilitaPrima(id).includes(MAGIDIFESA) && debolezze(tipi) < DEBOLEZZE_MINIME) {
        // Si cambia solo un tipo che non viene dalla famiglia: quanti ne ha resta uguale.
        const posto = prima.findIndex((t) => padre === null || !tipiPrima(padre).includes(t));
        const adatti = Array.from({ length: QUANTI_TIPI }, (_, t) => t)
          .filter((t) => !tipi.includes(t) && debolezze(tipi.with(posto, t)) >= DEBOLEZZE_MINIME);
        if (posto >= 0 && adatti.length > 0) tipi[posto] = casuale(o.seme, "tipi/magidifesa").scegli(adatti);
      }
      nuova.tipi.set(id, tipi);
    }
    if (conAbilita && !abilitaPrima(id).some((a) => LEGATE.has(a))) {
      const prima = abilitaPrima(id);
      const delPadre = padre === null ? undefined : nuova.abilita.get(padre);
      const ammesse = esistenti.filter((a) => !FORZUTE.has(a) || originali[id]![1]! <= ATTACCO_BASSO);
      const dopo: number[] = [];
      prima.forEach((a, posto) => {
        // Un posto vuoto, o uguale al primo, resta così: il gioco lo legge come "una sola abilità".
        if (a === 0 || (posto > 0 && a === prima[0])) dopo[posto] = a === 0 ? 0 : dopo[0]!;
        else if (delPadre?.[posto] && !dopo.includes(delPadre[posto]!) && ammesse.includes(delPadre[posto]!)) dopo[posto] = delPadre[posto]!;
        else dopo[posto] = caso.scegli(ammesse.filter((x) => !dopo.includes(x)));
      });
      nuova.abilita.set(id, dopo);
    }
    const uguali = (a: readonly number[], b: readonly number[]) => a.join() === b.join();
    for (const file of [id, ...forma.forme(id, originali[id]!)]) {
      if (!originali[file]) continue;
      // Le forme che nel gioco avevano gli stessi tipi (o abilità) della specie li hanno uguali anche adesso.
      const tipi = nuova.tipi.get(id);
      if (tipi && uguali(tipiPrima(file), tipiPrima(id))) {
        scrivi(file, (d) => { [d[6], d[7]] = [tipi[0]!, tipi[1] ?? tipi[0]!].map(forma.tipoNelGioco) as [number, number]; });
      }
      const abilita = nuova.abilita.get(id);
      if (abilita && uguali(abilitaPrima(file), abilitaPrima(id))) {
        scrivi(file, (d) => forma.abilita.forEach((p, i) => { d[p] = abilita[i]!; }));
      }
    }
  }
  return nuova;
}

/** Le uova si schiudono al primo controllo del gioco, dopo pochi passi. */
export function uovaRapide(statistiche: Narc, forma: FormaStatistiche): void {
  const [posizione, minimo] = forma.uova;
  statistiche.file.forEach((d, i) => {
    if (d.length <= posizione || d.every((b) => b === 0)) return;
    const nuovo = d.slice();
    nuovo[posizione] = minimo;
    statistiche.file[i] = nuovo;
  });
}
