// "Mosse più utili": che cosa imparano i Pokémon salendo di livello. Si tolgono solo le mosse che in una partita normale
// non fanno niente. Mosse di stato, riduzioni e protezioni restano.
// 1. Fino al livello 20 ognuna sta dove è sempre stata; se mancano, si aggiungono un attacco del proprio tipo e uno di un altro.
// 2. Dopo arrivano a intervalli regolari, ma gli attacchi forti del proprio tipo mai più di 5 livelli dopo il gioco originale,
//    le altre mai più di 10: con gli avversari molto più alti nessuno deve aspettare venti livelli una mossa che avrebbe già.
// 3. Dove resta un vuoto si aggiunge una mossa solo se serve davvero. L'ultima arriva prima della Lega: in una Nuzlocke con il
//    limite di livello, quello che si impara dopo non si vedrebbe mai.
// Vale per i Pokémon di chi gioca e per i selvatici: agli allenatori restano le mosse che avrebbero avuto (`mosseIniziali`).
import { scriviU16, u16, type Byte } from "../core/binario.ts";
import type { Narc } from "../core/narc.ts";
import { CON_MOSSE, postiSquadra } from "../dati/allenatori.ts";
import type { DatiMosse } from "../dati/mosse.ts";
import { impara, METODO, type Evoluzione, type Specie } from "../dati/specie.ts";
import { soglia, type Famiglie } from "./famiglie.ts";
import { conMosse } from "./lotte.ts";
import { SCOMODE } from "./mosse-studiate.ts";
import { casuale } from "./rng.ts";
import { livelloAmmesso, traditrice } from "./traditrici.ts";

/**
 * Splash, Preveggenza e simili (Segugio, Miracolvista), Docciascudo e Fangata, quelle che servono solo nelle lotte in doppio
 * (Altruismo, Sonoqui, Polverabbia, Cambioposto, Cortesia) e quelle che contro gli allenatori non cambiano niente.
 */
export const INUTILI: ReadonlySet<number> = new Set([
  150, 193, 316, 357, 346, 300, 270, 266, 476, 502, 495, 293, 286, 288, 180, 477, 478, 472, 373, 278, 516,
]);
/** Ditto, Smeargle, Unown, Wobbuffet e Wynaut vivono della loro stranezza: non si toccano. */
const PARTICOLARI: ReadonlySet<number> = new Set([132, 201, 202, 235, 360]);
/** Mosse da MN: insegnarle salendo di livello riempirebbe un posto che spesso non si può più liberare. */
const DA_MN: ReadonlySet<number> = new Set([15, 19, 57, 70, 127, 148, 249, 250, 291, 431, 432]);
/** Hanno bisogno di pugni, zampe, zanne, corna o ali: vanno solo a chi le impara già in famiglia o da una MT. */
const DI_CORPO: ReadonlySet<number> = new Set([
  2, 5, 7, 8, 9, 10, 11, 12, 17, 21, 24, 26, 27, 29, 30, 31, 32, 44, 64, 65, 67, 146, 154, 158, 162, 163, 183, 223,
  224, 228, 231, 232, 235, 238, 242, 264, 279, 280, 299, 302, 305, 309, 325, 337, 358, 359, 370, 395, 400, 401, 404,
  407, 409, 418, 421, 422, 423, 424, 440, 454, 468, 490, 512, 529, 530, 534,
]);
/** Fanno male a chi le usa, lo bloccano per più turni o funzionano solo in casi particolari: chi le ha le tiene, ma non si regalano. */
const RISCHIOSE: ReadonlySet<number> = new Set([
  20, 26, 35, 36, 37, 38, 66, 80, 83, 99, 117, 128, 136, 168, 200, 205, 253, 265, 276, 301, 315, 328, 343, 344, 354, 359, 363, 364, 370, 374, 376,
  386, 394, 413, 434, 437, 452, 457, 463, 485, 528, 536, 543,
]);
/** Mosse di stato che cambiano una lotta, con il livello da cui ha senso impararle; `attacco` se servono solo a chi colpisce così. */
const DI_SOSTEGNO: readonly { mossa: number; da: number; attacco?: "fisico" | "speciale" }[] = [
  { mossa: 86, da: 12 }, { mossa: 261, da: 16 }, { mossa: 113, da: 18 }, { mossa: 115, da: 18 }, { mossa: 14, da: 24, attacco: "fisico" },
  { mossa: 339, da: 24, attacco: "fisico" }, { mossa: 347, da: 24, attacco: "speciale" }, { mossa: 397, da: 24 }, { mossa: 355, da: 28 },
];
/** Vanno bene a chiunque, quindi solo se non c'è di meglio: Protezione, Tossina, Sostituto. */
const PER_TUTTI: readonly { mossa: number; da: number }[] = [{ mossa: 182, da: 1 }, { mossa: 92, da: 16 }, { mossa: 164, da: 20 }];
/**
 * Attacchi leggeri che non chiedono un corpo particolare: chi con una MT può imparare una mossa forte di quel tipo sa usare anche
 * questi. Così Staryu, che con una MT impara Geloraggio, può avere Ventogelato già all'inizio.
 */
