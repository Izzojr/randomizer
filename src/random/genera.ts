import { leggi, u16, u32, type Byte } from "../core/binario.ts";
import { apriBlz, chiudiBlz } from "../core/compressione.ts";
import { ErroreRom } from "../core/errori.ts";
import { ispeziona } from "../core/ispezione.ts";
import { apriNarc, salvaNarc, type Narc } from "../core/narc.ts";
import { idDi, leggiFile, type Rom } from "../core/nds.ts";
import { costruisciRom, margine, type Pezzo } from "../core/patch.ts";
import { CON_MOSSE, CON_STRUMENTO, postiSquadra } from "../dati/allenatori.ts";
import { posti } from "../dati/incontri.ts";
import { luoghiDelleZone } from "../dati/luoghi.ts";
import {
  arricchisciMeandri, rifornisci, rifornisciPrimi, vendiEvoluzioni, type MerceVoluta, type NegozioNuovo,
} from "../dati/negozi.ts";
import { leggiMosse } from "../dati/mosse.ts";
import { correggiIntelligenza } from "../dati/intelligenza.ts";
import { aggiungiRegalo, rigaDelRegalo, scriptMedaglia, type Regalo } from "../dati/regali.ts";
import { impara, leggiSpecie, MN, type Specie } from "../dati/specie.ts";
import {
  cambiaConsegna, cambiaNomeRivale, cambiaPunti, cambiaTipi, cambiaValigetta, cambiaVersi, idFile,
  overlayCompresso, patratVisto, STARTER_ORIGINALI, trovaTipi, voceCompressa, voceNonCompressa, type Terna,
} from "../dati/starter.ts";
import { leggiNomi, leggiTesto } from "../dati/testo.ts";
import type { DatiStarter, NegoziNelCodice, NomeArchivio, Profilo } from "../giochi/profili.ts";
import { velocizzaEsperienza } from "./esperienza.ts";
import { senzaScambi, strumentiPerEvolvere, type EvoluzioneCambiata } from "./evoluzioni.ts";
import { analizzaFamiglie } from "./famiglie.ts";
import { luoghiPerTappa, preparaSfidanti } from "./giocatore.ts";
import { generaLotte, tipoDiSquadra, type RiepilogoLotte } from "./lotte.ts";
import { codiceDa, type Opzioni } from "./opzioni.ts";
import { MEDAGLIE_CON_REGALO, scegliRegali } from "./regali.ts";
import { scegliStarter } from "./starter.ts";
import { generaPercorsi, type ZonaCambiata } from "./percorsi.ts";
import type { Appuntamento } from "./studiate.ts";

export interface Riepilogo {
  codice: string;
  opzioni: Opzioni;
  zone: ZonaCambiata[];
  lotte: RiepilogoLotte;
  evoluzioni: EvoluzioneCambiata[];
  /** I tre starter nuovi; null se sono quelli del gioco. */
  starter: Terna | null;
  /** Negozi con merce nuova; vuoto se sono quelli originali. */
  negozi: NegozioNuovo[];
  /** Vero se i negozi andavano riforniti ma in questa ROM non è stato possibile. */
  negoziAssenti: boolean;
  /** Dove si comprano gli strumenti per le evoluzioni senza scambi. */
  venditaEvoluzioni: NegozioNuovo[];
  /** Gli avversari in vantaggio preferiscono l'attacco più forte. */
  attaccoMigliore: boolean;
  /** Pokémon in regalo e dopo quale boss arrivano. */
  regali: (Regalo & { tappa: string })[];
  /** Livello del Pokémon più forte di ogni capopalestra; vuoto se le lotte sono originali. */
  limiti: { nome: string; livello: number }[];
  /** Specie selvatiche che possono imparare le mosse per avanzare. */
  mn: { taglio: number; surf: number; forza: number };
  /** Squadre complete dei boss della storia, per il file con le anticipazioni; vuoto se sono originali. */
  boss: { tappa: string; allenatore: number; pokemon: Schierato[] }[];
  /** Zone degli incontri aperte prima di ogni boss, in ordine di viaggio. */
  viaggio: { tappa: string; zone: number[] }[];
  /** Nomi presi dalla ROM, nella lingua del gioco; null se non trovati. */
  nomi: string[] | null;
  strumenti: string[] | null;
  mosse: string[] | null;
  /** Nome del luogo di ogni zona di incontri. */
  luoghi: Map<number, string>;
  /** Classe e nome di ogni allenatore, per esempio "Capopalestra Komor". */
  allenatori: Map<number, string>;
}
export interface Schierato { specie: number; livello: number; strumento: number; mosse: number[] }

