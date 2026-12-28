// Scambi con i personaggi e oggetti a terra: apre gli archivi (già cambiati dal resto della creazione), usa i generatori e
// rimette tutto al suo posto. Se qualcosa non è come previsto, quella parte del gioco resta originale.
import { scriviU16, u32, type Byte } from "../core/binario.ts";
import type { Codice } from "../core/codice.ts";
import { ErroreRom } from "../core/errori.ts";
import { apriNarc, salvaNarc, type Narc } from "../core/narc.ts";
import { leggiFile, type Rom } from "../core/nds.ts";
import { apriOverlay, cambiaOverlay, segnaOverlay } from "../core/overlay.ts";
import { puoCrescere, type Pezzo } from "../core/patch.ts";
import { cercasfideConBox, compagnoConBox, tastoConBox } from "../dati/box-ovunque.ts";
import { conScriptDelBox, numeriDelFile, puntiBox, scriptDelPc, tastoYConBox, type CodiceCaricato } from "../dati/box-quinta.ts";
import { applica, type Ritocco } from "../dati/comodita.ts";
import type { DatiMosse } from "../dati/mosse.ts";
import { leggiOggetti, scriviOggetti } from "../dati/oggetti.ts";
import { cambiaDialoghi, leggiScambi, scriviScambio, siPuoCambiare, type Cambio } from "../dati/scambi.ts";
import type { Specie } from "../dati/specie.ts";
import { leggiTesto } from "../dati/testo.ts";
import { righeQuarta, senzaFine } from "../dati/testo-quarta.ts";
import { eventi, passeggiata } from "../giochi/comodita.ts";
import { generazioneDi } from "../giochi/generazioni.ts";
import { oggettiDi, scambiDi } from "../giochi/luoghi-nascosti.ts";
import type { Profilo } from "../giochi/profili.ts";
import type { Famiglie } from "./famiglie.ts";
import { mescolaOggetti, numeroMt, type MtSpostata } from "./oggetti.ts";
import type { Opzioni } from "./opzioni.ts";
import { mescolaScambi } from "./scambi.ts";

export interface AltriCambi {
  /** Null se spenti, vuoto se in questa ROM non è stato possibile. */
  scambi: { elenco: Cambio[]; nomiVecchi: boolean } | null;
  oggetti: { quanti: number; mt: MtSpostata[] } | null;
}
export interface Banco {
  rom: Rom; profilo: Profilo; o: Opzioni; specie: readonly Specie[]; famiglie: Famiglie; testi: Narc;
  /** File già pronti per la ROM: si aggiorna qui. */
  modifiche: Map<number, Byte>;
  /** Codice principale; serve solo nella quarta generazione. */
  codice: Codice | null;
}

/** Un archivio com'è adesso, con le modifiche già fatte; null se manca o se ha un'altra forma. */
export async function apriAdesso({ rom, modifiche }: Pick<Banco, "rom" | "modifiche">, percorso: string): Promise<[number, Narc] | null> {
  const id = rom.percorsi.get(percorso);
  if (id === undefined) return null;
  try {
    return [id, apriNarc(modifiche.get(id) ?? await leggiFile(rom, id))];
  } catch (e) {
    if (e instanceof ErroreRom) return null;
    throw e;
  }
}
const scriptDi = (profilo: Profilo) => (profilo.generazione === 5 ? profilo.archivi.script : profilo.script);
/** Attacco che all'inizio del gioco sarebbe troppo. */
const POTENZA_FORTE = 80;

export async function cambiaATerra(banco: Banco, mosse: DatiMosse): Promise<NonNullable<AltriCambi["oggetti"]> & { nelCodice: Pezzo[] }> {
  const niente = { quanti: 0, mt: [], nelCodice: [] };
  const { profilo, codice, o, modifiche } = banco;
  const aperto = await apriAdesso(banco, scriptDi(profilo));
  const posti = aperto && leggiOggetti(aperto[1], codice?.dati ?? null, oggettiDi(profilo.codice));
  if (!posti) return niente;
  const [id, script] = aperto;
  const forte = (mt: number) => mosse.mossa(mosse.mt[mt] ?? 0).potenza >= POTENZA_FORTE;
  const cambiati = mescolaOggetti(posti, profilo.generazione, o.seme, forte);
  const nascosti = scriviOggetti(script, posti);
  modifiche.set(id, salvaNarc(script));
  return {
    quanti: cambiati.quanti, mt: cambiati.mt.map(({ da, a }) => ({ da: numeroMt(da), a: numeroMt(a), mossa: mosse.mt[numeroMt(a)] ?? 0 })),
    nelCodice: codice ? nascosti.map((p) => {
      const dati = new Uint8Array(2);
      scriviU16(dati, 0, p.id);
      return { inizio: codice.inizio + p.pos, dati };
    }) : [],
  };
}