const LEGGERE: ReadonlySet<number> = new Set([52, 481, 55, 352, 84, 351, 345, 181, 196, 51, 341, 523, 16, 314, 93, 60, 317, 88, 466, 225, 555]);
/** Danno sempre uguale: per decidere quando arrivano valgono come attacchi deboli. */
const DANNO_FISSO: ReadonlySet<number> = new Set([49, 69, 82, 101, 149, 162]);
/** Per ogni tappa: entro questo livello serve un attacco del proprio tipo con circa questa potenza. */
export const TAPPE: readonly (readonly [livello: number, potenza: number])[] = [
  [8, 40], [14, 50], [20, 60], [26, 75], [33, 85], [42, 95],
];
const ABBASTANZA = 0.85;
/** Fin qui le mosse non cambiano livello: è l'inizio del viaggio, e chi gioca lo conosce. */
export const INIZIO = 20;
const ATTESA_LUNGA = 7;
/** Entro il primo livello serve un attacco di un altro tipo, forte almeno così, contro chi resiste al proprio. */
export const COPERTURA = { livello: 18, resa: 40 } as const;
/** Quanti livelli dopo il gioco originale può arrivare una mossa: gli attacchi forti del proprio tipo, e tutte le altre. */
export const RITARDO = { forti: 5, altre: 10 } as const;
/** Da questa resa un attacco del proprio tipo è di quelli su cui si costruisce una squadra. */
const FORTE = 60;
const RIEMPITIVI = 4;
/** Ogni quanti livelli arriva una mossa: circa 4 se la Lega è al 58, di più se i livelli sono stati alzati. */
export const intervallo = (ultimo: number) => Math.min(6, Math.max(3, ultimo / 15));

/** La potenza più alta che una mossa nuova può avere a quel livello: niente Lanciafiamme al 3. */
export function tettoNuove(livello: number): number {
  const prossima = TAPPE.find(([l]) => livello <= l) ?? TAPPE.at(-1)!;
  return prossima[1] + 10;
}
const potenzaGiusta = (livello: number) => (TAPPE.find(([l]) => livello <= l) ?? TAPPE.at(-1)!)[1];

type Voce = [mossa: number, livello: number];
/** Che cosa impara una specie, nell'ordine in cui lo impara; `nuove`: le mosse che nel gioco originale non aveva. */
export interface MosseDiSpecie { specie: number; voci: Voce[]; nuove: number[] }

const leggi = (dati: Uint8Array | undefined): Voce[] => {
  const voci: Voce[] = [];
  for (let pos = 0; dati && pos + 4 <= dati.length && u16(dati, pos) !== 0xffff; pos += 4) voci.push([u16(dati, pos), u16(dati, pos + 2)]);
  return voci;
};
function scrivi(voci: readonly Voce[]): Byte {
  const dati = new Uint8Array(voci.length * 4 + 4).fill(0xff);
  voci.forEach(([mossa, livello], i) => {
    scriviU16(dati, i * 4, mossa);
    scriviU16(dati, i * 4 + 2, livello);
  });
  return dati;
}