export async function generaRom(
  blob: Blob, o: Opzioni,
): Promise<{ rom: Blob; profilo: Profilo; riepilogo: Riepilogo }> {
  const { rom, profilo } = await ispeziona(blob);
  const apri = async (nome: NomeArchivio): Promise<[number, Narc]> => {
    const id = idDi(rom, profilo.archivi[nome]);
    return [id, apriNarc(await leggiFile(rom, id))];
  };

  const [, statistiche] = await apri("statistiche");
  const [idEvo, evoluzioni] = await apri("evoluzioni");
  const [idIncontri, incontri] = await apri("selvatici");
  const [idRecord, record] = await apri("allenatori");
  const [idSquadre, squadre] = await apri("squadre");
  const [idEsperienza, esperienza] = await apri("esperienza");
  const [, testi] = await apri("testi");
  const [, mosseApprese] = await apri("mosseApprese");
  const [, mosse] = await apri("mosse");

  // Le specie si leggono prima di toccare le evoluzioni: le scelte partono dai dati originali.
  const specie = leggiSpecie(statistiche, evoluzioni);
  const famiglie = analizzaFamiglie(specie);
  const livelloDi = (id: number) => {
    const [scheda, squadra] = [record.file[id], squadre.file[id]];
    return scheda && squadra ? Math.max(0, ...postiSquadra(scheda, squadra).map((p) => squadra[p + 2]!)) : 0;
  };
  const luoghi = luoghiPerTappa(profilo.tappe, incontri, (t) => Math.max(...t.boss.map(([id]) => livelloDi(id!))));
  /** Tipo usato da ogni boss: serve solo se la tappa ne ha uno. */
  const tipi = profilo.tappe.map(({ boss }) => {
    const squadra = boss.length === 1 ? schierati(record.file[boss[0]![0]!], squadre.file[boss[0]![0]!]) : [];
    return tipoDiSquadra(squadra.flatMap((p) => specie[p.specie] ?? []));
  });
  const zone = generaPercorsi(incontri, specie, o, luoghi.map((tratto, i) => ({ zone: tratto.flat(), tipo: tipi[i]! })));
  const datiMosse = leggiMosse(mosseApprese, mosse);
  const starter = scegliStarter(specie, o, datiMosse.potenza);
  const primi = () => profilo.limiti.primeLotte.map((id) => squadre.file[id] ? u16(squadre.file[id], 4) : 0);
  const rivalePrima = primi();
  const terna = starter ?? STARTER_ORIGINALI;
  const idIntelligenza = o.lotte >= 3 ? rom.percorsi.get(profilo.intelligenza) : undefined;
  const scelte = idIntelligenza === undefined ? null : await narcOppureNiente(rom, idIntelligenza);
  const intelligenza = scelte ? correggiIntelligenza(scelte) : { attaccoMigliore: false, aperture: false };
  const lotte = generaLotte(record, squadre, specie, o, {
    mosse: datiMosse, limiti: profilo.limiti, starter: terna,
    sfidanti: luoghi.length === 0 ? null
      : preparaSfidanti(incontri, luoghi, specie, famiglie, datiMosse, terna, o.seme),
    appuntamenti: appuntamentiDi(profilo), aperture: intelligenza.aperture,
  });
  const rivaleDopo = primi();
  velocizzaEsperienza(esperienza, o.esperienza);
  const cambiate = o.evoluzioniSenzaScambi ? senzaScambi(evoluzioni) : [];

  const modifiche = new Map<number, Byte>(
    ([[idEvo, evoluzioni], [idIncontri, incontri], [idRecord, record], [idSquadre, squadre],
      [idEsperienza, esperienza]] as const).map(([id, narc]) => [id, salvaNarc(narc)]),
  );
  const altri: Pezzo[] = [];
  const [idScript, script] = await apri("script");
  const consegna = script.file[profilo.starter.script];
  const giapponese = profilo.codice.endsWith("J");
  if (starter && !consegna) throw new ErroreRom("formato_inatteso", "Script degli starter assente.");
  if (!profilo.starter.punti && consegna) {
    const nomi = new Map(rivalePrima.map((s, i) => [s, rivaleDopo[i]!]));
    const nuova = cambiaNomeRivale(consegna, nomi);
    script.file[profilo.starter.script] = starter ? cambiaConsegna(nuova, starter, giapponese) : nuova;
  } else if (profilo.starter.punti && starter) {
    cambiaPunti(script, profilo.starter.punti, starter);
    // Serve solo al Pokédex: se l'archivio non entra più al suo posto, si lascia com'era.
    const { inizio, fine } = rom.fat[idScript]!;
    script.file[profilo.starter.script] = patratVisto(consegna!, giapponese);
    if (salvaNarc(script).length > fine - inizio + await margine(rom, fine)) script.file[profilo.starter.script] = consegna!;
  }
  if (starter) altri.push(...await vestiStarter(rom, profilo.starter, testi, starter, specie, modifiche));

  const regali = o.regali && profilo.regali ? await mettiRegali(rom, idScript, script, profilo.regali, scegliRegali(
    MEDAGLIE_CON_REGALO.map((medaglia) => ({
      medaglia, livello: Math.max(1, livelloDi(profilo.tappe[medaglia]!.boss[0]![0]!) - 2),
      prossimoTipo: tipi[medaglia + 1] ?? null,
    })), specie, famiglie, o, { starter: terna, selvatici: selvaticiIn(incontri) },
  )) : [];
  modifiche.set(idScript, salvaNarc(script));

  if (scelte && (intelligenza.attaccoMigliore || intelligenza.aperture)) modifiche.set(idIntelligenza!, salvaNarc(scelte));

  let negozi: NegozioNuovo[] = [];
  let venditaEvoluzioni: NegozioNuovo[] = [];
  const riforniti = o.negozi === "riforniti" || (o.negozi === "auto" && o.lotte === 4);
  const perEvolvere = strumentiPerEvolvere(cambiate);
  if ("overlay" in profilo.negozi) {
    const fatto = riforniti || perEvolvere.length > 0
      ? await negoziNelCodice(rom, profilo.negozi, { riforniti, evoluzioni: perEvolvere }) : null;
    if (fatto) {
      negozi = fatto.elenco;
      venditaEvoluzioni = fatto.evoluzioni;
      fatto.file.forEach((dati, id) => modifiche.set(id, dati));
      altri.push(fatto.voce);
    }
  } else {
    const { merce, dimensioni, strumenti } = profilo.negozi;
    const [idMerce, idDimensioni, idStrumenti] = [merce, dimensioni, strumenti].map((p) => (
      riforniti ? idDi(rom, p) : rom.percorsi.get(p)));
    if (idMerce !== undefined && idDimensioni !== undefined && idStrumenti !== undefined && (riforniti || perEvolvere.length > 0)) {
      const narcMerce = apriNarc(await leggiFile(rom, idMerce));
      const narcStrumenti = apriNarc(await leggiFile(rom, idStrumenti));
      let quantita = await leggiFile(rom, idDimensioni);
      if (riforniti) ({ dimensioni: quantita, elenco: negozi } = rifornisci(narcMerce, quantita, narcStrumenti, profilo.negozi));
      const vendita = perEvolvere.length > 0 ? vendiEvoluzioni(narcMerce, quantita, narcStrumenti, profilo.negozi, perEvolvere) : null;
      if (vendita) ({ dimensioni: quantita, elenco: venditaEvoluzioni } = vendita);
      if (riforniti || vendita) {
        modifiche.set(idMerce, salvaNarc(narcMerce));
        modifiche.set(idDimensioni, quantita);
        modifiche.set(idStrumenti, salvaNarc(narcStrumenti));
      }
    }
  }
  if (riforniti && !("overlay" in profilo.negozi)) {
    const idMeandri = idDi(rom, profilo.negozi.meandri);
    const meandri = apriNarc(await leggiFile(rom, idMeandri));
    arricchisciMeandri(meandri);
    modifiche.set(idMeandri, salvaNarc(meandri));
  }
  const limiti = o.lotte === 0 && o.livelli === 0 ? [] : profilo.tappe.flatMap((t) => {
    const livello = Math.max(...t.boss.map(([id]) => livelloDi(id!)));
    return livello > 0 ? [{ nome: t.nome, livello }] : [];
  });

  return {
    rom: await costruisciRom(rom, modifiche, altri),
    profilo,
    riepilogo: {
      codice: codiceDa(o),
      opzioni: o,
      zone,
      lotte,
      evoluzioni: cambiate,
      starter,
      negozi,
      negoziAssenti: riforniti && negozi.length === 0,
      venditaEvoluzioni,
      attaccoMigliore: intelligenza.attaccoMigliore,
      regali: regali.map(({ medaglia, specie: s, livello }) => ({ tappa: profilo.tappe[medaglia]!.nome, specie: s, livello })),
      limiti,
      mn: contaMn(incontri, specie),
      boss: o.lotte === 0 ? [] : profilo.tappe.flatMap((t) => t.boss.flatMap(([id]) => {
        const pokemon = schierati(record.file[id!], squadre.file[id!]);
        return pokemon.length > 0 ? [{ tappa: t.nome, allenatore: id!, pokemon }] : [];
      })),
      viaggio: profilo.tappe.map((t, i) => ({ tappa: t.nome, zone: (luoghi[i] ?? []).flat() })),
      nomi: leggiNomi(testi, profilo.testi.specie, 650),
      strumenti: leggiNomi(testi, profilo.testi.strumenti, 500),
      mosse: leggiNomi(testi, profilo.testi.mosse, 500),
      luoghi: await nomiLuoghi(rom, profilo, testi),
      allenatori: nomiAllenatori(record, profilo, testi),
    },
  };
}

