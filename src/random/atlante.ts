// Tutto quello che serve per seguire una partita mentre si gioca: chi si trova dove, il livello massimo prima di ogni
// boss, le squadre dei boss e come evolve ogni Pokémon. Nasce insieme alla ROM e resta sul dispositivo di chi gioca.
import { u16 } from "../core/binario.ts";
import type { Narc } from "../core/narc.ts";
import { inAcqua, mosso, posti, raro } from "../dati/incontri.ts";
import type { NomeSpeciale } from "../dati/incontri-speciali.ts";
import type { NegozioNuovo } from "../dati/negozi.ts";
import { leggiEvoluzioni, METODO, type Specie } from "../dati/specie.ts";
import type { Profilo } from "../giochi/profili.ts";
import type { Schierato } from "./genera.ts";
import { peso } from "./giocatore.ts";
import type { MosseDiSpecie } from "./mosse-utili.ts";
import type { PalestraCambiata } from "./palestre.ts";

/** Specie, livello minimo e massimo, dove: 0 a terra, 1 a terra ma raro, 2 in acqua, 3 in acqua ma raro. */
export type Presenza = readonly [specie: number, minimo: number, massimo: number, dove: 0 | 1 | 2 | 3];
/** I piani di una stessa grotta hanno lo stesso nome, quindi sono un luogo solo. */
export interface Luogo {
  /** Nome preso dalla ROM; "" se non c'è. */
  nome: string;
  /** Primo file degli incontri: dà un nome ai luoghi che non ce l'hanno e distingue quelli speciali. */
  zona: number;
  /** Numeri del luogo nel gioco: nel salvataggio dicono dove è stato preso un Pokémon. */
  numeri: number[];
  /** Prima di quale tappa si apre; -1 se si visita a storia finita o non si sa. */
  tappa: number;
  speciale: NomeSpeciale | null;
  chi: Presenza[];
}
export interface MembroBoss { specie: number; livello: number; strumento: string; mosse: string[] }
export interface Atlante {
  versione: 1;
  /** Nome italiano di ogni tappa, come nei profili, e livello del Pokémon più forte di chi la chiude. */
  tappe: { nome: string; livello: number; /** Solo se la palestra ha cambiato tipo. */ tipo?: number }[];
  boss: { tappa: number; nome: string; pokemon: MembroBoss[] }[];
  luoghi: Luogo[];
  /** Per numero di specie: nome, tipi e famiglia, cioè il numero di un parente uguale per tutti. */
  nomi: string[];
  tipi: number[][];
  famiglia: number[];
  /** Da, a, metodo e valore, come nel gioco dopo le modifiche. */
  evoluzioni: (readonly [da: number, a: number, metodo: number, valore: number])[];
  /** Nomi degli strumenti e delle mosse che servono a evolvere. */
  strumenti: Record<number, string>;
  mosse: Record<number, string>;
  /** Dove si comprano gli strumenti per evolvere: numero del negozio, come nelle istruzioni. */
  vendita: { negozio: string; strumenti: number[] }[];
  starter: number[];
  regali: { tappa: string; specie: number; livello: number }[];
  /** Solo con "Mosse più utili": che cosa impara ogni specie (livello, mossa, 1 se è nuova) e come si chiamano le mosse. */
  apprese?: { elenchi: Record<number, (readonly [livello: number, mossa: number, nuova: number])[]>; nomi: Record<number, string> };
}

/** Metodi che chiedono uno strumento: il valore è il suo numero. */
export const CON_STRUMENTO: ReadonlySet<number> = new Set([METODO.scambioConStrumento, METODO.pietra, 17, 18, METODO.strumentoDiGiorno, METODO.strumentoDiNotte]);
export const CON_MOSSA = 21;

export interface Materiale {
  profilo: Profilo;
  specie: readonly Specie[];
  famiglia: readonly number[];
  /** Incontri e squadre dopo le modifiche, zone speciali comprese. */
  incontri: Narc;
  evoluzioni: Narc;
  livelloDi: (allenatore: number) => number;
  squadraDi: (allenatore: number) => Schierato[];
  /** File degli incontri aperti prima di ogni tappa, in ordine di viaggio. */
  viaggio: readonly (readonly number[])[];
  /** Numeri dei luoghi di ogni file degli incontri. */
  numeri: ReadonlyMap<number, readonly number[]>;
  nomiLuoghi: readonly string[] | null;
  speciali: ReadonlyMap<number, { nome: NomeSpeciale; luoghi?: readonly number[] }>;
  nomi: readonly string[] | null;
  nomiStrumenti: readonly string[] | null;
  nomiMosse: readonly string[] | null;
  allenatori: ReadonlyMap<number, string>;
  vendita: readonly NegozioNuovo[];
  starter: readonly number[];
  regali: Atlante["regali"];
  /** Palestre che hanno cambiato tipo. */
  palestre: readonly PalestraCambiata[];
  apprese?: readonly MosseDiSpecie[];
}