/** Le quattro mosse con cui il gioco fa nascere un Pokémon a quel livello: la quinta scaccia la prima. */
export function mosseIniziali(mosseApprese: Narc, specie: number, livello: number): number[] {
  const quattro: number[] = [];
  for (const [mossa, da] of leggi(mosseApprese.file[specie])) {
    if (da > livello) break;
    if (quattro.includes(mossa)) continue;
    if (quattro.length === 4) quattro.shift();
    quattro.push(mossa);
  }
  return quattro;
}

/** Le forme con un elenco tutto loro nella quarta generazione, dove le statistiche non dicono qual è: la prima di ogni specie. */
const PRIMA_FORMA: ReadonlyMap<number, number> = new Map([[386, 496], [413, 499], [487, 501], [492, 502], [479, 503]]);
/** Il file di una specie in una certa forma. Da Nero in poi lo dicono le statistiche. */
export function fileDellaForma(specie: number, forma: number, statistiche: Narc, generazione: 4 | 5): number {
  if (forma === 0) return specie;
  const dati = statistiche.file[specie];
  const primo = generazione === 5 ? (dati && forma < dati[0x20]! ? u16(dati, 0x1c) : 0) : PRIMA_FORMA.get(specie) ?? 0;
  return primo > 0 ? primo + forma - 1 : specie;
}

/**
 * Gli allenatori senza mosse scritte usano quelle che la specie impara salendo di livello: si scrivono quelle del gioco
 * originale, così gli avversari restano esattamente gli stessi anche se i Pokémon di chi gioca imparano altro.
 * `quali`: solo le squadre scritte in quel formato.
 */
export function fermaAvversari(
  record: Narc, squadre: Narc, mosseApprese: Narc, fileDi: (specie: number, forma: number) => number, quali?: number,
): void {
  record.file.forEach((scheda, id) => {
    const squadra = squadre.file[id];
    if (!squadra || scheda.length === 0 || scheda[0]! & CON_MOSSE || (quali !== undefined && scheda[0] !== quali)) return;
    const posti = postiSquadra(scheda, squadra);
    if (posti.length === 0) return;
    squadre.file[id] = conMosse(squadra, scheda[0]!, posti.map((p) => (
      mosseIniziali(mosseApprese, fileDi(u16(squadra, p + 4), u16(squadra, p + 6)), squadra[p + 2]!))));
    record.file[id] = scheda.slice();
    record.file[id]![0] = scheda[0]! | CON_MOSSE;
  });
}