function schierati(scheda: Byte | undefined, squadra: Byte | undefined): Schierato[] {
  if (!scheda || !squadra) return [];
  const conStrumento = (scheda[0]! & CON_STRUMENTO) !== 0;
  return postiSquadra(scheda, squadra).map((pos) => ({
    specie: u16(squadra, pos + 4), livello: squadra[pos + 2]!,
    strumento: conStrumento ? u16(squadra, pos + 8) : 0,
    mosse: scheda[0]! & CON_MOSSE
      ? [0, 2, 4, 6].map((k) => u16(squadra, pos + (conStrumento ? 10 : 8) + k)).filter(Boolean) : [],
  }));
}

/** Servono solo alle istruzioni: se qualcosa non torna si resta senza nomi, ma la ROM si crea lo stesso. */
async function nomiLuoghi(rom: Rom, profilo: Profilo, testi: Narc): Promise<Map<number, string>> {
  const nomi = leggiNomi(testi, profilo.testi.luoghi, 50);
  const id = rom.percorsi.get(profilo.mappe.percorso);
  if (!nomi || id === undefined) return new Map();
  const mappe = apriNarc(await leggiFile(rom, id)).file[0] ?? new Uint8Array();
  return new Map([...luoghiDelleZone(mappe, profilo.mappe.bit)].flatMap(([zona, numeri]) => {
    const nome = numeri.map((n) => nomi[n]).filter(Boolean).join(" / ");
    return nome ? [[zona, nome]] : [];
  }));
}