export function componiAtlante(m: Materiale): Atlante {
  const { profilo, specie } = m;
  const evoluzioni = m.evoluzioni.file.slice(0, specie.length).flatMap((dati, da) => (
    da === 0 ? [] : leggiEvoluzioni(dati).filter((e) => specie[e.specie]).map((e) => [da, e.specie, e.metodo, e.parametro] as const)));
  const nominati = (quali: ReadonlySet<number>, nomi: readonly string[] | null) => Object.fromEntries(
    [...new Set(evoluzioni.flatMap(([, , metodo, valore]) => (quali.has(metodo) ? [valore] : [])))].map((id) => [id, nomi?.[id] ?? ""]));
  return {
    versione: 1,
    tappe: profilo.tappe.map((t) => {
      const nuovo = m.palestre.find((x) => t.boss.some(([id]) => id === x.capo));
      return { nome: t.nome, livello: Math.max(0, ...t.boss.map(([id]) => m.livelloDi(id!))), ...(nuovo ? { tipo: nuovo.a } : {}) };
    }),
    boss: profilo.tappe.flatMap((t, tappa) => t.boss.flatMap(([id]) => {
      const pokemon = m.squadraDi(id!).map((p) => ({
        specie: p.specie, livello: p.livello, strumento: p.strumento ? m.nomiStrumenti?.[p.strumento] ?? "" : "",
        mosse: p.mosse.flatMap((x) => m.nomiMosse?.[x] ?? []),
      }));
      return pokemon.length > 0 ? [{ tappa, nome: m.allenatori.get(id!) ?? "", pokemon }] : [];
    })),
    luoghi: luoghiDi(m),
    nomi: specie.map((s) => (s.id === 0 ? "" : m.nomi?.[s.id] ?? "")),
    tipi: specie.map((s) => [...new Set(s.tipi)]),
    famiglia: specie.map((s) => m.famiglia[s.id] ?? s.id),
    evoluzioni,
    strumenti: nominati(CON_STRUMENTO, m.nomiStrumenti),
    mosse: nominati(new Set([CON_MOSSA]), m.nomiMosse),
    vendita: m.vendita.map((v) => ({ negozio: `${v.negozio}`, strumenti: v.oggetti.map((x) => x.id) })),
    starter: [...m.starter],
    regali: m.regali,
    ...(m.apprese ? { apprese: {
      elenchi: Object.fromEntries(m.apprese.map((e) => [e.specie, e.voci.map(([mossa, livello]) => [livello, mossa, Number(e.nuove.includes(mossa))] as const)])),
      nomi: Object.fromEntries([...new Set(m.apprese.flatMap((e) => e.voci.map(([mossa]) => mossa)))].map((id) => [id, m.nomiMosse?.[id] ?? ""])),
    } } : {}),
  };
}