/** Restituisce elenchi nuovi, senza toccare quelli ricevuti. `lega`: il livello entro cui si deve aver imparato tutto. */
export function mossePiuUtili(
  mosseApprese: Narc, specie: readonly Specie[], famiglie: Famiglie, dati: DatiMosse, ultimaSpecie: number, seme: string, lega: number,
): { mosseApprese: Narc; elenchi: MosseDiSpecie[] } {
  const vive = specie.filter((s) => s.id > 0 && s.id <= ultimaSpecie && s.forza > 0 && leggi(mosseApprese.file[s.id]).length > 0);
  const originali = new Map(vive.map((s) => [s.id, leggi(mosseApprese.file[s.id])]));
  // Mai più mosse di quante ne ha già il Pokémon che ne impara di più: il gioco ha riservato quello spazio.
  const massimo = Math.max(...[...originali.values()].map((e) => e.length));
  const { inFamiglia, delTipo } = chiImpara(vive, originali, famiglie, dati);
  const genitore = new Map(vive.flatMap((s) => s.evoluzioni.map((e) => [e.specie, { id: s.id, livello: livelloEvoluzione(e) }] as const)));
  const passaggi = (id: number): number => (genitore.has(id) ? 1 + passaggi(genitore.get(id)!.id) : 0);
  const file = [...mosseApprese.file];
  const pronti = new Map<number, { voci: Voce[]; scambiate: Map<string, number> }>();
  const nascite = new Map<number, number>();
  const passo = intervallo(lega);

  // Dalle forme base in su: chi evolve porta con sé ciò che sapeva già.
  for (const s of [...vive].sort((a, b) => passaggi(a.id) - passaggi(b.id) || a.id - b.id)) {
    const padre = genitore.get(s.id);
    const nascita = padre ? Math.max(padre.livello ?? INIZIO, nascite.get(padre.id) ?? 1) : 1;
    nascite.set(s.id, nascita);
    const prima = padre ? pronti.get(padre.id) : undefined;
    const suoi = originali.get(s.id)!;
    const scambiate = new Map<string, number>();
    if (PARTICOLARI.has(s.id)) {
      pronti.set(s.id, { voci: suoi, scambiate });
      continue;
    }
    const dopo = Math.max(INIZIO, nascita);
    const evolve = s.evoluzioni.some((e) => e.metodo === METODO.livello);
    const crescita = Math.min(lega, ...s.evoluzioni.filter((e) => e.metodo === METODO.livello).map((e) => e.parametro + 4));

    // Le mosse dell'inizio restano dove sono; le altre si mettono in coda, e il loro livello si decide alla fine.
    let voci: Voce[] = [];
    const coda: Voce[] = [];
    let tolte = 0;
    for (const [mossa, scritto] of suoi) {
      const livello = Math.max(scritto, livelloAmmesso(mossa));
      // Chi è già evoluto a quel livello sa quello che sapeva prima: conta quando lo impara la forma precedente.
      const sua = livello > INIZIO && livello < nascita && padre && originali.get(padre.id)!.some(([m]) => m === mossa);
      const daPrima = sua ? prima?.voci.find(([m]) => m === mossa)?.[1] ?? livello : livello;
      if (daPrima <= dopo) voci.push([mossa, daPrima]);
      else if (INUTILI.has(mossa)) tolte++;
      else coda.push([mossa, livello]);
    }
    // Quelle inutili che la forma precedente aveva dopo l'inizio non le ha più nessuno: arrivano le sue mosse nuove.
    if (prima) voci = voci.filter(([m, l]) => !(INUTILI.has(m) && l > INIZIO && l < nascita));
    voci.sort((a, b) => a[1] - b[1]);
    // Chi evolve con una pietra di solito non impara più niente: gli restano gli attacchi della forma precedente.
    if (padre && coda.length === 0 && tolte === 0) {
      coda.push(...originali.get(padre.id)!.filter(([m, l]) => l > INIZIO && dati.mossa(m).categoria !== 0 && !suoi.some(([x]) => x === m))
        .map(([m, l]): Voce => [m, Math.max(l, livelloAmmesso(m))]).slice(0, Math.max(0, massimo - voci.length)));
    }
    riordina(coda, dati);

    const caso = casuale(seme, `mosse/${famiglie.famiglia[s.id]}`);
    const gusti = new Map<number, number>();
    const gusto = (m: number) => {
      let g = gusti.get(m);
      if (g === undefined) gusti.set(m, g = caso.numero() * 8);
      return g;
    };
    /** Le mosse messe dopo l'inizio, con il livello a cui servono. */
    const fissate: Voce[] = [];
    const quante = () => voci.length + coda.length + fissate.length;

    /** Quanto rende un attacco a questa specie, senza contare il vantaggio del tipo. */
    const resa = (m: number) => {
      const x = dati.mossa(m);
      if (x.categoria === 0 || SCOMODE.has(m)) return 0;
      return x.potenza * x.colpi * Math.min(x.precisione || 100, 100) / 100
        * (x.categoria === 1 ? s.attacco : s.attaccoSpeciale) / Math.max(s.attacco, s.attaccoSpeciale, 1);
    };
    /** Le mosse che può conoscere chi l'ha cresciuto: per chi è evoluto, quelle di prima più quelle imparate dopo. */
    const note = (livello: number): number[] => [
      ...(prima ? prima.voci.filter(([, l]) => l <= Math.min(livello, nascita)) : []),
      ...[...voci, ...fissate].filter(([, l]) => l <= livello && (!prima || l >= nascita)),
    ].map(([m]) => m);
    const conUnaMt = new Set(dati.mt.filter((m, i) => impara(s, i) && dati.mossa(m).categoria !== 0 && !RISCHIOSE.has(m)).map((m) => dati.mossa(m).tipo));
    const naturale = (m: number) => {
      const mt = dati.mt.indexOf(m);
      return inFamiglia.get(famiglie.famiglia[s.id]!)?.has(m) ? 14 : mt >= 0 && impara(s, mt) ? 8
        : LEGGERE.has(m) && conUnaMt.has(dati.mossa(m).tipo) ? 4
        : !DI_CORPO.has(m) && delTuoTipo(m) && delTipo.has(m) ? 0 : null;
    };
    const delTuoTipo = (m: number) => s.tipi.includes(dati.mossa(m).tipo);
    const presenti = (livello: number) => new Set([...[...voci, ...coda, ...fissate].map(([m]) => m), ...note(livello)]);
    const candidati = [...new Set([...inFamiglia.get(famiglie.famiglia[s.id]!) ?? [], ...dati.mt, ...delTipo, ...LEGGERE])].flatMap((m) => {
      const [forza, vicina] = [resa(m), naturale(m)];
      return vicina === null || forza < 20 || INUTILI.has(m) || DA_MN.has(m) || RISCHIOSE.has(m) ? [] : [{ m, forza, vicina }];
    });
    /** L'attacco più adatto a quel livello tra quelli che passano il filtro. */
    const attacco = (livello: number, minimo: number, va: (m: number) => boolean): number | null => {
      const tetto = tettoNuove(livello);
      const gia = presenti(livello);
      let scelta: number | null = null;
      let alto = -Infinity;
      for (const { m, forza, vicina } of candidati) {
        const x = dati.mossa(m);
        if (forza < minimo || x.potenza * x.colpi > tetto || gia.has(m) || !va(m) || traditrice(m, livello)) continue;
        const voto = vicina + gusto(m) - Math.abs(potenzaGiusta(livello) - forza) - (100 - Math.min(100, x.precisione || 100)) / 5;
        if (voto > alto) [scelta, alto] = [m, voto];
      }
      return scelta;
    };
    const aggiungi = (mossa: number, livello: number) => {
      const dove = voci.findIndex(([, l]) => l > livello);
      voci.splice(dove < 0 ? voci.length : dove, 0, [mossa, livello]);
    };
    const scambia = (posto: number, mossa: number) => {
      const [vecchia, livello] = voci[posto]!;
      scambiate.set(`${vecchia}/${livello}`, mossa);
      voci[posto] = [mossa, livello];
    };
    const inutili = () => voci.flatMap(([m, l], i) => (INUTILI.has(m) ? [{ i, l, m }] : []));
    /** Vero se a quel punto del viaggio manca un attacco del proprio tipo abbastanza forte. */
    const manca = (livello: number, potenza: number) => {
      const oggi = Math.max(0, ...note(livello).filter(delTuoTipo).map(resa));
      return oggi < potenza * ABBASTANZA ? { oggi } : null;
    };
    const cerca = (livello: number, potenza: number, oggi: number) => (
      attacco(livello, potenza * ABBASTANZA, delTuoTipo) ?? attacco(livello, Math.max(20, oggi * 1.25), delTuoTipo));

    // 1. Le mosse inutili che aveva anche prima di evolversi diventano le stesse di allora.
    for (const { i, l, m } of inutili()) {
      const stessa = prima?.scambiate.get(`${m}/${l}`);
      if (stessa === undefined || voci.some(([x]) => x === stessa)) continue;
      const suo = coda.findIndex(([x]) => x === stessa);
      if (suo >= 0) coda.splice(suo, 1);
      scambia(i, stessa);
    }

    // 2. Un attacco del proprio tipo a ogni tappa dell'inizio: al posto di una mossa inutile, se c'è.
    TAPPE.forEach(([livello, potenza], k) => {
      if (livello > INIZIO || livello <= nascita || livello > crescita) return;
      // Se il suo attacco arriva subito dopo, tanto vale aspettarlo.
      const vuoto = manca(livello + 2, potenza);
      if (!vuoto) return;
      const da = Math.max(nascita, k === 0 ? 0 : TAPPE[k - 1]![0]);
      const posto = inutili().filter(({ l }) => l <= livello + 2 && (l > da || (k === 0 && nascita === 1))).at(-1);
      if (!posto && quante() >= massimo) return;
      const quando = posto?.l ?? liberoVicino(voci, livello, da);
      const scelta = cerca(quando, potenza, vuoto.oggi);
      if (scelta === null) return;
      if (posto) scambia(posto.i, scelta);
      else aggiungi(scelta, quando);
    });

    // Il tipo Normale non è superefficace su niente: come copertura non conta.
    const diUnAltroTipo = (m: number) => !delTuoTipo(m) && dati.mossa(m).tipo !== 0 && resa(m) >= COPERTURA.resa;
    const presto = [...note(COPERTURA.livello + 2), ...coda.filter(([, l]) => l <= COPERTURA.livello + 4).map(([m]) => m)];
    if (nascita < COPERTURA.livello && crescita >= COPERTURA.livello && !presto.some(diUnAltroTipo)) {
      const posto = inutili().filter(({ l }) => l >= 9 && l <= COPERTURA.livello + 2).at(-1);
      const quando = posto?.l ?? liberoVicino(voci, COPERTURA.livello, 9);
      const scelta = posto || quante() < massimo ? attacco(quando, COPERTURA.resa, diUnAltroTipo) : null;
      if (scelta !== null && posto) scambia(posto.i, scelta);
      else if (scelta !== null) aggiungi(scelta, quando);
    }

    // 3. Al posto delle inutili rimaste: un attacco che colpisce altri tipi, oppure una mossa di sostegno, a turno.
    let turno = 0;
    /** `almeno`: in un posto che c'è già va bene anche una mossa per tutti; uno nuovo si riempie solo se ne vale la pena. */
    const utile = (livello: number, almeno = true): number | null => {
      const [gia, sa] = [presenti(livello), note(livello)];
      const tipi = new Set([...s.tipi, ...[...sa, ...coda.map(([m]) => m)].filter((m) => resa(m) >= 30).map((m) => dati.mossa(m).tipo)]);
      const migliore = Math.max(0, ...sa.filter(delTuoTipo).map(resa));
      const colpo = () => attacco(livello, potenzaGiusta(livello) * 0.7, (m) => !tipi.has(dati.mossa(m).tipo))
        ?? (almeno ? null : attacco(livello, Math.max(FORTE, migliore * 1.15), delTuoTipo));
      const impararla = ({ mossa, da }: { mossa: number; da: number }) => livello >= da && !gia.has(mossa) && dati.mt.includes(mossa) && impara(s, dati.mt.indexOf(mossa));
      const sostegno = () => DI_SOSTEGNO.filter((x) => impararla(x) && (!x.attacco || (x.attacco === "fisico") === (s.attacco >= s.attaccoSpeciale)))
        .sort((a, b) => gusto(b.mossa) - gusto(a.mossa))[0]?.mossa ?? null;
      // Due attacchi e una mossa di sostegno, poi si ricomincia.
      return (turno++ % 3 < 2 ? colpo() ?? sostegno() : sostegno() ?? colpo())
        ?? (almeno ? PER_TUTTI.find(impararla)?.mossa ?? attacco(livello, 20, () => true) : null);
    };
    for (const { i, l } of inutili()) {
      const scelta = utile(l);
      if (scelta !== null) scambia(i, scelta);
    }
    // Se non c'era niente di meglio, un posto vuoto vale quanto una mossa che non fa niente.
    if (voci.some(([m]) => !INUTILI.has(m))) voci = voci.filter(([m]) => !INUTILI.has(m));
    if (!prima && !evolve && quante() < massimo) {
      const livelli = [...new Set([1, ...voci.map(([, l]) => l)])];
      const buco = livelli.findIndex((l, i) => i > 0 && l - livelli[i - 1]! > ATTESA_LUNGA);
      const livello = buco < 0 ? 0 : Math.floor((livelli[buco]! + livelli[buco - 1]!) / 2);
      const scelta = livello > 0 ? utile(livello) : null;
      if (scelta !== null) aggiungi(scelta, livello);
    }

    // 4. Le tappe dopo l'inizio: prima si anticipa un attacco che imparerebbe comunque, poi si cerca altrove.
    for (const [livello, potenza] of TAPPE) {
      if (livello <= dopo || livello > crescita) continue;
      const vuoto = manca(livello, potenza);
      if (!vuoto) continue;
      const suo = coda.findIndex(([m]) => delTuoTipo(m) && resa(m) >= potenza * ABBASTANZA && dati.mossa(m).potenza <= tettoNuove(livello)
        && !RISCHIOSE.has(m) && !traditrice(m, livello));
      if (suo >= 0) {
        const [[mossa, scritto]] = coda.splice(suo, 1) as [Voce];
        fissate.push([mossa, Math.max(dopo + 1, livelloAmmesso(mossa), Math.min(livello, scritto + RITARDO.forti))]);
      }
      if (suo < 0 && quante() < massimo) {
        const scelta = cerca(livello, potenza, vuoto.oggi);
        if (scelta !== null) fissate.push([scelta, livello]);
      }
    }
    // Le altre a intervalli regolari, ognuna entro il suo limite.
    const messe = disponi(coda.map(([m, l]) => ({
      mossa: m, limite: l + (delTuoTipo(m) && resa(m) >= FORTE ? RITARDO.forti : RITARDO.altre),
    })), fissate, dopo, lega, evolve ? passo : null);
    coda.length = 0;
    fissate.splice(0, fissate.length, ...messe);
    // Dove resta un vuoto, una mossa nuova: una per ognuna di quelle tolte, qualcuna in più per chi non evolve.
    for (let k = 0; k < Math.max(tolte, evolve ? 0 : RIEMPITIVI) && quante() < massimo && lega > dopo; k++) {
      const livelli = [...new Set([dopo, ...fissate.map(([, l]) => l), lega])].sort((a, b) => a - b);
      const vuoti = livelli.slice(1).map((l, i) => ({ da: livelli[i]!, largo: l - livelli[i]! })).sort((a, b) => b.largo - a.largo);
      const { da, largo } = vuoti[0]!;
      if (largo < passo * 1.5) break;
      const livello = Math.round(da + largo / 2);
      const scelta = utile(livello, false);
      if (scelta === null) break;
      fissate.push([scelta, livello]);
    }

    voci = [...voci, ...fissate];
    // Chi si incontra già evoluto sa anche le mosse nuove di prima, se c'è posto.
    for (const [m, l] of prima?.voci ?? []) {
      if (l > 1 && l < nascita && voci.length < massimo && !voci.some(([x]) => x === m) && !originali.get(padre!.id)!.some(([x]) => x === m)) voci.push([m, l]);
    }
    voci.sort((a, b) => a[1] - b[1]);
    pronti.set(s.id, { voci, scambiate });
    file[s.id] = scrivi(voci);
  }
  const elenchi = [...pronti].sort(([a], [b]) => a - b).map(([id, { voci }]) => {
    const vecchie = new Set(originali.get(id)!.map(([m]) => m));
    return { specie: id, voci, nuove: voci.flatMap(([m]) => (vecchie.has(m) ? [] : [m])) };
  });
  return { mosseApprese: { ...mosseApprese, file }, elenchi };
}