function nomiAllenatori(record: Narc, profilo: Profilo, testi: Narc): Map<number, string> {
  const nomi = leggiNomi(testi, profilo.testi.allenatori, 300);
  const classi = leggiNomi(testi, profilo.testi.classi, 50);
  return new Map(record.file.flatMap((scheda, id) => {
    const nome = nomi?.[id]?.trim();
    return id > 0 && nome ? [[id, [classi?.[scheda[1]!]?.trim(), nome].filter(Boolean).join(" ")]] : [];
  }));
}

/** Tappa di ogni boss. Quelli che non sono nella storia (rivincite) si incontrano a gioco finito. */
export function appuntamentiDi(profilo: Pick<Profilo, "tappe" | "limiti">): Map<number, Appuntamento> {
  const ultima = profilo.tappe.length - 1;
  const mappa = new Map<number, Appuntamento>(profilo.limiti.boss.map((id) => [id, { tappa: ultima, finale: "compagno" }]));
  profilo.tappe.forEach((t, tappa) => {
    for (const id of t.boss.flat()) mappa.set(id, { tappa, ...(t.finale ? { finale: t.finale } : {}), ...(t.lega ? { lega: true } : {}), ...(t.culmine ? { culmine: true } : {}) });
  });
  return mappa;
}

/** Disegni, versi e testi della scelta iniziale. Aggiunge i file a `modifiche`. */
async function vestiStarter(
  rom: Rom, dove: DatiStarter, testi: Narc, starter: Terna, specie: readonly Specie[],
  modifiche: Map<number, Byte>,
): Promise<Pezzo[]> {
  const apri = async (percorso: string): Promise<[number, Narc]> => {
    const id = idDi(rom, percorso);
    return [id, apriNarc(await leggiFile(rom, id))];
  };
  const [idValigetta, valigetta] = await apri(dove.valigetta);
  cambiaValigetta(valigetta, (await apri(dove.sprite))[1], starter);
  modifiche.set(idValigetta, salvaNarc(valigetta));

  const [idStoria, storia] = await apri(dove.storia);
  const testo = storia.file[dove.testo];
  const tipi = dove.tipi === null ? testo && trovaTipi(testi, testo, dove.riga) : testi.file[dove.tipi] && leggiTesto(testi.file[dove.tipi]!);
  if (testo && tipi) {
    storia.file[dove.testo] = cambiaTipi(
      testo, dove.riga, tipi, starter.map((id) => specie[id]!.tipi),
      await margine(rom, rom.fat[idStoria]!.fine),
    );
    modifiche.set(idStoria, salvaNarc(storia));
  }

  const { inizio, voce } = await voceOverlay(rom, dove.overlay);
  const id = idFile(voce);
  const versi = cambiaVersi(await leggiFile(rom, id), overlayCompresso(voce), starter);
  // Nei seguiti il codice decompresso è già stato provato in gioco; in Nero e Bianco si ricomprime per restare al suo posto.
  const chiuso = dove.punti && overlayCompresso(voce) ? chiudiBlz(versi) : null;
  modifiche.set(id, chiuso ?? versi);
  return [{ inizio, dati: chiuso ? voceCompressa(voce, chiuso.length) : voceNonCompressa(voce) }];
}