/** Il Box sempre a portata di mano. Restituisce le modifiche al codice principale, oppure null se in questa ROM non si può. */
export async function mettiBox(banco: Banco, lingua: string, altri: Pezzo[]): Promise<Pezzo[] | null> {
  const { rom, profilo, codice, modifiche } = banco;
  if (profilo.generazione === 5) return await boxQuinta(banco, altri) ? [] : null;
  if (!codice) return null;
  const script = await apriAdesso(banco, profilo.script);
  if (!script) return null;
  if (profilo.regione === "sinnoh") {
    const ritocchi = tastoConBox(codice.dati, u32(rom.intestazione, 0x28));
    if (!ritocchi || !cercasfideConBox(script[1])) return null;
    modifiche.set(script[0], salvaNarc(script[1]));
    return ritocchi.map(([pos, dati]) => ({ inizio: codice.inizio + pos, dati: dati as Byte }));
  }
  const testi = await apriAdesso(banco, profilo.archivi.testi);
  if (!testi || !compagnoConBox(codice.dati, script[1], testi[1], lingua)) return null;
  const pronti = salvaNarc(testi[1]);
  if (!await puoCrescere(rom, testi[0], pronti.length)) return null;
  modifiche.set(script[0], salvaNarc(script[1]));
  modifiche.set(testi[0], pronti);
  return [];
}

/** Nella quinta generazione il tasto Y sta in due overlay, che vanno cambiati insieme, e lo script in quello del PC. */
async function boxQuinta({ rom, profilo, modifiche }: Banco, altri: Pezzo[]): Promise<boolean> {
  if (profilo.generazione !== 5) return false;
  const script = await apriAdesso({ rom, modifiche }, profilo.archivi.script);
  if (!script) return false;
  const numeri = [eventi(profilo.codice), passeggiata(profilo.codice)] as const;
  try {
    const [a, b] = await Promise.all(numeri.map((n) => apriOverlay(rom, n, { modifiche, altri }))) as [CodiceCaricato, CodiceCaricato];
    const punti = puntiBox(a, b);
    const pc = scriptDelPc(script[1], a);
    const suoi = pc && numeriDelFile(a, pc.file);
    const nuovo = pc && conScriptDelBox(script[1].file[pc.file]!, pc);
    if (!punti || !suoi || !nuovo || suoi.primo + nuovo.posto > suoi.ultimo) return false;
    script[1].file[pc.file] = nuovo.file;
    const pronto = salvaNarc(script[1]);
    if (!await puoCrescere(rom, script[0], pronto.length)) return false;
    const ritocchi = tastoYConBox(punti, suoi.primo + nuovo.posto);
    const cambia = (n: number, r: Ritocco[]) => cambiaOverlay(rom, n, (c) => applica(c, r), { modifiche, altri });
    const fatti = await Promise.all([cambia(numeri[0], ritocchi.eventi), cambia(numeri[1], ritocchi.campo)]);
    if (fatti.some((f) => !f)) return false;
    for (const f of fatti) segnaOverlay(f!, modifiche, altri);
    modifiche.set(script[0], pronto);
    return true;
  } catch (e) {
    if (e instanceof ErroreRom) return false;
    throw e;
  }
}

export async function cambiaScambi(
  banco: Banco, contorno: Omit<Parameters<typeof mescolaScambi>[4], "tema">,
): Promise<NonNullable<AltriCambi["scambi"]>> {
  const niente = { elenco: [], nomiVecchi: false };
  const { rom, profilo, o, specie, famiglie, testi, modifiche } = banco;
  const dove = scambiDi(profilo.codice);
  const aperto = await apriAdesso(banco, dove.archivio);
  if (!aperto) return niente;
  const [id, archivio] = aperto;
  const conScript = dove.script.length > 0 ? await apriAdesso(banco, scriptDi(profilo)) : null;
  const script = conScript?.[1] ?? null;
  const scambi = leggiScambi(archivio, dove, generazioneDi(profilo).ultimaSpecie)?.filter((s) => siPuoCambiare(script, dove, s));
  if (!scambi?.length) return niente;
  const cambi = mescolaScambi(scambi, specie, famiglie, o.seme, { ...contorno, tema: o.tema });
  for (const { prima, dopo } of cambi) scriviScambio(archivio, script, dove, prima, dopo);
  modifiche.set(id, salvaNarc(archivio));
  if (conScript) modifiche.set(conScript[0], salvaNarc(conScript[1]));
  const elenco = cambi.filter((c) => !dove.maiUsate?.includes(c.prima.voce))
    .map((c): Cambio => (dove.qualsiasi?.includes(c.prima.voce) ? { ...c, qualsiasi: true } : c));
  // Nero e Bianco prendono i nomi dal numero del Pokémon, che negli script è già cambiato.
  if (dove.dialoghi.length === 0) return { elenco, nomiVecchi: false };

  const quinta = profilo.generazione === 5;
  const elencoNomi = testi.file[profilo.testi.specie];
  const nomi = !elencoNomi ? null : quinta ? leggiTesto(elencoNomi).map((r) => [...r].map((c) => c.charCodeAt(0))) : righeQuarta(elencoNomi)?.map(senzaFine);
  const storia = await apriAdesso(banco, quinta ? profilo.regali.storia : profilo.archivi.testi);
  if (!nomi || !storia) return { elenco, nomiVecchi: true };
  const { file, trovati } = cambiaDialoghi(storia[1], nomi, elenco.filter((c) => !c.qualsiasi), dove, profilo.generazione);
  file.forEach((dati, numero) => { storia[1].file[numero] = dati; });
  const pronto = salvaNarc(storia[1]);
  const entra = file.size === 0 || await puoCrescere(rom, storia[0], pronto.length);
  if (entra && file.size > 0) modifiche.set(storia[0], pronto);
  return { elenco, nomiVecchi: !entra || elenco.some((c) => !c.qualsiasi && !trovati.has(c.prima.voce)) };
}