/**
 * Prima gli attacchi deboli, che più tardi non userebbe nessuno; i più forti per ultimi. Le mosse di stato restano circa dove
 * erano, un po' anticipate: l'ultima mossa del viaggio deve essere un colpo che vale l'attesa.
 */
function riordina(coda: Voce[], dati: DatiMosse) {
  const [primo, ultimo] = [Math.min(...coda.map(([, l]) => l)), Math.max(...coda.map(([, l]) => l))];
  const posto = ([m, l]: Voce) => {
    const [x, dov] = [dati.mossa(m), ultimo === primo ? 0 : (l - primo) / (ultimo - primo)];
    if (x.categoria === 0) return dov * 0.7;
    const potenza = DANNO_FISSO.has(m) ? 40 : x.potenza <= 1 ? 70 : x.potenza * x.colpi;
    return (dov + Math.min(1, Math.max(0, (potenza - 40) / 90))) / 2;
  };
  const posti = new Map(coda.map((v) => [v, posto(v)]));
  coda.sort((a, b) => posti.get(a)! - posti.get(b)! || a[1] - b[1]);
}

/** Il livello a cui una specie evolve, se si può sapere: con pietre e affetto dipende da chi gioca. */
function livelloEvoluzione(e: Evoluzione): number | null {
  const perCondizione = e.metodo <= 3 || e.metodo > 14 || (e.metodo > METODO.scambioReciproco && e.metodo < 9);
  return perCondizione ? null : soglia(e);
}