/** Per gli archivi facoltativi: se non sono come previsto, si fa senza. */
async function narcOppureNiente(rom: Rom, id: number): Promise<Narc | null> {
  try {
    return apriNarc(await leggiFile(rom, id));
  } catch (e) {
    if (e instanceof ErroreRom) return null;
    throw e;
  }
}

/** Tabella degli overlay: 32 byte per voce, numero dell'overlay in testa. */
async function voceOverlay(rom: Rom, numero: number): Promise<{ inizio: number; voce: Byte }> {
  const inizio = u32(rom.intestazione, 0x50) + numero * 32;
  const voce = await leggi(rom.blob, inizio, inizio + 32);
  if (numero * 32 + 32 > u32(rom.intestazione, 0x54) || u32(voce, 0) !== numero) {
    throw new ErroreRom("formato_inatteso", `Overlay ${numero} assente.`);
  }
  return { inizio, voce };
}

/**
 * Negozi di Nero e Bianco. Se qualcosa non è come previsto, o se il codice cambiato non entra al suo posto, i
 * negozi restano quelli originali e le istruzioni lo dicono: il resto della ROM si crea lo stesso.
 */
export async function negoziNelCodice(
  rom: Rom, dove: NegoziNelCodice, voluta: MerceVoluta,
): Promise<{ elenco: NegozioNuovo[]; evoluzioni: NegozioNuovo[]; file: Map<number, Byte>; voce: Pezzo } | null> {
  try {
    const { inizio, voce } = await voceOverlay(rom, dove.overlay);
    const id = idFile(voce);
    const vecchio = await leggiFile(rom, id);
    const compresso = overlayCompresso(voce);
    const idStrumenti = idDi(rom, dove.strumenti);
    const strumenti = apriNarc(await leggiFile(rom, idStrumenti));
    const { codice, elenco, evoluzioni } = rifornisciPrimi(
      compresso ? apriBlz(vecchio) : vecchio, u32(voce, 4), strumenti, dove, voluta);
    const nuovo = compresso ? chiudiBlz(codice) : codice;
    if (nuovo.length > vecchio.length + await margine(rom, rom.fat[id]!.fine)) return null;
    return {
      elenco, evoluzioni, file: new Map([[id, nuovo], [idStrumenti, salvaNarc(strumenti)]]),
      voce: { inizio, dati: compresso ? voceCompressa(voce, nuovo.length) : voce },
    };
  } catch (e) {
    if (e instanceof ErroreRom) return null;
    throw e;
  }
}