function luoghiDi({ profilo, incontri, viaggio, numeri, nomiLuoghi, speciali }: Materiale): Luogo[] {
  /** Nella quarta generazione quei posti dicono l'ora del giorno, non un incontro che capita ogni tanto. */
  const insolito = (p: Parameters<typeof raro>[0]) => raro(p) || (profilo.generazione === 5 && mosso(p));
  const tappaDi = new Map<number, number>();
  viaggio.forEach((zone, tappa) => zone.forEach((z) => { if (!tappaDi.has(z)) tappaDi.set(z, tappa); }));
  const inOrdine = [...tappaDi.keys(), ...incontri.file.keys()].filter((z, i, tutte) => tutte.indexOf(z) === i);
  interface Visto { specie: number; minimo: number; massimo: number; acqua: boolean; raro: boolean; peso: number }
  const trovati = new Map<string, Luogo & { visti: Map<string, Visto> }>();
  for (const zona of inOrdine) {
    const dati = incontri.file[zona];
    if (!dati) continue;
    const presenti = posti(dati).flatMap((p) => {
      const specie = u16(dati, p.pos) & 0x7ff;
      return specie === 0 ? [] : [{ p, specie, minimo: dati[p.pos + 2]!, massimo: dati[p.pos + 3]! }];
    });
    if (presenti.length === 0) continue;
    const speciale = speciali.get(zona);
    const suoi = speciale ? speciale.luoghi ?? [] : numeri.get(zona) ?? [];
    const nome = suoi.map((n) => nomiLuoghi?.[n]).filter(Boolean).join(" / ");
    const chiave = speciale ? `${speciale.nome} ${nome}` : nome || `zona ${zona}`;
    const luogo: Luogo & { visti: Map<string, Visto> } = trovati.get(chiave) ?? {
      nome, zona, numeri: [], tappa: tappaDi.get(zona) ?? -1, speciale: speciale?.nome ?? null, chi: [], visti: new Map(),
    };
    trovati.set(chiave, luogo);
    for (const n of suoi) if (!luogo.numeri.includes(n)) luogo.numeri.push(n);
    for (const { p, specie, minimo, massimo } of presenti) {
      const acqua = inAcqua(p);
      const gia = luogo.visti.get(`${specie} ${acqua}`) ?? { specie, minimo, massimo, acqua, raro: true, peso: 0 };
      luogo.visti.set(`${specie} ${acqua}`, {
        ...gia, minimo: Math.min(gia.minimo, minimo), massimo: Math.max(gia.massimo, massimo),
        raro: gia.raro && insolito(p), peso: gia.peso + peso(p),
      });
    }
  }
  return [...trovati.values()].map(({ visti, ...luogo }) => ({
    ...luogo,
    chi: [...visti.values()].sort((a, b) => Number(a.acqua) - Number(b.acqua) || Number(a.raro) - Number(b.raro) || b.peso - a.peso)
      .map((v) => [v.specie, v.minimo, v.massimo, ((v.acqua ? 2 : 0) + (v.raro ? 1 : 0)) as Presenza[3]] as const),
  }));
}

/** Un atlante letto da un file: null se non ha la forma giusta. Può venire da un'altra persona, quindi non ci si fida. */
export function leggiAtlante(x: unknown): Atlante | null {
  const a = x as Atlante;
  const numero = (v: unknown) => Number.isInteger(v) && (v as number) >= -1 && (v as number) <= 0xffff;
  const testo = (v: unknown) => typeof v === "string" && v.length <= 200;
  const elenco = <T>(v: readonly T[], buono: (x: T) => unknown, massimo = 2000) => Array.isArray(v) && v.length <= massimo && v.every(buono);
  const nomi = (v: Record<number, string>) => typeof v === "object" && v !== null && Object.values(v).every(testo);
  try {
    return a.versione === 1
      && elenco(a.tappe, (t) => testo(t.nome) && numero(t.livello) && (t.tipo === undefined || (numero(t.tipo) && t.tipo >= 0 && t.tipo < 17)))
      && elenco(a.boss, (b) => numero(b.tappa) && testo(b.nome) && elenco(b.pokemon, (p) => (
        numero(p.specie) && numero(p.livello) && testo(p.strumento) && elenco(p.mosse, testo, 4)), 6))
      && elenco(a.luoghi, (l) => testo(l.nome) && numero(l.zona) && numero(l.tappa) && elenco(l.numeri, numero)
        && (l.speciale === null || testo(l.speciale)) && elenco(l.chi, (c) => elenco(c, numero) && c.length === 4))
      && elenco(a.nomi, testo) && elenco(a.tipi, (t) => elenco(t, numero, 2)) && elenco(a.famiglia, numero)
      && elenco(a.evoluzioni, (e) => elenco(e, numero) && e.length === 4) && nomi(a.strumenti) && nomi(a.mosse)
      && elenco(a.vendita, (v) => testo(v.negozio) && elenco(v.strumenti, numero))
      && elenco(a.starter, numero, 3) && elenco(a.regali, (r) => testo(r.tappa) && numero(r.specie) && numero(r.livello))
      && (a.apprese === undefined || (nomi(a.apprese.nomi) && elenco(Object.values(a.apprese.elenchi), (e) => elenco(e, (v) => elenco(v, numero) && v.length === 3, 30))))
      ? a : null;
  } catch {
    return null;
  }
}