/**
 * Distribuisce le mosse rimaste a intervalli regolari dopo `da`, l'ultima entro `a`, ma nessuna oltre il suo limite. Quelle
 * fissate arrivano quando servono; le altre occupano i posti rimasti, nell'ordine di sempre.
 * `passo`: per chi sta per evolversi, che di solito ha poche mosse: non le aspetta fino alla fine.
 */
function disponi(
  coda: readonly { mossa: number; limite: number }[], fissate: readonly Voce[], da: number, a: number, passo: number | null,
): Voce[] {
  const quante = coda.length + fissate.length;
  if (quante === 0) return [];
  // Chi evolve a ridosso della Lega impara il resto subito dopo.
  const fine = Math.max(a, da + Math.min(quante, 4));
  const messe: Voce[] = [...fissate];
  // Ogni passo è il più largo che permette a tutte quelle dopo di arrivare in tempo: così non si ammucchiano a ridosso dei limiti.
  let qui = da;
  coda.forEach(({ mossa }, i) => {
    const largo = Math.min((fine - qui) / (coda.length - i), ...coda.slice(i).map((x, k) => (Math.min(x.limite, fine) - qui) / (k + 1)));
    qui += Math.max(0, passo === null ? largo : Math.min(largo, passo * 1.5));
    messe.push([mossa, Math.max(da + 1, livelloAmmesso(mossa), Math.round(qui))]);
  });
  messe.sort((x, y) => x[1] - y[1]);
  // Due mosse troppo vicine: la prima si anticipa un po', se si può. Quelle fissate no: prima sarebbero troppo forti.
  const ferme = new Set(fissate);
  for (let i = messe.length - 2; i >= 0; i--) {
    const [mossa, livello] = messe[i]!;
    if (!ferme.has(messe[i]!)) messe[i]![1] = Math.max(Math.min(livello, da + 1), livelloAmmesso(mossa), Math.min(livello, messe[i + 1]![1] - 2));
  }
  return messe.sort((x, y) => x[1] - y[1]);
}