/** Tutte le specie che si incontrano nell'erba, nelle grotte o in acqua. */
function selvaticiIn(incontri: Narc): Set<number> {
  const presenti = new Set<number>();
  for (const zona of incontri.file) {
    for (const p of posti(zona)) {
      const id = u16(zona, p.pos) & 0x7ff;
      if (id) presenti.add(id);
    }
  }
  return presenti;
}

/**
 * Aggiunge i regali agli script delle palestre. L'archivio degli script è troppo grande per essere spostato:
 * si mettono solo i regali che entrano nello spazio libero subito dopo, a partire dai primi.
 */
async function mettiRegali<R extends Regalo & { medaglia: number }>(
  rom: Rom, idScript: number, script: Narc, { storia, ...testo }: NonNullable<Profilo["regali"]>, voluti: readonly R[],
): Promise<R[]> {
  const idStoria = rom.percorsi.get(storia);
  const testi = idStoria === undefined ? undefined : apriNarc(await leggiFile(rom, idStoria)).file[testo.file];
  if (!testi || !rigaDelRegalo(leggiTesto(testi)[testo.riga])) return [];
  const { inizio, fine } = rom.fat[idScript]!;
  const spazio = fine - inizio + await margine(rom, fine);
  const messi: R[] = [];
  for (const regalo of voluti) {
    const numero = scriptMedaglia(script, regalo.medaglia);
    const originale = script.file[numero];
    const nuovo = originale && aggiungiRegalo(originale, regalo.medaglia, regalo, testo);
    if (!nuovo) continue;
    script.file[numero] = nuovo;
    if (salvaNarc(script).length > spazio) {
      script.file[numero] = originale;
      break;
    }
    messi.push(regalo);
  }
  return messi;
}

function contaMn(incontri: Narc, specie: readonly Specie[]): Riepilogo["mn"] {
  const presenti = selvaticiIn(incontri);
  const conta = (bit: number) =>
    [...presenti].filter((id) => specie[id] && impara(specie[id], bit)).length;
  return { taglio: conta(MN.taglio), surf: conta(MN.surf), forza: conta(MN.forza) };
}