/** Un livello vicino in cui non si impara già altro, senza uscire dalla tappa. */
function liberoVicino(voci: readonly Voce[], livello: number, da: number): number {
  const occupati = new Set(voci.map(([, l]) => l));
  for (const prova of [0, -1, -2, -3]) if (livello + prova > da && !occupati.has(livello + prova)) return livello + prova;
  return livello;
}

/** Chi impara che cosa nel gioco: per famiglia, e le mosse comuni a più famiglie di quel tipo. */
function chiImpara(vive: readonly Specie[], elenchi: ReadonlyMap<number, Voce[]>, famiglie: Famiglie, dati: DatiMosse) {
  const inFamiglia = new Map<number, Set<number>>();
  const famiglieDi = new Map<number, Set<number>>();
  for (const s of vive) {
    const f = famiglie.famiglia[s.id]!;
    const mosse = inFamiglia.get(f) ?? new Set<number>();
    inFamiglia.set(f, mosse);
    for (const [m] of elenchi.get(s.id)!) {
      mosse.add(m);
      if ((s.tipiOriginali ?? s.tipi).includes(dati.mossa(m).tipo)) famiglieDi.set(m, (famiglieDi.get(m) ?? new Set()).add(f));
    }
  }
  return { inFamiglia, delTipo: new Set([...famiglieDi].filter(([, f]) => f.size >= 4).map(([m]) => m)) };
}
